import { AppError, ErrorCode } from '@zinc/shared';

export interface ParsedNfeItem {
  lineNumber: number;
  productCode: string;
  ean: string;
  name: string;
  ncm: string;
  purchaseUnit: string;
  quantity: number;
  unitCostCents: number;
  totalCostCents: number;
}

export interface ParsedNfeDocument {
  nfeKey: string;
  nfeNumber: string;
  issueDate: string;
  supplierCnpj: string;
  supplierName: string;
  totalCents: number;
  items: ParsedNfeItem[];
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const regex = new RegExp(`<(?:[\\w-]+:)?${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${tagName}>`, 'i');
  const match = regex.exec(block);
  return match?.[1] ? decodeXmlEntities(match[1]) : '';
}

function parseDecimalToNumber(raw: string): number {
  const normalized = raw.trim().replace(',', '.');
  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

function parseDecimalToCents(raw: string): number {
  const n = parseDecimalToNumber(raw);
  return Math.max(0, Math.round(n * 100));
}

/**
 * Parser determinístico e seguro de XML de NF-e (modelo 55).
 * Rejeita declarações DOCTYPE/ENTITY para impedir ataques XXE.
 */
export function parseNfeXml(xmlContent: string): ParsedNfeDocument {
  const trimmed = xmlContent.trim();
  if (!trimmed.startsWith('<')) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, 'O arquivo informado não contém XML válido.', 400);
  }

  // Bloqueio explícito contra XXE / XML Bombs
  if (/<!DOCTYPE|<!ENTITY/i.test(trimmed)) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'XML rejeitado por segurança: declarações DOCTYPE ou ENTITY não são permitidas.',
      400,
    );
  }

  const infNfeMatch = /<(?:[\w-]+:)?infNFe\b([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?infNFe>/i.exec(trimmed);
  if (!infNfeMatch) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Não foi encontrado o bloco <infNFe> característico de uma NF-e.',
      400,
    );
  }

  const infAttrs = infNfeMatch[1] ?? '';
  const infBody = infNfeMatch[2] ?? '';

  const idAttrMatch = /\bId=["']NFe([0-9]{44})["']/i.exec(infAttrs);
  const chNFeTag = extractTag(trimmed, 'chNFe');
  const nfeKey = (chNFeTag || idAttrMatch?.[1] || '').replace(/\D/g, '').slice(0, 44);

  const ideBlock = extractTag(infBody, 'ide');
  const nfeNumber = extractTag(ideBlock, 'nNF') || extractTag(infBody, 'nNF');
  const rawDate = extractTag(ideBlock, 'dhEmi') || extractTag(ideBlock, 'dEmi');
  const dateMatch = /^(\d{4}-\d{2}-\d{2})/.exec(rawDate);
  const issueDate = dateMatch?.[1] ?? '';

  const emitBlock = extractTag(infBody, 'emit');
  const supplierCnpj = (extractTag(emitBlock, 'CNPJ') || extractTag(emitBlock, 'CPF')).replace(/\D/g, '');
  const supplierName = extractTag(emitBlock, 'xFant') || extractTag(emitBlock, 'xNome') || 'Fornecedor NF-e';

  const icmsTotBlock = extractTag(infBody, 'ICMSTot');
  const totalCents = parseDecimalToCents(extractTag(icmsTotBlock, 'vNF'));

  const items: ParsedNfeItem[] = [];
  const detRegex = /<(?:[\w-]+:)?det\b([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?det>/gi;
  let detMatch: RegExpExecArray | null;
  let fallbackLine = 1;

  while ((detMatch = detRegex.exec(infBody)) !== null) {
    const detAttrs = detMatch[1] ?? '';
    const detBody = detMatch[2] ?? '';
    const nItemMatch = /\bnItem=["'](\d+)["']/i.exec(detAttrs);
    const lineNumber = nItemMatch ? Number(nItemMatch[1]) : fallbackLine;
    fallbackLine += 1;

    const prodBlock = extractTag(detBody, 'prod') || detBody;
    const name = extractTag(prodBlock, 'xProd');
    if (!name) continue;

    const rawEan = extractTag(prodBlock, 'cEAN');
    const ean = rawEan && rawEan.toUpperCase() !== 'SEM GTIN' ? rawEan : '';
    const quantity = Math.max(0.001, parseDecimalToNumber(extractTag(prodBlock, 'qCom')));
    const totalItemCents = parseDecimalToCents(extractTag(prodBlock, 'vProd'));
    const unitRawCents = parseDecimalToCents(extractTag(prodBlock, 'vUnCom'));
    const unitCostCents =
      unitRawCents > 0
        ? unitRawCents
        : quantity > 0
          ? Math.round(totalItemCents / quantity)
          : 0;

    items.push({
      lineNumber,
      productCode: extractTag(prodBlock, 'cProd'),
      ean,
      name,
      ncm: extractTag(prodBlock, 'NCM'),
      purchaseUnit: extractTag(prodBlock, 'uCom').toLowerCase() || 'un',
      quantity,
      unitCostCents,
      totalCostCents: totalItemCents > 0 ? totalItemCents : Math.round(quantity * unitCostCents),
    });
  }

  if (items.length === 0) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'A NF-e não possui itens de produto (<det>/<prod>) válidos para importação.',
      400,
    );
  }

  return {
    nfeKey,
    nfeNumber,
    issueDate,
    supplierCnpj,
    supplierName,
    totalCents:
      totalCents > 0 ? totalCents : items.reduce((acc, item) => acc + item.totalCostCents, 0),
    items,
  };
}

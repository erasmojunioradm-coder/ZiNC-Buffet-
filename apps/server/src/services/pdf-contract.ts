import {
  CONTRACT_ADDENDUM_STATUS_LABELS,
  CONTRACT_ADDENDUM_TYPE_LABELS,
  CONTRACT_SIGNATURE_MODE_LABELS,
  CONTRACT_STATUS_LABELS,
  formatBRL,
  formatDateBR,
  type ContractAddendumStatus,
  type ContractAddendumType,
  type ContractSignatureMode,
  type ContractStatus,
} from '@zinc/shared';

export interface ContractPdfInput {
  code: string;
  title: string;
  status: string;
  version: number;
  contractDate: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  guestCount: number;
  adultsCount: number;
  childrenCount: number;
  baseAmountCents: number;
  discountCents: number;
  addendumsTotalCents: number;
  finalAmountCents: number;
  paymentTerms: string;
  bodyText: string;
  signedAt: Date | null;
  signedByName: string;
  signedByDocument: string;
  signedByEmail: string;
  signatureMode: string;
  signatureHash: string;
  cancelReason: string;
  companyName: string;
  companyCnpj: string;
  companyAddress: string;
  clientName: string;
  clientDocument: string;
  addendums: Array<{
    code: string;
    title: string;
    addendumType: string;
    status: string;
    guestDelta: number;
    amountDeltaCents: number;
    effectiveDate: string;
    description: string;
  }>;
}

/**
 * Converte string UTF-8 para bytes WinAnsi (Latin-1 + símbolos comuns) para PDF Helvetica padrão.
 */
function encodePdfText(input: string): string {
  const normalized = input
    .replace(/\u2014|\u2013/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u201c|\u201d/g, '"')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u00a0/g, ' ');

  const bytes: number[] = [];
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (code === 92 || code === 40 || code === 41) {
      // Escapa \, (, )
      bytes.push(92, code);
    } else if (code >= 32 && code <= 126) {
      bytes.push(code);
    } else if (code >= 160 && code <= 255) {
      bytes.push(code);
    } else {
      bytes.push(63); // '?' fallback
    }
  }
  return `(${Buffer.from(bytes).toString('latin1')})`;
}

function wrapParagraph(text: string, maxChars: number): string[] {
  const rawLines = text.replace(/\r\n/g, '\n').split('\n');
  const result: string[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trimEnd();
    if (!trimmed) {
      result.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ` ${word}`;
      } else {
        result.push(current);
        current = word;
      }
    }
    if (current) result.push(current);
  }
  return result;
}

interface PdfTextLine {
  text: string;
  bold?: boolean;
  size?: number;
  spaceAfter?: number;
}

/**
 * Gera um documento PDF 1.4 válido offline sem dependências nativas (Chromium/Puppeteer).
 */
export function buildContractPdfBuffer(data: ContractPdfInput): Buffer {
  const lines: PdfTextLine[] = [];

  lines.push({
    text: `${data.companyName || 'ZiNC Buffet'} - CNPJ ${data.companyCnpj || 'Não informado'}`,
    bold: true,
    size: 13,
    spaceAfter: 4,
  });
  if (data.companyAddress) {
    lines.push({ text: data.companyAddress, size: 9, spaceAfter: 8 });
  }

  lines.push({
    text: `CONTRATO ${data.code} (v${data.version}) - ${data.title}`,
    bold: true,
    size: 12,
    spaceAfter: 6,
  });

  const statusLabel =
    CONTRACT_STATUS_LABELS[data.status as ContractStatus] ?? data.status;

  lines.push({
    text: `Situação: ${statusLabel} | Emissão: ${formatDateBR(data.contractDate)} | Evento: ${
      data.eventDate ? formatDateBR(data.eventDate) : 'A definir'
    } (${data.startTime || '--:--'} às ${data.endTime || '--:--'})`,
    size: 9,
    spaceAfter: 3,
  });
  lines.push({
    text: `Contratante: ${data.clientName}${data.clientDocument ? ` (${data.clientDocument})` : ''}`,
    size: 9,
    spaceAfter: 3,
  });
  lines.push({
    text: `Local: ${data.venueName || 'A definir'} | Convidados: ${data.guestCount} (${data.adultsCount} ad. / ${data.childrenCount} cr.)`,
    size: 9,
    spaceAfter: 3,
  });
  lines.push({
    text: `Valor Base: ${formatBRL(data.baseAmountCents)} | Desconto: ${formatBRL(
      data.discountCents,
    )} | Aditivos: ${formatBRL(data.addendumsTotalCents)} | Total Vigente: ${formatBRL(
      data.finalAmountCents,
    )}`,
    bold: true,
    size: 9,
    spaceAfter: 6,
  });

  if (data.paymentTerms) {
    for (const w of wrapParagraph(`Condições de pagamento: ${data.paymentTerms}`, 92)) {
      lines.push({ text: w, size: 9, spaceAfter: 2 });
    }
    lines.push({ text: '', size: 8, spaceAfter: 4 });
  }

  lines.push({ text: '----------------------------------------------------------------------------------------------', size: 8, spaceAfter: 6 });

  for (const w of wrapParagraph(data.bodyText, 92)) {
    lines.push({
      text: w,
      bold: /^(CLÁUSULA|CONTRATO|\d+\.)/i.test(w.trim()),
      size: 10,
      spaceAfter: w === '' ? 4 : 3,
    });
  }

  if (data.addendums.length > 0) {
    lines.push({ text: '', size: 8, spaceAfter: 6 });
    lines.push({ text: 'ADITIVOS CONTRATUAIS REGISTRADOS', bold: true, size: 11, spaceAfter: 5 });
    for (const add of data.addendums) {
      const tLabel =
        CONTRACT_ADDENDUM_TYPE_LABELS[add.addendumType as ContractAddendumType] ??
        add.addendumType;
      const sLabel =
        CONTRACT_ADDENDUM_STATUS_LABELS[add.status as ContractAddendumStatus] ?? add.status;
      lines.push({
        text: `${add.code} - ${add.title} [${tLabel} | ${sLabel}] - Vigência: ${formatDateBR(
          add.effectiveDate,
        )}`,
        bold: true,
        size: 9,
        spaceAfter: 2,
      });
      lines.push({
        text: `Impacto: ${add.guestDelta >= 0 ? '+' : ''}${add.guestDelta} convidados | ${
          add.amountDeltaCents >= 0 ? '+' : ''
        }${formatBRL(add.amountDeltaCents)}`,
        size: 9,
        spaceAfter: 2,
      });
      if (add.description) {
        for (const w of wrapParagraph(add.description, 90)) {
          lines.push({ text: w, size: 9, spaceAfter: 2 });
        }
      }
    }
  }

  lines.push({ text: '', size: 8, spaceAfter: 8 });
  lines.push({ text: '----------------------------------------------------------------------------------------------', size: 8, spaceAfter: 6 });

  if (data.signedAt && data.signedByName) {
    const modeLabel =
      CONTRACT_SIGNATURE_MODE_LABELS[data.signatureMode as ContractSignatureMode] ??
      data.signatureMode;
    lines.push({
      text: 'CERTIFICADO DE ASSINATURA DO CONTRATO',
      bold: true,
      size: 10,
      spaceAfter: 4,
    });
    lines.push({
      text: `Assinado por: ${data.signedByName}${
        data.signedByDocument ? ` (CPF/CNPJ ${data.signedByDocument})` : ''
      }`,
      size: 9,
      spaceAfter: 2,
    });
    lines.push({
      text: `Modalidade: ${modeLabel} | Data/Hora UTC: ${data.signedAt.toISOString()}`,
      size: 9,
      spaceAfter: 2,
    });
    if (data.signatureHash) {
      lines.push({
        text: `Hash de integridade SHA-256: ${data.signatureHash}`,
        size: 8,
        spaceAfter: 4,
      });
    }
  } else if (data.status === 'distratado') {
    lines.push({
      text: `CONTRATO DISTRATADO - Motivo: ${data.cancelReason || 'Cancelado'}`,
      bold: true,
      size: 10,
      spaceAfter: 4,
    });
  } else {
    lines.push({
      text: 'ASSINATURAS:',
      bold: true,
      size: 10,
      spaceAfter: 14,
    });
    lines.push({
      text: '___________________________________________          ___________________________________________',
      size: 9,
      spaceAfter: 3,
    });
    lines.push({
      text: `${data.companyName || 'ZiNC Buffet'} (CONTRATADA)                     ${data.clientName} (CONTRATANTE)`,
      size: 9,
      spaceAfter: 4,
    });
  }

  // Paginar em A4 (595 x 842 pt)
  const pageHeight = 842;
  const topMargin = 795;
  const bottomMargin = 48;
  const leftMargin = 44;

  const pages: string[] = [];
  let currentOps: string[] = [];
  let y = topMargin;

  const flushPage = (pageNum: number) => {
    currentOps.push(
      `BT /F1 8 Tf ${leftMargin} 26 Td ${encodePdfText(
        `ZiNC Buffet ERP - Contrato ${data.code} - Página ${pageNum}`,
      )} Tj ET`,
    );
    pages.push(currentOps.join('\n'));
    currentOps = [];
    y = topMargin;
  };

  for (const line of lines) {
    const fontSize = line.size ?? 10;
    const step = fontSize + (line.spaceAfter ?? 3);
    if (y - step < bottomMargin) {
      flushPage(pages.length + 1);
    }
    if (line.text) {
      const fontKey = line.bold ? '/F2' : '/F1';
      currentOps.push(
        `BT ${fontKey} ${fontSize} Tf ${leftMargin} ${y} Td ${encodePdfText(line.text)} Tj ET`,
      );
    }
    y -= step;
  }
  if (currentOps.length > 0 || pages.length === 0) {
    flushPage(pages.length + 1);
  }

  // Monta objetos PDF
  // 1: Catalog, 2: Pages, 3: Font F1 (Helvetica), 4: Font F2 (Helvetica-Bold)
  // 5..: pares (Page, ContentStream)
  const objects: string[] = [];
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');

  const pageRefs: string[] = [];
  const baseObjNum = 5;
  for (let i = 0; i < pages.length; i++) {
    const pageObjNum = baseObjNum + i * 2;
    pageRefs.push(`${pageObjNum} 0 R`);
  }
  objects.push(`<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${pages.length} >>`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.push(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  );

  for (let i = 0; i < pages.length; i++) {
    const pageObjNum = baseObjNum + i * 2;
    const contentObjNum = pageObjNum + 1;
    const stream = pages[i]!;
    const streamBytes = Buffer.byteLength(stream, 'latin1');

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>`,
    );
    objects.push(`<< /Length ${streamBytes} >>\nstream\n${stream}\nendstream`);
  }

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  const offsets: number[] = [0];
  let currentOffset = chunks[0]!.length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(currentOffset);
    const objStr = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    const buf = Buffer.from(objStr, 'latin1');
    chunks.push(buf);
    currentOffset += buf.length;
  }

  const xrefOffset = currentOffset;
  const xrefLines = [`xref`, `0 ${objects.length + 1}`, `0000000000 65535 f `];
  for (let i = 1; i <= objects.length; i++) {
    xrefLines.push(`${String(offsets[i]!).padStart(10, '0')} 00000 n `);
  }
  xrefLines.push(
    `trailer`,
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    `startxref`,
    `${xrefOffset}`,
    `%%EOF\n`,
  );
  chunks.push(Buffer.from(xrefLines.join('\n'), 'latin1'));

  return Buffer.concat(chunks);
}

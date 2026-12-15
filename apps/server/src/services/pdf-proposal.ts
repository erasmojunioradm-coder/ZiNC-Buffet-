import {
  PROPOSAL_BILLING_BASIS_LABELS,
  PROPOSAL_ITEM_TYPE_LABELS,
  PROPOSAL_STATUS_LABELS,
  formatBRL,
  formatDateBR,
  type ProposalBillingBasis,
  type ProposalItemType,
  type ProposalStatus,
} from '@zinc/shared';

export interface ProposalPdfInput {
  code: string;
  title: string;
  status: string;
  version: number;
  issueDate: string;
  validUntilDate: string;
  eventType: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  venueName: string;
  adultsCount: number;
  childrenCount: number;
  guestCount: number;
  subtotalCents: number;
  totalDiscountCents: number;
  finalAmountCents: number;
  paymentTerms: string;
  inclusionsText: string;
  notes: string;
  companyName: string;
  companyCnpj: string;
  companyAddress: string;
  companyContact: string;
  clientName: string;
  clientDocument: string;
  clientContact: string;
  consultantName: string;
  items: Array<{
    itemType: string;
    billingBasis: string;
    code: string;
    name: string;
    description: string;
    quantity: number;
    unitPriceCents: number;
    totalCents: number;
  }>;
}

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
      bytes.push(92, code);
    } else if (code >= 32 && code <= 126) {
      bytes.push(code);
    } else if (code >= 160 && code <= 255) {
      bytes.push(code);
    } else {
      bytes.push(63);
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
 * Gera um PDF 1.4 offline para Orçamentos / Propostas Comerciais do ZiNC Buffet.
 */
export function buildProposalPdfBuffer(data: ProposalPdfInput): Buffer {
  const lines: PdfTextLine[] = [];

  lines.push({
    text: `${data.companyName || 'ZiNC Buffet'}${data.companyCnpj ? ` - CNPJ ${data.companyCnpj}` : ''}`,
    bold: true,
    size: 13,
    spaceAfter: 3,
  });
  if (data.companyAddress || data.companyContact) {
    lines.push({
      text: [data.companyAddress, data.companyContact].filter(Boolean).join(' | '),
      size: 9,
      spaceAfter: 7,
    });
  }

  lines.push({
    text: `PROPOSTA COMERCIAL ${data.code} (v${data.version}) - ${data.title}`,
    bold: true,
    size: 12,
    spaceAfter: 5,
  });

  const statusLabel = PROPOSAL_STATUS_LABELS[data.status as ProposalStatus] ?? data.status;

  lines.push({
    text: `Situação: ${statusLabel} | Emissão: ${formatDateBR(data.issueDate)} | Válida até: ${formatDateBR(
      data.validUntilDate,
    )}`,
    size: 9,
    spaceAfter: 3,
  });
  lines.push({
    text: `Cliente: ${data.clientName}${data.clientDocument ? ` (${data.clientDocument})` : ''}${
      data.clientContact ? ` | Contato: ${data.clientContact}` : ''
    }`,
    size: 9,
    spaceAfter: 3,
  });
  lines.push({
    text: `Evento: ${data.eventType} | Data pretendida: ${
      data.eventDate ? formatDateBR(data.eventDate) : 'A definir'
    } (${data.startTime || '--:--'} às ${data.endTime || '--:--'}, ${data.durationHours}h)`,
    size: 9,
    spaceAfter: 3,
  });
  lines.push({
    text: `Espaço / Local: ${data.venueName || 'Salão ZiNC Buffet'} | Público: ${
      data.guestCount
    } convidados (${data.adultsCount} adultos e ${data.childrenCount} crianças)`,
    size: 9,
    spaceAfter: 3,
  });
  if (data.consultantName) {
    lines.push({
      text: `Consultor Comercial: ${data.consultantName}`,
      size: 9,
      spaceAfter: 4,
    });
  }

  lines.push({
    text: '----------------------------------------------------------------------------------------------',
    size: 8,
    spaceAfter: 5,
  });

  lines.push({
    text: 'ITENS E COMPOSIÇÃO DO ORÇAMENTO',
    bold: true,
    size: 11,
    spaceAfter: 5,
  });

  for (let i = 0; i < data.items.length; i++) {
    const item = data.items[i]!;
    const typeLabel =
      PROPOSAL_ITEM_TYPE_LABELS[item.itemType as ProposalItemType] ?? item.itemType;
    const basisLabel =
      PROPOSAL_BILLING_BASIS_LABELS[item.billingBasis as ProposalBillingBasis] ??
      item.billingBasis;

    const head = `${i + 1}. ${item.name}${item.code ? ` [${item.code}]` : ''} (${typeLabel})`;
    for (const w of wrapParagraph(head, 90)) {
      lines.push({ text: w, bold: true, size: 9, spaceAfter: 2 });
    }
    lines.push({
      text: `   Base: ${basisLabel} | Qtd: ${item.quantity} | Unitário: ${formatBRL(
        item.unitPriceCents,
      )} | Subtotal: ${formatBRL(item.totalCents)}`,
      size: 9,
      spaceAfter: item.description ? 2 : 4,
    });
    if (item.description) {
      for (const w of wrapParagraph(`   Obs.: ${item.description}`, 88)) {
        lines.push({ text: w, size: 8, spaceAfter: 2 });
      }
      lines.push({ text: '', size: 6, spaceAfter: 2 });
    }
  }

  lines.push({
    text: '----------------------------------------------------------------------------------------------',
    size: 8,
    spaceAfter: 5,
  });

  lines.push({
    text: `Subtotal dos itens: ${formatBRL(data.subtotalCents)}`,
    size: 10,
    spaceAfter: 3,
  });
  if (data.totalDiscountCents > 0) {
    lines.push({
      text: `Desconto comercial concedido: - ${formatBRL(data.totalDiscountCents)}`,
      size: 10,
      spaceAfter: 3,
    });
  }
  const perGuest =
    data.guestCount > 0 ? Math.round(data.finalAmountCents / data.guestCount) : 0;
  lines.push({
    text: `INVESTIMENTO TOTAL DA PROPOSTA: ${formatBRL(data.finalAmountCents)}${
      perGuest > 0 ? ` (média ${formatBRL(perGuest)} / convidado)` : ''
    }`,
    bold: true,
    size: 11,
    spaceAfter: 6,
  });

  if (data.paymentTerms) {
    lines.push({ text: 'CONDIÇÕES DE PAGAMENTO', bold: true, size: 10, spaceAfter: 3 });
    for (const w of wrapParagraph(data.paymentTerms, 90)) {
      lines.push({ text: w, size: 9, spaceAfter: 2 });
    }
    lines.push({ text: '', size: 6, spaceAfter: 3 });
  }

  if (data.inclusionsText) {
    lines.push({ text: 'SERVIÇOS INCLUSOS E OBSERVAÇÕES GERAIS', bold: true, size: 10, spaceAfter: 3 });
    for (const w of wrapParagraph(data.inclusionsText, 90)) {
      lines.push({ text: w, size: 9, spaceAfter: 2 });
    }
    lines.push({ text: '', size: 6, spaceAfter: 3 });
  }

  if (data.notes) {
    lines.push({ text: 'OBSERVAÇÕES ESPECÍFICAS DESTA PROPOSTA', bold: true, size: 10, spaceAfter: 3 });
    for (const w of wrapParagraph(data.notes, 90)) {
      lines.push({ text: w, size: 9, spaceAfter: 2 });
    }
  }

  const pageWidth = 595;
  const pageHeight = 842;
  const marginX = 44;
  const topY = 794;
  const bottomY = 52;

  const pages: string[][] = [[]];
  let currentY = topY;

  for (const line of lines) {
    const size = line.size ?? 10;
    const step = size + (line.spaceAfter ?? 3);
    if (currentY - step < bottomY) {
      pages.push([]);
      currentY = topY;
    }

    if (line.text.length > 0) {
      const fontKey = line.bold ? '/F2' : '/F1';
      pages[pages.length - 1]!.push(
        `BT ${fontKey} ${size} Tf 1 0 0 1 ${marginX} ${currentY} Tm ${encodePdfText(line.text)} Tj ET`,
      );
    }
    currentY -= step;
  }

  const totalPages = pages.length;
  for (let i = 0; i < totalPages; i++) {
    const footerText = `${data.companyName || 'ZiNC Buffet'} · Proposta ${data.code} (v${
      data.version
    }) · Página ${i + 1} de ${totalPages}`;
    pages[i]!.push(
      `BT /F1 8 Tf 1 0 0 1 ${marginX} 28 Tm ${encodePdfText(footerText)} Tj ET`,
    );
  }

  const objects: string[] = [];
  const addObject = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  const catalogObjNum = addObject('');
  const pagesObjNum = addObject('');
  const fontRegularNum = addObject(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  );
  const fontBoldNum = addObject(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  );

  const pageObjNums: number[] = [];
  for (const pageCommands of pages) {
    const streamContent = `${pageCommands.join('\n')}\n`;
    const streamLen = Buffer.byteLength(streamContent, 'latin1');
    const contentObjNum = addObject(
      `<< /Length ${streamLen} >>\nstream\n${streamContent}endstream`,
    );
    const pageObjNum = addObject(
      `<< /Type /Page /Parent ${pagesObjNum} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontRegularNum} 0 R /F2 ${fontBoldNum} 0 R >> >> /Contents ${contentObjNum} 0 R >>`,
    );
    pageObjNums.push(pageObjNum);
  }

  objects[catalogObjNum - 1] = `<< /Type /Catalog /Pages ${pagesObjNum} 0 R >>`;
  objects[pagesObjNum - 1] = `<< /Type /Pages /Kids [${pageObjNums
    .map((n) => `${n} 0 R`)
    .join(' ')}] /Count ${pageObjNums.length} >>`;

  const chunks: string[] = ['%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'];
  const offsets: number[] = [0];
  let byteOffset = Buffer.byteLength(chunks[0]!, 'latin1');

  for (let i = 0; i < objects.length; i++) {
    const objText = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    offsets.push(byteOffset);
    chunks.push(objText);
    byteOffset += Buffer.byteLength(objText, 'latin1');
  }

  const xrefOffset = byteOffset;
  chunks.push(`xref\n0 ${objects.length + 1}\n`);
  chunks.push('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogObjNum} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  return Buffer.from(chunks.join(''), 'latin1');
}

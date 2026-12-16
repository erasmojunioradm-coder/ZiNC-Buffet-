import {
  CLOSING_ITEM_TYPE_LABELS,
  CLOSING_PAYER_LABELS,
  CLOSING_STATUS_LABELS,
  CLOSING_STRUCTURE_BASE_LABELS,
  formatBRL,
  formatDateBR,
  formatFeePercentBps,
  type ClosingItemType,
  type ClosingPayer,
  type ClosingStatus,
  type ClosingStructureBase,
} from '@zinc/shared';

export type ClosingPdfMode = 'zinc' | 'parceria';

export interface ClosingPdfInput {
  mode: ClosingPdfMode;
  code: string;
  title: string;
  status: string;
  eventDate: string;
  clientName: string;
  venueName: string;
  guestCount: number;
  partnerName: string;
  companyName: string;
  companyCnpj: string;
  companyAddress: string;
  contractRevenueCents: number;
  receivedAmountCents: number;
  extraRevenueCents: number;
  discountsCents: number;
  grossRevenueCents: number;
  paymentFeesCents: number;
  taxPercentBps: number;
  taxDeductionCents: number;
  netRevenueCents: number;
  structureFeeBps: number;
  structureBase: string;
  structureFeeCents: number;
  autoSuppliesCostCents: number;
  autoFinanceExpensesCents: number;
  autoCommissionsCents: number;
  pixPurchasesCents: number;
  manualStaffCostsCents: number;
  manualOtherCostsCents: number;
  totalDirectCostsCents: number;
  distributableProfitCents: number;
  marginPercentBps: number;
  zincShareBps: number;
  partnerShareBps: number;
  zincProfitShareCents: number;
  partnerProfitShareCents: number;
  zincReimbursementCents: number;
  partnerReimbursementCents: number;
  zincTotalRetentionCents: number;
  partnerNetTransferCents: number;
  concludedByName: string;
  notes: string;
  partnerNotes: string;
  items: Array<{
    itemType: string;
    categoryLabel: string;
    description: string;
    amountCents: number;
    occurredDate: string;
    paidBy: string;
    payeeName: string;
    pixKey: string;
    pixTxidOrReceipt: string;
    reimbursed: boolean;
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

interface PdfLine {
  text: string;
  bold?: boolean;
  size?: number;
  spaceBefore?: number;
  spaceAfter?: number;
}

export function buildClosingPdfBuffer(input: ClosingPdfInput): Buffer {
  const isZinc = input.mode === 'zinc';
  const docTitle = isZinc
    ? `RELATÓRIO GERENCIAL ZiNC BUFFET — FECHAMENTO ${input.code}`
    : `DEMONSTRATIVO DE PARCERIA — FECHAMENTO ${input.code}`;

  const lines: PdfLine[] = [
    { text: `${input.companyName || 'ZiNC Buffet'}${input.companyCnpj ? ` | CNPJ ${input.companyCnpj}` : ''}`, bold: true, size: 12 },
    ...(input.companyAddress ? [{ text: input.companyAddress, size: 9, spaceAfter: 6 }] : []),
    { text: docTitle, bold: true, size: 13, spaceBefore: 4, spaceAfter: 4 },
    { text: '==================================================================================', size: 8, spaceAfter: 4 },
    {
      text: `Festa: ${input.title} | Data: ${input.eventDate ? formatDateBR(input.eventDate) : '-'} | Convidados: ${input.guestCount}`,
      bold: true,
      size: 10,
    },
    {
      text: `Cliente: ${input.clientName || '-'} | Local: ${input.venueName || '-'} | Situação: ${CLOSING_STATUS_LABELS[input.status as ClosingStatus] ?? input.status}`,
      size: 9.5,
    },
    {
      text: `Parceria: ${input.partnerName} (${formatFeePercentBps(input.zincShareBps)} ZiNC / ${formatFeePercentBps(input.partnerShareBps)} Parceria)`,
      size: 9.5,
      spaceAfter: 6,
    },
    { text: '1. DRE DO EVENTO E RESERVA DE ESTRUTURA', bold: true, size: 11, spaceBefore: 6, spaceAfter: 2 },
    { text: `(+) Receita contratual / aditivos: ${formatBRL(input.contractRevenueCents)} (Recebido confirmado: ${formatBRL(input.receivedAmountCents)})`, size: 9.5 },
    { text: `(+) Receitas extras lançadas no fechamento: ${formatBRL(input.extraRevenueCents)}`, size: 9.5 },
    { text: `(-) Descontos / abatimentos concedidos: ${formatBRL(input.discountsCents)}`, size: 9.5 },
    { text: `(=) RECEITA BRUTA DO EVENTO: ${formatBRL(input.grossRevenueCents)}`, bold: true, size: 10 },
    { text: `(-) Taxas de maquininhas / recebimentos: ${formatBRL(input.paymentFeesCents)}`, size: 9.5 },
    { text: `(-) Dedução fiscal (${formatFeePercentBps(input.taxPercentBps)}): ${formatBRL(input.taxDeductionCents)}`, size: 9.5 },
    { text: `(=) RECEITA LÍQUIDA APÓS TAXAS: ${formatBRL(input.netRevenueCents)}`, bold: true, size: 10, spaceAfter: 4 },
    {
      text: `(-) Reserva Estrutura ZiNC (${formatFeePercentBps(input.structureFeeBps)} - ${CLOSING_STRUCTURE_BASE_LABELS[input.structureBase as ClosingStructureBase] ?? input.structureBase}): ${formatBRL(input.structureFeeCents)}`,
      bold: true,
      size: 9.5,
      spaceAfter: 4,
    },
    { text: '2. CUSTOS DIRETOS OPERACIONAIS DA FESTA', bold: true, size: 11, spaceBefore: 6, spaceAfter: 2 },
    { text: `- Insumos e estoque requisitado para a festa: ${formatBRL(input.autoSuppliesCostCents)}`, size: 9.5 },
    { text: `- Contas a pagar diretas no centro de custo: ${formatBRL(input.autoFinanceExpensesCents)}`, size: 9.5 },
    { text: `- Comissões comerciais vinculadas: ${formatBRL(input.autoCommissionsCents)}`, size: 9.5 },
    { text: `- Pix de compras diretas no fechamento: ${formatBRL(input.pixPurchasesCents)}`, size: 9.5 },
    { text: `- Equipe / diárias / cachês avulsos: ${formatBRL(input.manualStaffCostsCents)}`, size: 9.5 },
    { text: `- Outros custos operacionais: ${formatBRL(input.manualOtherCostsCents)}`, size: 9.5 },
    { text: `(=) TOTAL DE CUSTOS DIRETOS: ${formatBRL(input.totalDirectCostsCents)}`, bold: true, size: 10, spaceAfter: 4 },
    {
      text: `(=) RESULTADO LÍQUIDO PARTILHÁVEL (DRE): ${formatBRL(input.distributableProfitCents)} (Margem: ${formatFeePercentBps(input.marginPercentBps)})`,
      bold: true,
      size: 11,
      spaceBefore: 4,
      spaceAfter: 6,
    },
    { text: '3. APURAÇÃO ZiNC × PARCERIA E REEMBOLSOS', bold: true, size: 11, spaceBefore: 4, spaceAfter: 2 },
    { text: `- Cota ZiNC Buffet (${formatFeePercentBps(input.zincShareBps)} do lucro): ${formatBRL(input.zincProfitShareCents)}`, size: 9.5 },
    { text: `- Cota ${input.partnerName} (${formatFeePercentBps(input.partnerShareBps)} do lucro): ${formatBRL(input.partnerProfitShareCents)}`, size: 9.5 },
    { text: `- Reembolso Pix/adiantamentos pagos pela ZiNC: ${formatBRL(input.zincReimbursementCents)}`, size: 9.5 },
    { text: `- Reembolso Pix/adiantamentos pagos pela Parceria: ${formatBRL(input.partnerReimbursementCents)}`, size: 9.5 },
  ];

  if (isZinc) {
    lines.push({
      text: `=> TOTAL RETIDO / DEVIDO À ZiNC BUFFET (Estrutura + Cota + Reembolsos): ${formatBRL(input.zincTotalRetentionCents)}`,
      bold: true,
      size: 10.5,
      spaceBefore: 4,
    });
    lines.push({
      text: `=> REPASSE LÍQUIDO PARA ${input.partnerName.toUpperCase()}: ${formatBRL(input.partnerNetTransferCents)}`,
      bold: true,
      size: 10,
      spaceAfter: 6,
    });
  } else {
    lines.push({
      text: `=> VALOR LÍQUIDO DO ACERTO PARA ${input.partnerName.toUpperCase()} (Cota + Reembolsos): ${formatBRL(input.partnerNetTransferCents)}`,
      bold: true,
      size: 11,
      spaceBefore: 4,
      spaceAfter: 6,
    });
  }

  lines.push({
    text: '4. DETALHAMENTO DE EXTRAS E PIX DE COMPRAS',
    bold: true,
    size: 11,
    spaceBefore: 4,
    spaceAfter: 2,
  });

  if (input.items.length === 0) {
    lines.push({ text: 'Nenhum lançamento manual de extra ou Pix de compra registrado.', size: 9 });
  } else {
    input.items.forEach((item, idx) => {
      const typeLabel = CLOSING_ITEM_TYPE_LABELS[item.itemType as ClosingItemType] ?? item.itemType;
      const payerLabel = CLOSING_PAYER_LABELS[item.paidBy as ClosingPayer] ?? item.paidBy;
      const dateStr = item.occurredDate ? ` | ${formatDateBR(item.occurredDate)}` : '';
      const pixStr = item.pixKey ? ` | Pix: ${item.pixKey}` : '';
      const receiptStr = item.pixTxidOrReceipt ? ` | Ref: ${item.pixTxidOrReceipt}` : '';
      const header = `${idx + 1}. [${typeLabel}] ${item.description} — ${formatBRL(item.amountCents)}`;
      for (const wrapped of wrapParagraph(header, 88)) {
        lines.push({ text: wrapped, bold: true, size: 9 });
      }
      const meta = `   Responsável: ${payerLabel}${item.payeeName ? ` | Favorecido: ${item.payeeName}` : ''}${dateStr}${pixStr}${receiptStr}`;
      for (const wrapped of wrapParagraph(meta, 92)) {
        lines.push({ text: wrapped, size: 8.5 });
      }
    });
  }

  const noteText = isZinc ? input.notes : input.partnerNotes || input.notes;
  if (noteText.trim()) {
    lines.push({ text: '5. OBSERVAÇÕES DO FECHAMENTO', bold: true, size: 11, spaceBefore: 6, spaceAfter: 2 });
    for (const wrapped of wrapParagraph(noteText, 90)) {
      lines.push({ text: wrapped, size: 9 });
    }
  }

  if (input.concludedByName) {
    lines.push({
      text: `Fechamento conferido/concluído por: ${input.concludedByName}`,
      size: 9,
      spaceBefore: 8,
    });
  }

  // Paginação A4 simples (595 x 842 pts)
  const pages: string[][] = [];
  let currentOps: string[] = [];
  let y = 790;
  const minY = 54;

  const pushPage = () => {
    if (currentOps.length > 0) {
      pages.push(currentOps);
      currentOps = [];
    }
    y = 790;
  };

  for (const line of lines) {
    const size = line.size ?? 10;
    const step = Math.round(size * 1.42);
    y -= line.spaceBefore ?? 0;
    if (y - step < minY) {
      pushPage();
    }
    const fontKey = line.bold ? '/F2' : '/F1';
    currentOps.push(`BT ${fontKey} ${size} Tf 44 ${y} Td ${encodePdfText(line.text)} Tj ET`);
    y -= step + (line.spaceAfter ?? 0);
  }
  pushPage();
  if (pages.length === 0) pages.push([]);

  // Rodapé com numeração em todas as páginas
  pages.forEach((ops, index) => {
    const footer = `ZiNC Buffet ERP | Fechamento ${input.code} | Página ${index + 1} de ${pages.length}`;
    ops.push(`BT /F1 8 Tf 44 28 Td ${encodePdfText(footer)} Tj ET`);
  });

  // Monta objetos PDF 1.4
  const objects: string[] = [];
  const pageObjNumbers: number[] = [];
  const nextObjNum = () => objects.length + 1;

  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(''); // placeholder para /Pages
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  for (const pageOps of pages) {
    const streamData = pageOps.join('\n');
    const contentNum = nextObjNum();
    objects.push(
      `<< /Length ${Buffer.byteLength(streamData, 'latin1')} >>\nstream\n${streamData}\nendstream`,
    );
    const pageNum = nextObjNum();
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>`,
    );
    pageObjNumbers.push(pageNum);
  }

  objects[1] = `<< /Type /Pages /Kids [${pageObjNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNumbers.length} >>`;

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefPos = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]!).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}

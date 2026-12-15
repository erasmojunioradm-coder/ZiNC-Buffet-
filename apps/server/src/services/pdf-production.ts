import {
  PRODUCTION_DISH_STATUS_LABELS,
  PRODUCTION_ORDER_STATUS_LABELS,
  PRODUCTION_STATION_LABELS,
  PRODUCTION_TASK_PHASE_LABELS,
  STORAGE_LOCATION_LABELS,
  formatDateBR,
  type ProductionDishStatus,
  type ProductionOrderStatus,
  type ProductionStation,
  type ProductionTaskPhase,
  type StorageLocation,
} from '@zinc/shared';

export interface ProductionOrderPdfInput {
  code: string;
  title: string;
  status: string;
  eventTitle: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  clientName: string;
  contractCode: string;
  packageName: string;
  requisitionCode: string;
  adultsCount: number;
  childrenCount: number;
  guestCount: number;
  responsibleName: string;
  dietarySummary: string;
  kitchenNotes: string;
  companyName: string;
  companyCnpj: string;
  dishes: Array<{
    recipeCode: string;
    recipeName: string;
    station: string;
    scaleFactor: number;
    plannedPortions: number;
    preparedPortions: number;
    yieldUnit: string;
    status: string;
    prepSummary: string;
    cakeDetails: string;
  }>;
  ingredients: Array<{
    supplyCode: string;
    supplyName: string;
    storageLocation: string;
    grossRequiredQty: number;
    consumptionUnit: string;
    purchaseUnit: string;
    conversionFactor: number;
    freeAvailableQty: number;
    shortageQty: number;
    sourceRecipes: string[];
  }>;
  tasks: Array<{
    phase: string;
    station: string;
    dueDate: string;
    scheduledTime: string;
    title: string;
    responsibleName: string;
    completed: boolean;
  }>;
  timeline: Array<{
    time: string;
    title: string;
    responsibleName: string;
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
 * Gera PDF 1.4 100% offline da Ficha Operacional da Cozinha (ZiNC Buffet).
 */
export function buildProductionOrderPdfBuffer(data: ProductionOrderPdfInput): Buffer {
  const lines: PdfTextLine[] = [];

  lines.push({
    text: `${data.companyName || 'ZiNC Buffet'}${data.companyCnpj ? ` - CNPJ ${data.companyCnpj}` : ''}`,
    bold: true,
    size: 13,
    spaceAfter: 3,
  });

  lines.push({
    text: `FICHA OPERACIONAL DE PRODUCAO ${data.code} - ${data.title}`,
    bold: true,
    size: 12,
    spaceAfter: 5,
  });

  const statusLabel =
    PRODUCTION_ORDER_STATUS_LABELS[data.status as ProductionOrderStatus] ?? data.status;

  lines.push({
    text: `Status: ${statusLabel} | Data do Evento: ${formatDateBR(data.eventDate)} (${
      data.startTime || '--:--'
    } as ${data.endTime || '--:--'})`,
    size: 9,
    spaceAfter: 3,
  });
  lines.push({
    text: `Evento: ${data.eventTitle} | Salao/Local: ${data.venueName}`,
    size: 9,
    spaceAfter: 3,
  });
  lines.push({
    text: `Cliente: ${data.clientName || '-'} | Publico: ${data.guestCount} convidados (${
      data.adultsCount
    } adultos + ${data.childrenCount} criancas)`,
    size: 9,
    spaceAfter: 3,
  });
  lines.push({
    text: `Cardapio/Pacote: ${data.packageName || 'Personalizado'}${
      data.contractCode ? ` | Contrato: ${data.contractCode}` : ''
    }${data.requisitionCode ? ` | Req. Estoque: ${data.requisitionCode}` : ''}`,
    size: 9,
    spaceAfter: 3,
  });
  if (data.responsibleName) {
    lines.push({
      text: `Chef / Responsavel na Cozinha: ${data.responsibleName}`,
      size: 9,
      spaceAfter: 4,
    });
  }

  if (data.dietarySummary) {
    lines.push({
      text: '----------------------------------------------------------------------------------------------',
      size: 8,
      spaceAfter: 4,
    });
    lines.push({
      text: 'ALERTA DE RESTRICOES ALIMENTARES E ALERGIAS',
      bold: true,
      size: 10,
      spaceAfter: 3,
    });
    for (const w of wrapParagraph(data.dietarySummary, 90)) {
      lines.push({ text: w, size: 9, spaceAfter: 2 });
    }
  }

  lines.push({
    text: '----------------------------------------------------------------------------------------------',
    size: 8,
    spaceAfter: 4,
  });
  lines.push({
    text: '1. MAPA DE PRODUCAO POR PRACA E PRATO',
    bold: true,
    size: 10,
    spaceAfter: 4,
  });

  if (data.dishes.length === 0) {
    lines.push({
      text: 'Nenhum prato/ficha tecnica vinculado a esta ordem.',
      size: 9,
      spaceAfter: 4,
    });
  } else {
    for (let i = 0; i < data.dishes.length; i++) {
      const dish = data.dishes[i]!;
      const stationLabel =
        PRODUCTION_STATION_LABELS[dish.station as ProductionStation] ?? dish.station;
      const dishStatus =
        PRODUCTION_DISH_STATUS_LABELS[dish.status as ProductionDishStatus] ?? dish.status;
      const head = `${i + 1}. ${dish.recipeName}${dish.recipeCode ? ` [${dish.recipeCode}]` : ''} - ${stationLabel}`;
      for (const w of wrapParagraph(head, 90)) {
        lines.push({ text: w, bold: true, size: 9, spaceAfter: 2 });
      }
      lines.push({
        text: `   Planejado: ${dish.plannedPortions} ${dish.yieldUnit} (fator ${dish.scaleFactor}x) | Produzido: ${dish.preparedPortions} | Status: ${dishStatus}`,
        size: 8,
        spaceAfter: dish.prepSummary || dish.cakeDetails ? 2 : 4,
      });
      if (dish.cakeDetails) {
        lines.push({ text: `   Bolo: ${dish.cakeDetails}`, size: 8, spaceAfter: 2 });
      }
      if (dish.prepSummary) {
        for (const w of wrapParagraph(`   Modo/Obs.: ${dish.prepSummary}`, 88)) {
          lines.push({ text: w, size: 8, spaceAfter: 2 });
        }
      }
      lines.push({ text: '', size: 5, spaceAfter: 2 });
    }
  }

  lines.push({
    text: '----------------------------------------------------------------------------------------------',
    size: 8,
    spaceAfter: 4,
  });
  lines.push({
    text: '2. SEPARACAO DE INSUMOS E MATERIAIS (PESO BRUTO)',
    bold: true,
    size: 10,
    spaceAfter: 4,
  });

  if (data.ingredients.length === 0) {
    lines.push({
      text: 'Nenhum insumo calculado automaticamente.',
      size: 9,
      spaceAfter: 4,
    });
  } else {
    for (const ing of data.ingredients) {
      const locLabel =
        STORAGE_LOCATION_LABELS[ing.storageLocation as StorageLocation] ?? ing.storageLocation;
      const purchaseEq =
        ing.conversionFactor > 0
          ? `${(Math.ceil((ing.grossRequiredQty / ing.conversionFactor) * 100) / 100).toFixed(2)} ${ing.purchaseUnit}`
          : '';
      const shortageTxt =
        ing.shortageQty > 0 ? ` | FALTA ESTOQUE: ${ing.shortageQty} ${ing.consumptionUnit}` : '';
      const line = `* ${ing.supplyName}${ing.supplyCode ? ` (${ing.supplyCode})` : ''}: ${
        ing.grossRequiredQty
      } ${ing.consumptionUnit}${purchaseEq ? ` (~${purchaseEq})` : ''} | Local: ${locLabel}${shortageTxt}`;
      for (const w of wrapParagraph(line, 90)) {
        lines.push({ text: w, size: 8, spaceAfter: 2 });
      }
    }
  }

  lines.push({
    text: '----------------------------------------------------------------------------------------------',
    size: 8,
    spaceAfter: 4,
  });
  lines.push({
    text: '3. CRONOGRAMA E CHECKLIST DA COZINHA (D-7 A POS-EVENTO)',
    bold: true,
    size: 10,
    spaceAfter: 4,
  });

  for (const t of data.tasks) {
    const check = t.completed ? '[OK]' : '[  ]';
    const phaseLabel =
      PRODUCTION_TASK_PHASE_LABELS[t.phase as ProductionTaskPhase]?.split('·')[0]?.trim() ?? t.phase;
    const stationLabel =
      PRODUCTION_STATION_LABELS[t.station as ProductionStation] ?? t.station;
    const when = [t.dueDate ? formatDateBR(t.dueDate) : '', t.scheduledTime].filter(Boolean).join(' ');
    const line = `${check} ${phaseLabel}${when ? ` (${when})` : ''} [${stationLabel}] - ${t.title}${
      t.responsibleName ? ` (Resp.: ${t.responsibleName})` : ''
    }`;
    for (const w of wrapParagraph(line, 90)) {
      lines.push({ text: w, size: 8, spaceAfter: 2 });
    }
  }

  if (data.timeline.length > 0 || data.kitchenNotes) {
    lines.push({
      text: '----------------------------------------------------------------------------------------------',
      size: 8,
      spaceAfter: 4,
    });
    if (data.timeline.length > 0) {
      lines.push({
        text: '4. ROTEIRO DE HORARIOS DO DIA D',
        bold: true,
        size: 10,
        spaceAfter: 3,
      });
      for (const item of data.timeline) {
        lines.push({
          text: `${item.time} - ${item.title}${item.responsibleName ? ` (${item.responsibleName})` : ''}`,
          size: 8,
          spaceAfter: 2,
        });
      }
    }
    if (data.kitchenNotes) {
      lines.push({
        text: 'OBSERVACOES DA COZINHA / EVENTO',
        bold: true,
        size: 10,
        spaceAfter: 3,
      });
      for (const w of wrapParagraph(data.kitchenNotes, 90)) {
        lines.push({ text: w, size: 8, spaceAfter: 2 });
      }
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
    const footerText = `${data.companyName || 'ZiNC Buffet'} · Ficha de Producao ${data.code} · Pagina ${i + 1} de ${totalPages}`;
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

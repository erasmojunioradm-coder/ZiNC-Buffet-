import ExcelJS from 'exceljs';
import {
  AppError,
  ErrorCode,
  SUPPLIER_CATEGORIES,
  onlyDigits,
} from '@zinc/shared';

export type ImportKind = 'clients' | 'suppliers' | 'supplies' | 'recipes' | 'opening_balances';

export interface SpreadsheetFieldDef {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
  example: string;
}

export const CLIENT_IMPORT_FIELDS: SpreadsheetFieldDef[] = [
  {
    key: 'personType',
    label: 'Tipo (PF ou PJ)',
    aliases: ['tipo', 'pessoa', 'persontype', 'pf/pj', 'pf_pj'],
    example: 'PF',
  },
  {
    key: 'fullName',
    label: 'Nome completo / Razão social',
    required: true,
    aliases: ['nome', 'nome completo', 'razao social', 'cliente', 'fullname', 'nome_completo'],
    example: 'Mariana Souza Almeida',
  },
  {
    key: 'tradeName',
    label: 'Nome fantasia / Apelido',
    aliases: ['fantasia', 'nome fantasia', 'apelido', 'tradename'],
    example: '',
  },
  {
    key: 'document',
    label: 'CPF ou CNPJ',
    aliases: ['cpf', 'cnpj', 'cpf/cnpj', 'documento', 'document'],
    example: '52998224725',
  },
  {
    key: 'rgIe',
    label: 'RG / Inscrição Estadual',
    aliases: ['rg', 'ie', 'rg/ie', 'inscricao estadual'],
    example: '123456789',
  },
  {
    key: 'birthDate',
    label: 'Data de nascimento (AAAA-MM-DD)',
    aliases: ['nascimento', 'data nascimento', 'aniversario', 'birthdate'],
    example: '1991-05-14',
  },
  {
    key: 'email',
    label: 'E-mail principal',
    aliases: ['email', 'e-mail', 'correio'],
    example: 'mariana.almeida@exemplo.com.br',
  },
  {
    key: 'phone',
    label: 'Telefone / WhatsApp',
    aliases: ['telefone', 'celular', 'whatsapp', 'fone', 'phone'],
    example: '(11) 98765-4321',
  },
  {
    key: 'zipCode',
    label: 'CEP',
    aliases: ['cep', 'zipcode'],
    example: '01310-100',
  },
  {
    key: 'street',
    label: 'Logradouro / Rua',
    aliases: ['rua', 'logradouro', 'endereco', 'street'],
    example: 'Av. Paulista',
  },
  {
    key: 'number',
    label: 'Número',
    aliases: ['numero', 'num', 'nº', 'number'],
    example: '1000',
  },
  {
    key: 'neighborhood',
    label: 'Bairro',
    aliases: ['bairro', 'neighborhood'],
    example: 'Bela Vista',
  },
  {
    key: 'city',
    label: 'Cidade',
    aliases: ['cidade', 'municipio', 'city'],
    example: 'São Paulo',
  },
  {
    key: 'state',
    label: 'UF',
    aliases: ['uf', 'estado', 'state'],
    example: 'SP',
  },
  {
    key: 'origin',
    label: 'Origem',
    aliases: ['origem', 'canal', 'como conheceu', 'origin'],
    example: 'Instagram',
  },
  {
    key: 'tags',
    label: 'Tags (separadas por vírgula)',
    aliases: ['tags', 'etiquetas', 'marcadores'],
    example: 'Casamento, VIP',
  },
  {
    key: 'creditLimitBRL',
    label: 'Limite de crédito (R$)',
    aliases: ['limite', 'limite credito', 'limite de credito', 'creditlimit'],
    example: '15000,00',
  },
  {
    key: 'notes',
    label: 'Observações',
    aliases: ['observacoes', 'obs', 'notas', 'notes'],
    example: 'Prefere contato via WhatsApp à tarde.',
  },
];

export const SUPPLIER_IMPORT_FIELDS: SpreadsheetFieldDef[] = [
  {
    key: 'personType',
    label: 'Tipo (PJ ou PF)',
    aliases: ['tipo', 'pessoa', 'persontype', 'pf/pj'],
    example: 'PJ',
  },
  {
    key: 'companyName',
    label: 'Razão social / Nome',
    required: true,
    aliases: ['razao social', 'nome', 'fornecedor', 'empresa', 'companyname'],
    example: 'Distribuidora Paulista de Bebidas Ltda',
  },
  {
    key: 'tradeName',
    label: 'Nome fantasia',
    aliases: ['fantasia', 'nome fantasia', 'tradename'],
    example: 'Paulista Bebidas',
  },
  {
    key: 'document',
    label: 'CNPJ ou CPF',
    aliases: ['cnpj', 'cpf', 'cpf/cnpj', 'documento', 'document'],
    example: '11222333000181',
  },
  {
    key: 'contactName',
    label: 'Pessoa de contato',
    aliases: ['contato', 'vendedor', 'responsavel', 'contactname'],
    example: 'Carlos Eduardo',
  },
  {
    key: 'email',
    label: 'E-mail',
    aliases: ['email', 'e-mail'],
    example: 'vendas@paulistabebidas.com.br',
  },
  {
    key: 'phone',
    label: 'Telefone',
    aliases: ['telefone', 'fone', 'phone'],
    example: '(11) 3344-5566',
  },
  {
    key: 'whatsapp',
    label: 'WhatsApp',
    aliases: ['whatsapp', 'celular', 'zap'],
    example: '(11) 99887-7665',
  },
  {
    key: 'categories',
    label: 'Categorias (separadas por vírgula)',
    aliases: ['categoria', 'categorias', 'ramo', 'categories'],
    example: SUPPLIER_CATEGORIES[2],
  },
  {
    key: 'paymentTerms',
    label: 'Condições de pagamento',
    aliases: ['pagamento', 'condicao pagamento', 'condicoes', 'prazo'],
    example: '28 dias no boleto',
  },
  {
    key: 'rating',
    label: 'Avaliação (1 a 5)',
    aliases: ['avaliacao', 'nota', 'rating'],
    example: '5',
  },
  {
    key: 'suppliedItems',
    label: 'Insumos fornecidos (separados por vírgula)',
    aliases: ['insumos', 'produtos', 'itens', 'supplieditems'],
    example: 'Refrigerante lata, Água com gás, Suco integral',
  },
  {
    key: 'city',
    label: 'Cidade',
    aliases: ['cidade', 'city'],
    example: 'São Paulo',
  },
  {
    key: 'state',
    label: 'UF',
    aliases: ['uf', 'estado', 'state'],
    example: 'SP',
  },
  {
    key: 'notes',
    label: 'Observações',
    aliases: ['observacoes', 'obs', 'notas', 'notes'],
    example: 'Entrega às terças e sextas pela manhã.',
  },
];

export const SUPPLY_IMPORT_FIELDS: SpreadsheetFieldDef[] = [
  {
    key: 'code',
    label: 'Código (opcional)',
    aliases: ['codigo', 'cod', 'sku', 'code'],
    example: 'INS-0001',
  },
  {
    key: 'name',
    label: 'Nome do insumo / ingrediente',
    required: true,
    aliases: ['nome', 'insumo', 'ingrediente', 'item', 'produto', 'name'],
    example: 'Filé mignon bovino',
  },
  {
    key: 'supplyGroup',
    label: 'Grupo (alimento, bebida, descartavel_consumo, higiene_limpeza, embalagem)',
    aliases: ['grupo', 'tipo', 'supplygroup', 'classe'],
    example: 'alimento',
  },
  {
    key: 'categoryLabel',
    label: 'Subcategoria',
    aliases: ['subcategoria', 'categoria', 'categorylabel'],
    example: 'Carnes',
  },
  {
    key: 'purchaseUnit',
    label: 'Unidade de compra (kg, cx, L, un...)',
    required: true,
    aliases: ['unidade compra', 'un compra', 'compra', 'purchaseunit'],
    example: 'kg',
  },
  {
    key: 'consumptionUnit',
    label: 'Unidade de consumo (g, ml, un...)',
    required: true,
    aliases: ['unidade consumo', 'un consumo', 'consumo', 'consumptionunit'],
    example: 'g',
  },
  {
    key: 'conversionFactor',
    label: 'Fator de conversão (consumo por 1 compra)',
    required: true,
    aliases: ['fator', 'conversao', 'fator conversao', 'conversionfactor'],
    example: '1000',
  },
  {
    key: 'yieldPercent',
    label: 'Aproveitamento (%)',
    aliases: ['aproveitamento', 'rendimento', 'yield', 'yieldpercent'],
    example: '85',
  },
  {
    key: 'purchaseCostBRL',
    label: 'Custo por unidade de compra (R$)',
    required: true,
    aliases: ['custo', 'preco', 'valor', 'custo compra', 'purchasecost'],
    example: '74,90',
  },
  {
    key: 'defaultShelfLifeDays',
    label: 'Validade padrão (dias)',
    aliases: ['validade', 'dias validade', 'shelflife'],
    example: '7',
  },
  {
    key: 'minStockConsumption',
    label: 'Estoque mínimo (na unidade de consumo)',
    aliases: ['estoque minimo', 'minimo', 'minstock'],
    example: '5000',
  },
  {
    key: 'storageLocation',
    label: 'Local (despensa_seca, camara_fria, freezer, adega, deposito_descartaveis)',
    aliases: ['local', 'armazenamento', 'deposito', 'storagelocation'],
    example: 'camara_fria',
  },
  {
    key: 'supplierName',
    label: 'Fornecedor principal',
    aliases: ['fornecedor', 'supplier', 'suppliername'],
    example: 'Frigorífico Central',
  },
  {
    key: 'allergenInfo',
    label: 'Alérgenos',
    aliases: ['alergenos', 'alergenicos', 'allergen'],
    example: 'Não contém',
  },
  {
    key: 'notes',
    label: 'Observações',
    aliases: ['observacoes', 'obs', 'notas', 'notes'],
    example: 'Limpar aparas antes do porcionamento.',
  },
];

export const RECIPE_IMPORT_FIELDS: SpreadsheetFieldDef[] = [
  {
    key: 'code',
    label: 'Código (opcional)',
    aliases: ['codigo', 'cod', 'code'],
    example: 'FIC-0001',
  },
  {
    key: 'name',
    label: 'Nome do prato / receita / bebida',
    required: true,
    aliases: ['nome', 'prato', 'receita', 'item', 'name'],
    example: 'Escalope de Filé ao Molho Madeira',
  },
  {
    key: 'category',
    label: 'Categoria do cardápio',
    aliases: ['categoria', 'category', 'secao'],
    example: 'pratos_principais',
  },
  {
    key: 'serviceFormat',
    label: 'Formato de serviço',
    aliases: ['formato', 'servico', 'serviceformat'],
    example: 'Almoço ou Jantar',
  },
  {
    key: 'yieldPortions',
    label: 'Rendimento (porções)',
    required: true,
    aliases: ['rendimento', 'porcoes', 'yield', 'yieldportions'],
    example: '20',
  },
  {
    key: 'yieldUnit',
    label: 'Unidade de rendimento',
    aliases: ['unidade rendimento', 'un rendimento', 'yieldunit'],
    example: 'porções',
  },
  {
    key: 'adultAvgConsumption',
    label: 'Consumo médio por adulto (porções)',
    aliases: ['consumo adulto', 'adulto', 'adultavg'],
    example: '1',
  },
  {
    key: 'childAvgConsumption',
    label: 'Consumo médio por criança (porções)',
    aliases: ['consumo crianca', 'crianca', 'childavg'],
    example: '0,5',
  },
  {
    key: 'cakeMass',
    label: 'Massa do bolo (se categoria bolos)',
    aliases: ['massa', 'massa bolo', 'cakemass'],
    example: 'Pão de ló de baunilha',
  },
  {
    key: 'cakeFilling',
    label: 'Recheio do bolo (se categoria bolos)',
    aliases: ['recheio', 'recheio bolo', 'cakefilling'],
    example: 'Brigadeiro belga com morango',
  },
  {
    key: 'ingredientsText',
    label: 'Ingredientes (Insumo:Bruto:Líquido; ...)',
    required: true,
    aliases: ['ingredientes', 'insumos', 'composicao', 'ingredientstext'],
    example: 'Filé mignon bovino:3200:2720',
  },
  {
    key: 'prepSummary',
    label: 'Modo de preparo resumido',
    aliases: ['preparo', 'modo preparo', 'prepsummary'],
    example: 'Selar os medalhões em chapa quente e finalizar com redução de vinho.',
  },
  {
    key: 'notes',
    label: 'Observações',
    aliases: ['observacoes', 'obs', 'notas', 'notes'],
    example: 'Servir em réchaud aquecido a 65ºC.',
  },
];

export const OPENING_BALANCE_IMPORT_FIELDS: SpreadsheetFieldDef[] = [
  {
    key: 'entryType',
    label: 'Tipo (receber ou pagar)',
    required: true,
    aliases: ['tipo', 'natureza', 'entrytype', 'receber/pagar'],
    example: 'receber',
  },
  {
    key: 'title',
    label: 'Descrição do título',
    required: true,
    aliases: ['descricao', 'titulo', 'title', 'historico', 'evento'],
    example: 'Saldo sinal festa 15 anos Júlia',
  },
  {
    key: 'counterpartyName',
    label: 'Cliente ou Fornecedor',
    aliases: ['cliente', 'fornecedor', 'pessoa', 'favorecido', 'counterparty'],
    example: 'Mariana Souza Almeida',
  },
  {
    key: 'chartAccountName',
    label: 'Categoria do Plano de Contas',
    aliases: ['categoria', 'plano de contas', 'conta', 'chartaccount'],
    example: 'Contratos de Festas e Eventos',
  },
  {
    key: 'dueDate',
    label: 'Vencimento (AAAA-MM-DD ou DD/MM/AAAA)',
    required: true,
    aliases: ['vencimento', 'data vencimento', 'duedate', 'data'],
    example: '2026-08-15',
  },
  {
    key: 'amountBRL',
    label: 'Valor em aberto (R$)',
    required: true,
    aliases: ['valor', 'valor em aberto', 'amount', 'total'],
    example: '4500,00',
  },
  {
    key: 'paymentMethod',
    label: 'Forma de pagamento',
    aliases: ['forma', 'forma de pagamento', 'pagamento', 'paymentmethod'],
    example: 'pix',
  },
  {
    key: 'notes',
    label: 'Observações',
    aliases: ['observacoes', 'obs', 'notas', 'notes'],
    example: 'Parcela remanescente de contrato anterior à implantação.',
  },
];

function getFieldsForKind(kind: ImportKind): SpreadsheetFieldDef[] {
  if (kind === 'clients') return CLIENT_IMPORT_FIELDS;
  if (kind === 'suppliers') return SUPPLIER_IMPORT_FIELDS;
  if (kind === 'supplies') return SUPPLY_IMPORT_FIELDS;
  if (kind === 'recipes') return RECIPE_IMPORT_FIELDS;
  return OPENING_BALANCE_IMPORT_FIELDS;
}

function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function detectCsvDelimiter(sample: string): string {
  const firstLine = sample.split(/\r?\n/)[0] ?? '';
  const semicolons = (firstLine.match(/;/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  return semicolons >= commas ? ';' : ',';
}

export function parseCsvText(rawText: string): { headers: string[]; rows: Array<Record<string, string>> } {
  const text = rawText.replace(/^\uFEFF/, '');
  if (!text.trim()) {
    return { headers: [], rows: [] };
  }

  const delimiter = detectCsvDelimiter(text);
  const matrix: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    const next = text[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      row.push(current.trim());
      current = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') {
        i += 1;
      }
      row.push(current.trim());
      if (row.some((cell) => cell.length > 0)) {
        matrix.push(row);
      }
      row = [];
      current = '';
    } else {
      current += ch;
    }
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current.trim());
    if (row.some((cell) => cell.length > 0)) {
      matrix.push(row);
    }
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const rawHeaders = matrix[0]!;
  const headers = rawHeaders.map((h, idx) => h || `Coluna_${idx + 1}`);
  const rows = matrix.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = (cells[idx] ?? '').trim();
    });
    return record;
  });

  return { headers, rows };
}

function cellValueToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'object') {
    if ('text' in val && typeof val.text === 'string') return val.text.trim();
    if ('result' in val && val.result !== undefined) return String(val.result).trim();
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text).join('').trim();
    }
  }
  return String(val).trim();
}

export async function parseSpreadsheetBuffer(
  fileName: string,
  buffer: Buffer,
  kind: ImportKind,
) {
  const ext = fileName.toLowerCase().split('.').pop() || '';
  let headers: string[] = [];
  let rows: Array<Record<string, string>> = [];

  if (ext === 'csv' || ext === 'txt') {
    const parsed = parseCsvText(buffer.toString('utf8'));
    headers = parsed.headers;
    rows = parsed.rows;
  } else if (ext === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new AppError(
        ErrorCode.VALIDATION_ERROR,
        'A planilha Excel não possui abas válidas.',
        400,
      );
    }

    const headerRow = worksheet.getRow(1);
    const headerValues: string[] = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      headerValues[colNumber - 1] = cellValueToString(cell.value) || `Coluna_${colNumber}`;
    });
    headers = headerValues.filter((h) => h.length > 0);

    worksheet.eachRow({ includeEmpty: false }, (sheetRow, rowNumber) => {
      if (rowNumber === 1) return;
      const obj: Record<string, string> = {};
      let hasAnyValue = false;
      headers.forEach((h, idx) => {
        const text = cellValueToString(sheetRow.getCell(idx + 1).value);
        obj[h] = text;
        if (text) hasAnyValue = true;
      });
      if (hasAnyValue) {
        rows.push(obj);
      }
    });
  } else {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Formato não suportado. Envie uma planilha .csv ou .xlsx.',
      400,
    );
  }

  if (headers.length === 0) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Não foi possível identificar cabeçalhos na primeira linha da planilha.',
      400,
    );
  }

  const fields = getFieldsForKind(kind);
  const suggestedMapping: Record<string, string> = {};

  for (const field of fields) {
    const exactOrAlias = headers.find((header) => {
      const nh = normalizeHeader(header);
      if (nh === normalizeHeader(field.key) || nh === normalizeHeader(field.label)) {
        return true;
      }
      return field.aliases.some((alias) => nh === normalizeHeader(alias) || nh.includes(normalizeHeader(alias)));
    });
    if (exactOrAlias) {
      suggestedMapping[field.key] = exactOrAlias;
    }
  }

  return {
    headers,
    rows: rows.slice(0, 2000),
    totalRows: rows.length,
    suggestedMapping,
    fields,
  };
}

export async function buildTemplateSpreadsheet(
  kind: ImportKind,
  format: 'csv' | 'xlsx',
): Promise<{ contentType: string; fileName: string; buffer: Buffer }> {
  const fields = getFieldsForKind(kind);
  const baseNameMap: Record<ImportKind, string> = {
    clients: 'modelo-importacao-clientes-zinc',
    suppliers: 'modelo-importacao-fornecedores-zinc',
    supplies: 'modelo-importacao-insumos-zinc',
    recipes: 'modelo-importacao-fichas-tecnicas-zinc',
    opening_balances: 'modelo-saldos-iniciais-financeiro-zinc',
  };
  const sheetTitleMap: Record<ImportKind, string> = {
    clients: 'Clientes',
    suppliers: 'Fornecedores',
    supplies: 'Insumos',
    recipes: 'Fichas Tecnicas',
    opening_balances: 'Saldos Iniciais',
  };
  const baseName = baseNameMap[kind];

  if (format === 'csv') {
    const headerLine = fields.map((f) => `"${f.label.replace(/"/g, '""')}"`).join(';');
    const exampleLine = fields.map((f) => `"${f.example.replace(/"/g, '""')}"`).join(';');
    const csv = `\uFEFF${headerLine}\n${exampleLine}\n`;
    return {
      contentType: 'text/csv; charset=utf-8',
      fileName: `${baseName}.csv`,
      buffer: Buffer.from(csv, 'utf8'),
    };
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ZiNC Buffet ERP';
  const sheet = workbook.addWorksheet(sheetTitleMap[kind]);

  sheet.columns = fields.map((f) => ({
    header: f.label,
    key: f.key,
    width: Math.max(f.label.length + 4, 22),
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FF1C1917' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFEF3C7' },
  };

  const exampleObj: Record<string, string> = {};
  for (const f of fields) {
    exampleObj[f.key] = f.example;
  }
  sheet.addRow(exampleObj);

  const infoSheet = workbook.addWorksheet('Instrucoes');
  infoSheet.columns = [
    { header: 'Campo', key: 'label', width: 34 },
    { header: 'Obrigatorio', key: 'required', width: 14 },
    { header: 'Exemplo', key: 'example', width: 40 },
  ];
  infoSheet.getRow(1).font = { bold: true };
  for (const f of fields) {
    infoSheet.addRow({
      label: f.label,
      required: f.required ? 'Sim' : 'Não',
      example: f.example,
    });
  }

  const out = await workbook.xlsx.writeBuffer();
  return {
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    fileName: `${baseName}.xlsx`,
    buffer: Buffer.from(out),
  };
}

export function parseBrlToCents(rawValue: unknown): number {
  const str = String(rawValue ?? '').trim();
  if (!str) return 0;
  const normalized = str
    .replace(/[R$\s]/g, '')
    .replace(/\.(?=\d{3}(?:[,.]|$))/g, '')
    .replace(',', '.');
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function parseDecimalInput(rawValue: unknown, fallback = 0): number {
  const str = String(rawValue ?? '').trim();
  if (!str) return fallback;
  const normalized = str.replace(/\s/g, '').replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : fallback;
}

export function parseBirthDateNormalized(rawValue: unknown): string {
  const str = String(rawValue ?? '').trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const brMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  }
  return str;
}

export function normalizePersonTypeInput(rawValue: unknown, docDigits: string): 'PF' | 'PJ' {
  const upper = String(rawValue ?? '').trim().toUpperCase();
  if (upper.includes('PJ') || upper.includes('JURID')) return 'PJ';
  if (upper.includes('PF') || upper.includes('FIS')) return 'PF';
  if (onlyDigits(docDigits).length === 14) return 'PJ';
  return 'PF';
}

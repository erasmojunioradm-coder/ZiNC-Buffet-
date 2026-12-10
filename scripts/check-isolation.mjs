import fs from 'node:fs';
import path from 'node:path';

const SCAN_DIRS = ['apps', 'packages'];
const ALLOWED_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.mjs', '.html', '.prisma']);

// Padrões proibidos que indicariam multiempresa ou escopo de varejo/locação fora do Buffet
const FORBIDDEN_PATTERNS = [
  { label: 'Seletor de empresas', regex: /\b(companySwitcher|tenantSelector|selectCompany)\b/i },
  { label: 'Estrutura multiempresa', regex: /\b(multiTenant|multi_tenant|multiempresa)\b/i },
  { label: 'PDV de supermercado/varejo', regex: /\b(pdvVarejo|pdvSupermercado|vendaBalcao)\b/i },
  { label: 'Locação de móveis/arcos de decoração', regex: /\b(aluguelDecoracao|aluguelArcos)\b/i },
];

function walkFiles(dirPath, collected = []) {
  if (!fs.existsSync(dirPath)) return collected;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'release') {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, collected);
    } else if (ALLOWED_EXTENSIONS.has(path.extname(entry.name))) {
      collected.push(fullPath);
    }
  }
  return collected;
}

const violations = [];

for (const dir of SCAN_DIRS) {
  for (const filePath of walkFiles(path.resolve(process.cwd(), dir))) {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const pattern of FORBIDDEN_PATTERNS) {
        if (pattern.regex.test(line)) {
          violations.push({
            file: path.relative(process.cwd(), filePath),
            line: idx + 1,
            rule: pattern.label,
            snippet: line.trim(),
          });
        }
      }
    });
  }
}

if (violations.length > 0) {
  console.error('❌ Violações de isolamento ou escopo encontradas:');
  for (const v of violations) {
    console.error(`  - ${v.file}:${v.line} [${v.rule}] -> ${v.snippet}`);
  }
  process.exit(1);
}

console.log('✅ Varredura de isolamento ZiNC Buffet aprovada (0 violações).');

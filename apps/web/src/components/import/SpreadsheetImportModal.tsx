import { useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { resolveApiBaseUrl } from '../../lib/desktop-bridge';
import { StatusBadge, useToast } from '../ui';

export interface SpreadsheetFieldDef {
  key: string;
  label: string;
  required?: boolean;
  example: string;
}

interface ParsedSpreadsheetResponse {
  headers: string[];
  rows: Array<Record<string, string>>;
  totalRows: number;
  suggestedMapping: Record<string, string>;
  fields: SpreadsheetFieldDef[];
}

interface PreviewRow {
  rowNumber: number;
  status: 'valid' | 'duplicate' | 'error';
  errors: string[];
  data: Record<string, unknown>;
}

interface PreviewResponse {
  total: number;
  validCount: number;
  duplicateCount: number;
  errorCount: number;
  rows: PreviewRow[];
}

interface CommitResponse {
  importedCount: number;
  skippedDuplicates: number;
  errorCount: number;
  errors: Array<{ rowNumber: number; fullName?: string; companyName?: string; reason: string }>;
}

export interface SpreadsheetImportModalProps {
  open: boolean;
  kind: 'clients' | 'suppliers';
  onClose: () => void;
  onImported: () => void;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf('base64,');
      resolve(idx !== -1 ? result.slice(idx + 7) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

export function SpreadsheetImportModal({
  open,
  kind,
  onClose,
  onImported,
}: SpreadsheetImportModalProps) {
  const { showToast } = useToast();
  const [step, setStep] = useState<'upload' | 'mapping' | 'preview' | 'done'>('upload');
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<ParsedSpreadsheetResponse | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [committing, setCommitting] = useState(false);
  const [commitResult, setCommitResult] = useState<CommitResponse | null>(null);

  if (!open) return null;

  const titleLabel = kind === 'clients' ? 'Importar Clientes' : 'Importar Fornecedores';
  const apiBase = resolveApiBaseUrl('');

  const resetWizard = () => {
    setStep('upload');
    setFileName('');
    setParsed(null);
    setMapping({});
    setPreview(null);
    setCommitResult(null);
  };

  const handleClose = () => {
    resetWizard();
    onClose();
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setParsing(true);
    try {
      const dataBase64 = await fileToBase64(file);
      const result = await apiFetch<ParsedSpreadsheetResponse>('/api/v1/import/parse', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          fileName: file.name,
          dataBase64,
        }),
      });
      setFileName(file.name);
      setParsed(result);
      setMapping(result.suggestedMapping);
      setStep('mapping');
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível ler a planilha selecionada.',
        tone: 'error',
      });
    } finally {
      setParsing(false);
    }
  };

  const handleGeneratePreview = async () => {
    if (!parsed) return;
    setPreviewing(true);
    try {
      const data = await apiFetch<PreviewResponse>(`/api/v1/import/${kind}/preview`, {
        method: 'POST',
        body: JSON.stringify({
          rows: parsed.rows,
          mapping,
          skipDuplicates,
        }),
      });
      setPreview(data);
      setStep('preview');
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao validar dados da planilha.',
        tone: 'error',
      });
    } finally {
      setPreviewing(false);
    }
  };

  const handleCommit = async () => {
    if (!parsed) return;
    setCommitting(true);
    try {
      const result = await apiFetch<CommitResponse>(`/api/v1/import/${kind}/commit`, {
        method: 'POST',
        body: JSON.stringify({
          rows: parsed.rows,
          mapping,
          skipDuplicates,
        }),
      });
      setCommitResult(result);
      setStep('done');
      onImported();
      showToast({
        title: `${result.importedCount} registro(s) importado(s) com sucesso.`,
        tone: 'success',
      });
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao gravar importação.',
        tone: 'error',
      });
    } finally {
      setCommitting(false);
    }
  };

  const handleDownloadErrorsReport = (
    rowsToReport: Array<{ line: number; name: string; status: string; message: string }>,
  ) => {
    const header = '"Linha";"Registro";"Situação";"Detalhes"\n';
    const body = rowsToReport
      .map(
        (r) =>
          `"${r.line}";"${r.name.replace(/"/g, '""')}";"${r.status}";"${r.message.replace(/"/g, '""')}"`,
      )
      .join('\n');
    const blob = new Blob([`\uFEFF${header}${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `relatorio-erros-importacao-${kind}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={titleLabel}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4 dark:border-stone-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900 dark:text-stone-50">
                {titleLabel} via Planilha (CSV ou Excel)
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Baixe a planilha modelo, mapeie as colunas, revise a pré-visualização e importe com segurança.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar assistente"
            className="rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {step === 'upload' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 dark:border-stone-800 dark:bg-stone-950/60">
                <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  1. Baixe a planilha modelo (opcional)
                </p>
                <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">
                  Já vem com as colunas corretas e uma linha de exemplo do ZiNC Buffet.
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <a
                    href={`${apiBase}/api/v1/import/templates/${kind}?format=xlsx`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  >
                    <Download className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>Baixar modelo Excel (.xlsx)</span>
                  </a>
                  <a
                    href={`${apiBase}/api/v1/import/templates/${kind}?format=csv`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  >
                    <Download className="h-4 w-4 text-stone-600" aria-hidden="true" />
                    <span>Baixar modelo CSV (.csv)</span>
                  </a>
                </div>
              </div>

              <div className="rounded-2xl border-2 border-dashed border-stone-300 p-8 text-center dark:border-stone-700">
                <Upload className="mx-auto h-10 w-10 text-amber-600" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-stone-900 dark:text-stone-100">
                  2. Envie sua planilha preenchida (.xlsx ou .csv)
                </p>
                <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                  Até 2.000 linhas por vez. Se os nomes das colunas forem diferentes, você poderá mapear na próxima etapa.
                </p>
                <label className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-stone-950 hover:bg-amber-400">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>{parsing ? 'Lendo planilha...' : 'Selecionar arquivo'}</span>
                  <input
                    type="file"
                    accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onChange={handleFileUpload}
                    disabled={parsing}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          )}

          {step === 'mapping' && parsed && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/30">
                <div>
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Arquivo: {fileName}
                  </p>
                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    {parsed.totalRows} linha(s) encontrada(s) · {parsed.headers.length} coluna(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetWizard}
                  className="text-xs font-semibold text-amber-800 hover:underline dark:text-amber-300"
                >
                  Trocar arquivo
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {parsed.fields.map((field) => (
                  <div
                    key={field.key}
                    className="rounded-xl border border-stone-200 bg-stone-50/50 p-3 dark:border-stone-800 dark:bg-stone-950/50"
                  >
                    <label className="mb-1 flex items-center justify-between text-xs font-semibold text-stone-800 dark:text-stone-200">
                      <span>
                        {field.label}
                        {field.required ? ' *' : ''}
                      </span>
                      <span className="font-normal text-stone-400">Ex.: {field.example}</span>
                    </label>
                    <select
                      value={mapping[field.key] ?? ''}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="min-h-[40px] w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                    >
                      <option value="">-- Ignorar campo --</option>
                      {parsed.headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2.5 text-sm text-stone-800 dark:text-stone-200">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="h-4 w-4 rounded border-stone-300 accent-amber-500"
                />
                <span>
                  Ignorar automaticamente linhas com CPF/CNPJ ou telefone já cadastrado no ZiNC Buffet
                </span>
              </label>
            </div>
          )}

          {step === 'preview' && preview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-stone-200 p-3 dark:border-stone-800">
                  <p className="text-xs text-stone-500">Total lido</p>
                  <p className="text-xl font-bold tabular-nums text-stone-900 dark:text-stone-100">
                    {preview.total}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">Prontos</p>
                  <p className="text-xl font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
                    {preview.validCount}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                  <p className="text-xs text-amber-800 dark:text-amber-300">Duplicados</p>
                  <p className="text-xl font-bold tabular-nums text-amber-900 dark:text-amber-200">
                    {preview.duplicateCount}
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50/50 p-3 dark:border-red-900 dark:bg-red-950/30">
                  <p className="text-xs text-red-700 dark:text-red-300">Com erro</p>
                  <p className="text-xl font-bold tabular-nums text-red-800 dark:text-red-200">
                    {preview.errorCount}
                  </p>
                </div>
              </div>

              {(preview.errorCount > 0 || preview.duplicateCount > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Linhas com erro não serão importadas. Você pode baixar o relatório completo para corrigir na planilha.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadErrorsReport(
                        preview.rows
                          .filter((r) => r.status !== 'valid')
                          .map((r) => ({
                            line: r.rowNumber,
                            name: String(
                              r.data.fullName || r.data.companyName || '(sem identificação)',
                            ),
                            status: r.status === 'duplicate' ? 'Duplicado' : 'Erro de validação',
                            message: r.errors.join('; '),
                          })),
                      )
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1 font-semibold text-amber-900 hover:bg-amber-100 dark:bg-stone-900 dark:text-amber-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Baixar relatório de erros</span>
                  </button>
                </div>
              )}

              <div className="max-h-72 overflow-auto rounded-xl border border-stone-200 dark:border-stone-800">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-stone-50 text-stone-600 dark:bg-stone-950 dark:text-stone-300">
                    <tr>
                      <th className="px-3 py-2">Linha</th>
                      <th className="px-3 py-2">Nome / Empresa</th>
                      <th className="px-3 py-2">Documento</th>
                      <th className="px-3 py-2">Situação</th>
                      <th className="px-3 py-2">Observação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {preview.rows.slice(0, 100).map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="px-3 py-2 tabular-nums">{row.rowNumber}</td>
                        <td className="px-3 py-2 font-medium">
                          {String(row.data.fullName || row.data.companyName || '-')}
                        </td>
                        <td className="px-3 py-2 tabular-nums">
                          {String(row.data.document || '-')}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge
                            label={
                              row.status === 'valid'
                                ? 'Válido'
                                : row.status === 'duplicate'
                                  ? 'Duplicado'
                                  : 'Erro'
                            }
                            variant={
                              row.status === 'valid'
                                ? 'success'
                                : row.status === 'duplicate'
                                  ? 'warning'
                                  : 'danger'
                            }
                          />
                        </td>
                        <td className="px-3 py-2 text-stone-600 dark:text-stone-400">
                          {row.errors.join('; ') || 'Pronto para importar'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {step === 'done' && commitResult && (
            <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 text-center dark:border-emerald-900 dark:bg-emerald-950/20">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" aria-hidden="true" />
              <h4 className="text-lg font-bold text-stone-900 dark:text-stone-50">
                Importação concluída!
              </h4>
              <p className="text-sm text-stone-700 dark:text-stone-300">
                <strong>{commitResult.importedCount}</strong> registro(s) importado(s),{' '}
                <strong>{commitResult.skippedDuplicates}</strong> duplicado(s) ignorado(s) e{' '}
                <strong>{commitResult.errorCount}</strong> linha(s) não importada(s).
              </p>

              {commitResult.errors.length > 0 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadErrorsReport(
                        commitResult.errors.map((e) => ({
                          line: e.rowNumber,
                          name: e.fullName || e.companyName || '-',
                          status: 'Não importado',
                          message: e.reason,
                        })),
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Baixar relatório de erros</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-stone-200 px-6 py-4 dark:border-stone-800">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200"
          >
            {step === 'done' ? 'Fechar' : 'Cancelar'}
          </button>

          <div className="flex items-center gap-3">
            {step === 'mapping' && (
              <button
                type="button"
                onClick={handleGeneratePreview}
                disabled={previewing}
                className="min-h-[44px] rounded-xl bg-amber-500 px-5 py-2 text-sm font-semibold text-stone-950 hover:bg-amber-400 disabled:opacity-60"
              >
                {previewing ? 'Validando linhas...' : 'Pré-visualizar e validar'}
              </button>
            )}

            {step === 'preview' && preview && (
              <>
                <button
                  type="button"
                  onClick={() => setStep('mapping')}
                  className="min-h-[44px] rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200"
                >
                  Voltar ao mapeamento
                </button>
                <button
                  type="button"
                  onClick={handleCommit}
                  disabled={committing || (preview.validCount === 0 && skipDuplicates)}
                  className="min-h-[44px] rounded-xl bg-amber-500 px-5 py-2 text-sm font-semibold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {committing
                    ? 'Importando...'
                    : `Importar ${skipDuplicates ? preview.validCount : preview.validCount + preview.duplicateCount} registro(s)`}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

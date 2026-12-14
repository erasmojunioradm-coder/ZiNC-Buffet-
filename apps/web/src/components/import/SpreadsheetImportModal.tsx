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
  kind: 'clients' | 'suppliers' | 'supplies' | 'recipes' | 'opening_balances';
  extraCommitBody?: Record<string, unknown>;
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
  extraCommitBody,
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

  const titleMap: Record<SpreadsheetImportModalProps['kind'], string> = {
    clients: 'Importar Clientes',
    suppliers: 'Importar Fornecedores',
    supplies: 'Importar Insumos e Ingredientes',
    recipes: 'Importar Fichas Técnicas',
    opening_balances: 'Importar Saldos Iniciais em Aberto',
  };
  const titleLabel = titleMap[kind];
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
          ...(extraCommitBody ?? {}),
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
          ...(extraCommitBody ?? {}),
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={titleLabel}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0099E5]/12 text-[#0099E5] dark:bg-[#0099E5]/20 dark:text-[#00D2FF]">
              <FileSpreadsheet className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                {titleLabel} via Planilha (CSV ou Excel)
              </h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Baixe a planilha modelo, mapeie as colunas, revise a pré-visualização e importe com segurança.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar assistente"
            className="rounded-lg p-2 text-[#64748B] hover:bg-[#F4F7FA] hover:text-[#0B1E38] dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {step === 'upload' && (
            <div className="space-y-4">
              <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F4F7FA] p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-sm font-semibold text-[#0B1E38] dark:text-slate-100">
                  1. Baixe a planilha modelo (opcional)
                </p>
                <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                  Já vem com as colunas corretas e uma linha de exemplo do ZiNC Buffet.
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <a
                    href={`${apiBase}/api/v1/import/templates/${kind}?format=xlsx`}
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <Download className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                    <span>Baixar modelo Excel (.xlsx)</span>
                  </a>
                  <a
                    href={`${apiBase}/api/v1/import/templates/${kind}?format=csv`}
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <Download className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                    <span>Baixar modelo CSV (.csv)</span>
                  </a>
                </div>
              </div>

              <div className="rounded-[12px] border-2 border-dashed border-[#CBD5E1] p-7 text-center dark:border-slate-700">
                <Upload className="mx-auto h-9 w-9 text-[#0099E5]" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-[#0B1E38] dark:text-slate-100">
                  2. Envie sua planilha preenchida (.xlsx ou .csv)
                </p>
                <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                  Até 2.000 linhas por vez. Se os nomes das colunas forem diferentes, você poderá mapear na próxima etapa.
                </p>
                <label className="mt-4 inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8]">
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
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#0099E5]/30 bg-[#0099E5]/8 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/50">
                <div>
                  <p className="text-sm font-semibold text-[#0B1E38] dark:text-slate-100">
                    Arquivo: {fileName}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    {parsed.totalRows} linha(s) encontrada(s) · {parsed.headers.length} coluna(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetWizard}
                  className="text-xs font-semibold text-[#0099E5] hover:underline dark:text-[#00D2FF]"
                >
                  Trocar arquivo
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {parsed.fields.map((field) => (
                  <div
                    key={field.key}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-3 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <label className="mb-1 flex items-center justify-between text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                      <span>
                        {field.label}
                        {field.required ? ' *' : ''}
                      </span>
                      <span className="font-normal text-[#64748B]">Ex.: {field.example}</span>
                    </label>
                    <select
                      value={mapping[field.key] ?? ''}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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

              <label className="flex items-center gap-2.5 text-sm text-[#0B1E38] dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0099E5]"
                />
                <span>
                  Ignorar automaticamente registros duplicados já cadastrados no ZiNC Buffet
                </span>
              </label>
            </div>
          )}

          {step === 'preview' && preview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#E2E8F0] p-3 dark:border-slate-800">
                  <p className="text-xs text-[#64748B]">Total lido</p>
                  <p className="text-xl font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {preview.total}
                  </p>
                </div>
                <div className="rounded-lg border border-[#10B981]/30 bg-[#10B981]/8 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                  <p className="text-xs text-[#059669] dark:text-emerald-300">Prontos</p>
                  <p className="text-xl font-bold tabular-nums text-[#059669] dark:text-emerald-200">
                    {preview.validCount}
                  </p>
                </div>
                <div className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                  <p className="text-xs text-[#B45309] dark:text-amber-300">Duplicados</p>
                  <p className="text-xl font-bold tabular-nums text-[#B45309] dark:text-amber-200">
                    {preview.duplicateCount}
                  </p>
                </div>
                <div className="rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/8 p-3 dark:border-red-900 dark:bg-red-950/30">
                  <p className="text-xs text-[#DC2626] dark:text-red-300">Com erro</p>
                  <p className="text-xl font-bold tabular-nums text-[#DC2626] dark:text-red-200">
                    {preview.errorCount}
                  </p>
                </div>
              </div>

              {(preview.errorCount > 0 || preview.duplicateCount > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-2.5 text-xs text-[#92400E] dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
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
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Baixar relatório de erros</span>
                  </button>
                </div>
              )}

              <div className="max-h-72 overflow-auto rounded-lg border border-[#E2E8F0] dark:border-slate-800">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-[#F4F7FA] text-[#64748B] dark:bg-slate-950 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2">Linha</th>
                      <th className="px-3 py-2">Nome / Descrição</th>
                      <th className="px-3 py-2">Código / Documento</th>
                      <th className="px-3 py-2">Situação</th>
                      <th className="px-3 py-2">Observação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                    {preview.rows.slice(0, 100).map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="px-3 py-2 tabular-nums">{row.rowNumber}</td>
                        <td className="px-3 py-2 font-medium text-[#0B1E38] dark:text-slate-100">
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
                        <td className="px-3 py-2 text-[#64748B] dark:text-slate-400">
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
            <div className="space-y-4 rounded-[12px] border border-[#10B981]/30 bg-[#10B981]/8 p-6 text-center dark:border-emerald-900 dark:bg-emerald-950/20">
              <CheckCircle2 className="mx-auto h-11 w-11 text-[#10B981]" aria-hidden="true" />
              <h4 className="text-lg font-bold text-[#0B1E38] dark:text-slate-50">
                Importação concluída!
              </h4>
              <p className="text-sm text-[#64748B] dark:text-slate-300">
                <strong className="text-[#0B1E38] dark:text-white">{commitResult.importedCount}</strong> registro(s) importado(s),{' '}
                <strong className="text-[#0B1E38] dark:text-white">{commitResult.skippedDuplicates}</strong> duplicado(s) ignorado(s) e{' '}
                <strong className="text-[#0B1E38] dark:text-white">{commitResult.errorCount}</strong> linha(s) não importada(s).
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
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Baixar relatório de erros</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {step === 'done' ? 'Fechar' : 'Cancelar'}
          </button>

          <div className="flex items-center gap-2.5">
            {step === 'mapping' && (
              <button
                type="button"
                onClick={handleGeneratePreview}
                disabled={previewing}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
              >
                {previewing ? 'Validando linhas...' : 'Pré-visualizar e validar'}
              </button>
            )}

            {step === 'preview' && preview && (
              <>
                <button
                  type="button"
                  onClick={() => setStep('mapping')}
                  className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Voltar ao mapeamento
                </button>
                <button
                  type="button"
                  onClick={handleCommit}
                  disabled={committing || (preview.validCount === 0 && skipDuplicates)}
                  className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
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

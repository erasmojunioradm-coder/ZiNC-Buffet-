import { useEffect, useState, type ChangeEvent } from 'react';
import {
  ATTACHMENT_CATEGORIES,
  ATTACHMENT_CATEGORY_LABELS,
  MAX_ATTACHMENT_SIZE_BYTES,
  formatDateTimeBR,
  type AttachmentCategory,
  type AttachmentEntityType,
} from '@zinc/shared';
import {
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { resolveApiBaseUrl } from '../../lib/desktop-bridge';
import { ConfirmDialog, EmptyState, Skeleton, StatusBadge, useToast } from '../ui';

export interface AttachmentRecord {
  id: string;
  entityType: AttachmentEntityType;
  entityId: string;
  category: AttachmentCategory;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByName: string;
  createdAt: string;
  fileUrl: string;
  isImage: boolean;
  isPdf: boolean;
}

export interface AttachmentManagerProps {
  entityType: AttachmentEntityType;
  entityId: string;
  canCreate?: boolean;
  canDelete?: boolean;
  onChanged?: (count: number) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileToBase64(file: Blob): Promise<string> {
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

async function compressImageIfNeeded(
  file: File,
): Promise<{ mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; base64: string; compressed: boolean }> {
  const allowedImage =
    file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp';
  if (!allowedImage) {
    throw new Error('Formato de imagem inválido.');
  }

  // Imagens menores que 220 KB vão sem recomprimir para preservar nitidez de documentos
  if (file.size <= 220 * 1024) {
    return {
      mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
      base64: await fileToBase64(file),
      compressed: false,
    };
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível abrir a imagem selecionada.'));
      el.src = bitmapUrl;
    });

    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        base64: await fileToBase64(file),
        compressed: false,
      };
    }

    ctx.drawImage(img, 0, 0, width, height);
    const outMime: 'image/jpeg' | 'image/webp' =
      file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), outMime, 0.82),
    );

    if (!blob || blob.size >= file.size) {
      return {
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        base64: await fileToBase64(file),
        compressed: false,
      };
    }

    return {
      mimeType: outMime,
      base64: await fileToBase64(blob),
      compressed: true,
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function AttachmentManager({
  entityType,
  entityId,
  canCreate = true,
  canDelete = true,
  onChanged,
}: AttachmentManagerProps) {
  const { showToast } = useToast();
  const [items, setItems] = useState<AttachmentRecord[]>([]);
  const [loadedKey, setLoadedKey] = useState('');
  const [uploading, setUploading] = useState(false);
  const [category, setCategory] = useState<AttachmentCategory>('documento');
  const [title, setTitle] = useState('');
  const [previewItem, setPreviewItem] = useState<AttachmentRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AttachmentRecord | null>(null);

  const apiBase = resolveApiBaseUrl('');
  const currentKey = `${entityType}:${entityId}`;
  const loading = loadedKey !== currentKey;

  useEffect(() => {
    let active = true;
    apiFetch<AttachmentRecord[]>(
      `/api/v1/attachments?entityType=${encodeURIComponent(entityType)}&entityId=${encodeURIComponent(entityId)}`,
    )
      .then((data) => {
        if (!active) return;
        setItems(data);
        onChanged?.(data.length);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title: err instanceof ApiClientError ? err.message : 'Falha ao carregar anexos.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoadedKey(currentKey);
      });
    return () => {
      active = false;
    };
  }, [entityType, entityId, currentKey, onChanged, showToast]);

  const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const isPdf = file.type === 'application/pdf';
    const isImage =
      file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp';

    if (!isPdf && !isImage) {
      showToast({
        title: 'Envie apenas fotos (JPG, PNG, WebP) ou documentos PDF.',
        tone: 'error',
      });
      return;
    }

    if (isPdf && file.size > MAX_ATTACHMENT_SIZE_BYTES) {
      showToast({ title: 'O PDF excede o limite máximo de 5 MB.', tone: 'error' });
      return;
    }

    setUploading(true);
    try {
      let mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' =
        'application/pdf';
      let dataBase64 = '';
      let wasCompressed = false;

      if (isImage) {
        const processed = await compressImageIfNeeded(file);
        mimeType = processed.mimeType;
        dataBase64 = processed.base64;
        wasCompressed = processed.compressed;
      } else {
        dataBase64 = await fileToBase64(file);
      }

      const estimatedBytes = Math.ceil((dataBase64.length * 3) / 4);
      if (estimatedBytes > MAX_ATTACHMENT_SIZE_BYTES) {
        showToast({
          title: 'Mesmo após compressão, o arquivo ultrapassa 5 MB.',
          tone: 'error',
        });
        return;
      }

      const created = await apiFetch<AttachmentRecord>('/api/v1/attachments', {
        method: 'POST',
        body: JSON.stringify({
          entityType,
          entityId,
          category,
          title: title.trim() || file.name,
          fileName: file.name,
          mimeType,
          dataBase64,
        }),
      });

      setItems((prev) => {
        const next = [created, ...prev];
        onChanged?.(next.length);
        return next;
      });
      setTitle('');
      showToast({
        title: wasCompressed
          ? 'Imagem otimizada automaticamente e anexada com sucesso.'
          : 'Anexo salvo com sucesso.',
        tone: 'success',
      });
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Não foi possível enviar o anexo.',
        tone: 'error',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/v1/attachments/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== deleteTarget.id);
        onChanged?.(next.length);
        return next;
      });
      if (previewItem?.id === deleteTarget.id) {
        setPreviewItem(null);
      }
      showToast({ title: 'Anexo excluído.', tone: 'success' });
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao excluir anexo.',
        tone: 'error',
      });
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-4">
      {canCreate && (
        <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F4F7FA] p-4 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[#0B1E38] dark:text-slate-300">
                Tipo do anexo
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AttachmentCategory)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {ATTACHMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {ATTACHMENT_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-5">
              <label className="mb-1 block text-xs font-semibold text-[#0B1E38] dark:text-slate-300">
                Descrição rápida (opcional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: RG frente e verso, comprovante de sinal, layout..."
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#007AB8]">
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{uploading ? 'Enviando...' : 'Anexar foto ou PDF'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleFileSelected}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
            </div>
          </div>
          <p className="mt-2 text-xs text-[#64748B] dark:text-slate-400">
            Formatos aceitos: JPG, PNG, WebP (com compressão automática) e PDF até 5 MB.
          </p>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-28 w-full rounded-[12px]" />
          <Skeleton className="h-28 w-full rounded-[12px]" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          illustration="document"
          title="Nenhum documento ou foto anexado"
          description="Envie documentos, comprovantes, fotos ou layout de salão vinculados a este registro."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const fullUrl = `${apiBase}${item.fileUrl}`;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-[12px] border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex items-start gap-3">
                  {item.isImage ? (
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] dark:border-slate-800 dark:bg-slate-900"
                      title="Ampliar imagem"
                    >
                      <img
                        src={fullUrl}
                        alt={item.title || item.fileName}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#0099E5]/10 text-[#0099E5] dark:border-slate-800 dark:bg-[#0099E5]/20 dark:text-[#00D2FF]"
                      title="Visualizar PDF"
                    >
                      <FileText className="h-7 w-7" aria-hidden="true" />
                    </button>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <StatusBadge
                        label={ATTACHMENT_CATEGORY_LABELS[item.category]}
                        variant="neutral"
                      />
                    </div>
                    <p
                      className="truncate text-sm font-semibold text-[#0B1E38] dark:text-slate-100"
                      title={item.title || item.fileName}
                    >
                      {item.title || item.fileName}
                    </p>
                    <p className="text-xs text-[#64748B] tabular-nums dark:text-slate-400">
                      {formatBytes(item.sizeBytes)} · {formatDateTimeBR(item.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2.5 dark:border-slate-800">
                  <span className="inline-flex items-center gap-1 text-xs text-[#64748B] dark:text-slate-400">
                    {item.isImage ? (
                      <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{item.uploadedByName || 'ZiNC Buffet'}</span>
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ver</span>
                    </button>
                    <a
                      href={`${fullUrl}?download=1`}
                      download={item.fileName}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      title="Baixar arquivo"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="inline-flex min-h-[34px] items-center rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-[#EF4444] hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/60"
                        title="Excluir anexo"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Visualização do anexo"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <div className="min-w-0">
                <h4 className="truncate text-sm font-bold text-[#0B1E38] dark:text-slate-50">
                  {previewItem.title || previewItem.fileName}
                </h4>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  {ATTACHMENT_CATEGORY_LABELS[previewItem.category]} ·{' '}
                  {formatBytes(previewItem.sizeBytes)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`${apiBase}${previewItem.fileUrl}?download=1`}
                  download={previewItem.fileName}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Baixar</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="rounded-lg p-2 text-[#64748B] hover:bg-[#F4F7FA] hover:text-[#0B1E38] dark:hover:bg-slate-800"
                  aria-label="Fechar visualização"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 dark:bg-slate-950">
              {previewItem.isImage ? (
                <div className="flex min-h-[320px] items-center justify-center">
                  <img
                    src={`${apiBase}${previewItem.fileUrl}`}
                    alt={previewItem.title || previewItem.fileName}
                    className="max-h-[72vh] rounded-lg object-contain shadow-md"
                  />
                </div>
              ) : (
                <iframe
                  src={`${apiBase}${previewItem.fileUrl}`}
                  title={previewItem.fileName}
                  className="h-[72vh] w-full rounded-lg border border-[#E2E8F0] bg-white dark:border-slate-800"
                />
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Excluir anexo?"
        description={`O arquivo "${deleteTarget?.title || deleteTarget?.fileName}" será removido deste registro e registrado na auditoria.`}
        confirmLabel="Excluir anexo"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

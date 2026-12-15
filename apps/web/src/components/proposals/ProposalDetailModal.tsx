import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  EVENT_VENUE_MODES,
  EVENT_VENUE_MODE_LABELS,
  PROPOSAL_BILLING_BASIS_LABELS,
  PROPOSAL_ITEM_TYPE_LABELS,
  PROPOSAL_STATUS_LABELS,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  getSaoPauloDateKey,
  type EventVenueMode,
  type ProposalBillingBasis,
  type ProposalItemType,
  type ProposalStatus,
} from '@zinc/shared';
import {
  Archive,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  FileSignature,
  FileSpreadsheet,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { resolveApiBaseUrl } from '../../lib/desktop-bridge';
import { AttachmentManager } from '../attachments/AttachmentManager';
import {
  ConfirmDialog,
  DatePicker,
  EmptyState,
  FormField,
  Skeleton,
  StatusBadge,
  Tabs,
  useToast,
  type StatusVariant,
  type TabItem,
} from '../ui';
import type {
  ProposalDetailResponse,
  ProposalTemplateOption,
  ProposalVenueOption,
} from './types';

export function proposalStatusToVariant(status: ProposalStatus): StatusVariant {
  switch (status) {
    case 'rascunho':
      return 'neutral';
    case 'enviada':
      return 'info';
    case 'em_negociacao':
      return 'amber';
    case 'aprovada':
    case 'convertida':
      return 'success';
    case 'recusada':
    case 'expirada':
      return 'danger';
  }
}

export interface ProposalDetailModalProps {
  proposalId: string;
  contractTemplates: ProposalTemplateOption[];
  venues: ProposalVenueOption[];
  canEdit: boolean;
  canCreate: boolean;
  canDelete: boolean;
  canConvertContract: boolean;
  canExport: boolean;
  onClose: () => void;
  onEdit: (detail: ProposalDetailResponse['item']) => void;
  onChanged: () => Promise<void>;
}

export function ProposalDetailModal({
  proposalId,
  contractTemplates,
  venues,
  canEdit,
  canCreate,
  canDelete,
  canConvertContract,
  canExport,
  onClose,
  onEdit,
  onChanged,
}: ProposalDetailModalProps) {
  const { showToast } = useToast();
  const [detail, setDetail] = useState<ProposalDetailResponse['item'] | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [reloadToken, setReloadToken] = useState(0);
  const [subTab, setSubTab] = useState('orcamento');

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);

  const [convertTemplateId, setConvertTemplateId] = useState('');
  const [convertTitle, setConvertTitle] = useState('');
  const [convertEventDate, setConvertEventDate] = useState('');
  const [convertStartTime, setConvertStartTime] = useState('19:00');
  const [convertEndTime, setConvertEndTime] = useState('23:30');
  const [convertVenueId, setConvertVenueId] = useState('');
  const [convertVenueMode, setConvertVenueMode] = useState<EventVenueMode>('salao_proprio');
  const [convertVenueName, setConvertVenueName] = useState('Salão Principal ZiNC Buffet');
  const [convertPaymentTerms, setConvertPaymentTerms] = useState('');
  const [convertCreateEvent, setConvertCreateEvent] = useState(true);
  const [converting, setConverting] = useState(false);

  const apiBase = resolveApiBaseUrl('');
  const currentKey = `${proposalId}:${reloadToken}`;
  const loading = loadedKey !== currentKey;

  const reloadDetail = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<ProposalDetailResponse>(`/api/v1/proposals/${proposalId}`)
      .then((res) => {
        if (!active) return;
        setDetail(res.item);

        const defaultTpl =
          contractTemplates.find((t) => t.isDefault) ?? contractTemplates[0];
        setConvertTemplateId(defaultTpl?.id ?? '');
        setConvertTitle(`Contrato ${res.item.title}`);
        setConvertEventDate(res.item.eventDate || getSaoPauloDateKey());
        setConvertStartTime(res.item.startTime || '19:00');
        setConvertEndTime(res.item.endTime || '23:30');
        setConvertVenueId(res.item.venueId ?? '');
        setConvertVenueMode(res.item.venueMode || 'salao_proprio');
        setConvertVenueName(res.item.venueName || 'Salão Principal ZiNC Buffet');
        setConvertPaymentTerms(res.item.paymentTerms);
        setConvertCreateEvent(!res.item.buffetEventId);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof ApiClientError ? err.message : 'Erro ao carregar proposta comercial.',
          tone: 'error',
        });
        onClose();
      })
      .finally(() => {
        if (active) setLoadedKey(currentKey);
      });

    return () => {
      active = false;
    };
  }, [contractTemplates, currentKey, onClose, proposalId, showToast]);

  const handleStatusChange = async (
    nextStatus: 'enviada' | 'em_negociacao' | 'aprovada' | 'recusada' | 'expirada',
    reason = '',
  ) => {
    try {
      await apiFetch(`/api/v1/proposals/${proposalId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: nextStatus, reason }),
      });
      showToast({
        title: `Proposta marcada como "${PROPOSAL_STATUS_LABELS[nextStatus]}".`,
        tone: 'success',
      });
      reloadDetail();
      await onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao atualizar status.',
        tone: 'error',
      });
    }
  };

  const handleDuplicate = async () => {
    try {
      const res = await apiFetch<{ item: { code: string } }>(
        `/api/v1/proposals/${proposalId}/duplicate`,
        { method: 'POST', body: JSON.stringify({}) },
      );
      showToast({
        title: `Cópia ${res.item.code} criada como rascunho.`,
        tone: 'success',
      });
      await onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao duplicar proposta.',
        tone: 'error',
      });
    }
  };

  const handleArchivePdf = async () => {
    try {
      await apiFetch(`/api/v1/proposals/${proposalId}/archive-pdf`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showToast({
        title: 'PDF da proposta arquivado na aba Anexos.',
        tone: 'success',
      });
      setSubTab('anexos');
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao arquivar PDF.',
        tone: 'error',
      });
    }
  };

  const handleConvert = async (e: FormEvent) => {
    e.preventDefault();
    setConverting(true);
    try {
      const res = await apiFetch<{ contract: { code: string } }>(
        `/api/v1/proposals/${proposalId}/convert`,
        {
          method: 'POST',
          body: JSON.stringify({
            templateId: convertTemplateId || null,
            contractTitle: convertTitle.trim(),
            contractStatus: 'aguardando_assinatura',
            createAgendaEvent: convertCreateEvent,
            eventDate: convertEventDate,
            startTime: convertStartTime,
            endTime: convertEndTime,
            venueId: convertVenueId || null,
            venueMode: convertVenueMode,
            venueName: convertVenueName,
            paymentTerms: convertPaymentTerms,
            notes: '',
          }),
        },
      );
      showToast({
        title: `Proposta convertida no contrato ${res.contract.code}!`,
        tone: 'success',
      });
      setConvertOpen(false);
      reloadDetail();
      await onChanged();
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível converter a proposta em contrato.',
        tone: 'error',
      });
    } finally {
      setConverting(false);
    }
  };

  const handleDelete = async () => {
    try {
      await apiFetch(`/api/v1/proposals/${proposalId}`, { method: 'DELETE' });
      showToast({ title: 'Proposta removida.', tone: 'success' });
      setDeleteConfirmOpen(false);
      onClose();
      await onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao excluir proposta.',
        tone: 'error',
      });
    }
  };

  const tabItems: TabItem[] = detail
    ? [
        {
          id: 'orcamento',
          label: `Orçamento (${detail.items.length} itens)`,
          content: (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-950">
                <div>
                  <p className="text-[11px] font-semibold text-[#64748B]">Cliente & Evento</p>
                  <p className="text-sm font-bold text-[#0B1E38] dark:text-white">
                    {detail.client.fullName}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {detail.eventType} · {detail.eventDate ? formatDateBR(detail.eventDate) : 'Data a definir'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[#64748B]">Espaço & Público</p>
                  <p className="text-sm font-semibold text-[#0B1E38] dark:text-white">
                    {detail.venueName}
                  </p>
                  <p className="text-xs tabular-nums text-[#64748B]">
                    {detail.guestCount} convidados ({detail.adultsCount} ad. / {detail.childrenCount} cr.)
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[#64748B]">Validade & Consultor</p>
                  <p className="text-sm font-semibold tabular-nums text-[#0B1E38] dark:text-white">
                    Válida até {formatDateBR(detail.validUntilDate)}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {detail.consultant?.name || 'Atendimento direto'}
                  </p>
                </div>
                <div className="text-left lg:text-right">
                  <p className="text-[11px] font-semibold text-[#64748B]">Investimento Total</p>
                  <p className="text-lg font-extrabold tabular-nums text-[#0B1E38] dark:text-white">
                    {formatBRL(detail.finalAmountCents)}
                  </p>
                  <p className="text-xs tabular-nums text-[#059669]">
                    Margem est.: {formatBRL(detail.estimatedMarginCents)}
                  </p>
                </div>
              </div>

              {detail.convertedContract && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <div>
                    <strong>Convertida no Contrato {detail.convertedContract.code}</strong> (v
                    {detail.convertedContract.version}) — consulte em{' '}
                    <strong>Clientes e Contratos → Contratos de Eventos</strong>.
                    {detail.buffetEvent && (
                      <span> · Festa vinculada: {detail.buffetEvent.code}</span>
                    )}
                  </div>
                </div>
              )}

              {detail.status === 'recusada' && detail.rejectionReason && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
                  <strong>Motivo da recusa:</strong> {detail.rejectionReason}
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[#64748B] dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Item</th>
                      <th className="px-3 py-2 font-semibold">Tipo / Base</th>
                      <th className="px-3 py-2 text-right font-semibold">Qtd</th>
                      <th className="px-3 py-2 text-right font-semibold">Unitário</th>
                      <th className="px-3 py-2 text-right font-semibold">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                    {detail.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2">
                          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
                            {item.name}
                          </p>
                          {item.description && (
                            <p className="text-[11px] text-[#64748B]">{item.description}</p>
                          )}
                        </td>
                        <td className="px-3 py-2 text-[#64748B]">
                          {PROPOSAL_ITEM_TYPE_LABELS[item.itemType as ProposalItemType] ??
                            item.itemType}{' '}
                          ·{' '}
                          {PROPOSAL_BILLING_BASIS_LABELS[
                            item.billingBasis as ProposalBillingBasis
                          ] ?? item.billingBasis}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {item.quantity}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatBRL(item.unitPriceCents)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-[#0B1E38] dark:text-white">
                          {formatBRL(item.totalCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-[#CBD5E1] bg-[#F8FAFC] text-xs dark:border-slate-700 dark:bg-slate-950">
                    <tr>
                      <td colSpan={4} className="px-3 py-1.5 text-right text-[#64748B]">
                        Subtotal dos itens
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold tabular-nums">
                        {formatBRL(detail.subtotalCents)}
                      </td>
                    </tr>
                    {detail.totalDiscountCents > 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-1.5 text-right text-[#D97706]">
                          Desconto comercial concedido
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-[#D97706]">
                          - {formatBRL(detail.totalDiscountCents)}
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td colSpan={4} className="px-3 py-2 text-right font-bold text-[#0B1E38] dark:text-white">
                        Total da Proposta
                      </td>
                      <td className="px-3 py-2 text-right text-sm font-extrabold tabular-nums text-[#0099E5]">
                        {formatBRL(detail.finalAmountCents)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="rounded-xl border border-[#E2E8F0] p-3 text-xs dark:border-slate-800">
                  <p className="mb-1 font-bold text-[#0B1E38] dark:text-white">
                    Condições de pagamento
                  </p>
                  <p className="whitespace-pre-wrap text-[#475569] dark:text-slate-300">
                    {detail.paymentTerms || 'Não especificado.'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] p-3 text-xs dark:border-slate-800">
                  <p className="mb-1 font-bold text-[#0B1E38] dark:text-white">
                    Serviços inclusos e observações
                  </p>
                  <p className="whitespace-pre-wrap text-[#475569] dark:text-slate-300">
                    {detail.inclusionsText}
                  </p>
                  {detail.notes && (
                    <p className="mt-2 border-t border-[#E2E8F0] pt-2 text-[#0B1E38] dark:border-slate-800 dark:text-slate-200">
                      <strong>Notas ao cliente:</strong> {detail.notes}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ),
        },
        {
          id: 'versoes',
          label: `Versões (${detail.versions.length})`,
          content:
            detail.versions.length === 0 ? (
              <EmptyState
                illustration="document"
                title="Sem revisões anteriores"
                description="Cada ajuste de valores, convidados ou itens gera uma nova versão rastreável."
              />
            ) : (
              <div className="space-y-2">
                {detail.versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#0B1E38] dark:text-white">
                        Versão v{ver.versionNumber} · {ver.changeSummary}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        Registrada em {formatDateTimeBR(ver.createdAt)} por{' '}
                        {ver.createdByName || 'Equipe Comercial'}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-sm font-bold text-[#0099E5]">
                        {formatBRL(ver.finalAmountCents)}
                      </p>
                      <p className="text-xs text-[#64748B]">{ver.guestCount} convidados</p>
                    </div>
                  </div>
                ))}
              </div>
            ),
        },
        {
          id: 'anexos',
          label: 'Anexos & PDF Arquivados',
          content: (
            <AttachmentManager
              entityType="Proposal"
              entityId={detail.id}
              canCreate={canEdit}
              canDelete={canDelete}
            />
          ),
        },
      ]
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#0B1E38] dark:text-white">
                  {detail ? `${detail.code} (v${detail.version}) · ${detail.title}` : 'Carregando proposta...'}
                </h2>
                {detail && (
                  <StatusBadge
                    label={PROPOSAL_STATUS_LABELS[detail.status]}
                    variant={proposalStatusToVariant(detail.status)}
                  />
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ficha da proposta"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading || !detail ? (
            <div className="space-y-3">
              <Skeleton className="h-24" />
              <Skeleton className="h-64" />
            </div>
          ) : (
            <Tabs items={tabItems} activeId={subTab} onChange={setSubTab} />
          )}
        </div>

        {detail && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-wrap items-center gap-2">
              {canExport && (
                <a
                  href={`${apiBase}/api/v1/proposals/${detail.id}/pdf?download=1`}
                  download={`${detail.code}-v${detail.version}.pdf`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <Download className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                  <span>Baixar PDF</span>
                </a>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={handleArchivePdf}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <Archive className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                  <span>Arquivar PDF</span>
                </button>
              )}
              {canCreate && (
                <button
                  type="button"
                  onClick={handleDuplicate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <Copy className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                  <span>Duplicar</span>
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => setDeleteConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#EF4444] hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Excluir</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canEdit && detail.status !== 'convertida' && (
                <button
                  type="button"
                  onClick={() => onEdit(detail)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Editar / Revisar</span>
                </button>
              )}

              {canEdit && detail.status === 'rascunho' && (
                <button
                  type="button"
                  onClick={() => handleStatusChange('enviada')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#007AB8] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Marcar Enviada</span>
                </button>
              )}

              {canEdit &&
                detail.status !== 'aprovada' &&
                detail.status !== 'convertida' &&
                detail.status !== 'recusada' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange('aprovada')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#059669]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Aprovar Proposta</span>
                  </button>
                )}

              {canEdit &&
                detail.status !== 'recusada' &&
                detail.status !== 'convertida' && (
                  <button
                    type="button"
                    onClick={() => setRejectOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#EF4444] hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900"
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Recusar</span>
                  </button>
                )}

              {canConvertContract &&
                detail.status !== 'convertida' &&
                detail.status !== 'recusada' && (
                  <button
                    type="button"
                    onClick={() => setConvertOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                  >
                    <FileSignature className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Converter em Contrato</span>
                  </button>
                )}
            </div>
          </div>
        )}
      </div>

      {/* Modal de recusa */}
      {rejectOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B1E38]/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-bold text-[#0B1E38] dark:text-white">
              Registrar Recusa da Proposta
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">
              Informe o motivo para histórico comercial (ex.: data indisponível, fechou com concorrente, valor).
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Motivo da recusa..."
              className="mt-3 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectOpen(false)}
                className="rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-semibold"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={async () => {
                  setRejectOpen(false);
                  await handleStatusChange('recusada', rejectReason);
                }}
                className="rounded-lg bg-[#EF4444] px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600"
              >
                Confirmar Recusa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Conversão em Evento + Contrato */}
      {convertOpen && detail && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B1E38]/60 p-4">
          <form
            onSubmit={handleConvert}
            className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileSignature className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#0B1E38] dark:text-white">
                  Converter {detail.code} em Contrato de Evento
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConvertOpen(false)}
                className="rounded p-1 text-[#64748B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <FormField label="Título do contrato gerado" required>
                <input
                  type="text"
                  required
                  value={convertTitle}
                  onChange={(e) => setConvertTitle(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Modelo de minuta jurídica">
                  <select
                    value={convertTemplateId}
                    onChange={(e) => setConvertTemplateId(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {contractTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.code} · {tpl.name}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="Data definitiva da festa" required>
                  <DatePicker value={convertEventDate} onChange={setConvertEventDate} />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FormField label="Horário inicial">
                  <input
                    type="time"
                    value={convertStartTime}
                    onChange={(e) => setConvertStartTime(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
                  />
                </FormField>
                <FormField label="Horário final">
                  <input
                    type="time"
                    value={convertEndTime}
                    onChange={(e) => setConvertEndTime(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
                  />
                </FormField>
                <FormField label="Salão / Espaço">
                  <select
                    value={convertVenueId}
                    onChange={(e) => {
                      const v = venues.find((item) => item.id === e.target.value);
                      setConvertVenueId(e.target.value);
                      if (v) {
                        setConvertVenueName(v.name);
                        setConvertVenueMode(v.isOwnSpace ? 'salao_proprio' : 'salao_parceiro');
                      }
                    }}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="">Outro / Externo</option>
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Modalidade de local">
                  <select
                    value={convertVenueMode}
                    onChange={(e) => setConvertVenueMode(e.target.value as EventVenueMode)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {EVENT_VENUE_MODES.map((m) => (
                      <option key={m} value={m}>
                        {EVENT_VENUE_MODE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Nome do local no contrato">
                  <input
                    type="text"
                    value={convertVenueName}
                    onChange={(e) => setConvertVenueName(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </FormField>
              </div>

              <FormField label="Condições de pagamento">
                <input
                  type="text"
                  value={convertPaymentTerms}
                  onChange={(e) => setConvertPaymentTerms(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              {!detail.buffetEventId && (
                <label className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0B1E38] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={convertCreateEvent}
                    onChange={(e) => setConvertCreateEvent(e.target.checked)}
                    className="h-4 w-4 accent-[#0099E5]"
                  />
                  <span>
                    Reservar esta data na <strong>Agenda de Festas</strong> (cria evento confirmado, centro de custo e checklist automaticamente)
                  </span>
                </label>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setConvertOpen(false)}
                className="rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={converting}
                className="rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
              >
                {converting ? 'Gerando contrato...' : 'Confirmar Conversão'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={deleteConfirmOpen}
        danger
        title="Excluir proposta comercial?"
        description="A proposta será arquivada logicamente e deixará de aparecer nas listagens ativas."
        confirmLabel="Excluir Proposta"
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

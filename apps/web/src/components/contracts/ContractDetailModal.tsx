import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CONTRACT_ADDENDUM_STATUS_LABELS,
  CONTRACT_ADDENDUM_TYPES,
  CONTRACT_ADDENDUM_TYPE_LABELS,
  CONTRACT_SIGNATURE_MODE_LABELS,
  CONTRACT_STATUS_LABELS,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  getSaoPauloDateKey,
  type ContractAddendumType,
  type ContractStatus,
} from '@zinc/shared';
import {
  Archive,
  Ban,
  CheckCircle2,
  Download,
  Edit3,
  FileSignature,
  PenTool,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { resolveApiBaseUrl } from '../../lib/desktop-bridge';
import { AttachmentManager } from '../attachments/AttachmentManager';
import {
  ConfirmDialog,
  DatePicker,
  EmptyState,
  FormField,
  MoneyInput,
  Skeleton,
  StatusBadge,
  Tabs,
  useToast,
  type StatusVariant,
  type TabItem,
} from '../ui';
import { ContractSignModal } from './ContractSignModal';
import type { ContractDetailResponse, ContractRow } from './types';

export function contractStatusToVariant(status: ContractStatus): StatusVariant {
  switch (status) {
    case 'rascunho':
      return 'neutral';
    case 'aguardando_assinatura':
      return 'amber';
    case 'assinado':
      return 'success';
    case 'distratado':
      return 'danger';
  }
}

export interface ContractDetailModalProps {
  contractId: string;
  sourceRow: ContractRow | null;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canExport: boolean;
  onClose: () => void;
  onEdit: (row: ContractRow) => void;
  onChanged: () => Promise<void>;
}

export function ContractDetailModal({
  contractId,
  sourceRow,
  canEdit,
  canDelete,
  canApprove,
  canExport,
  onClose,
  onEdit,
  onChanged,
}: ContractDetailModalProps) {
  const { showToast } = useToast();
  const [detail, setDetail] = useState<ContractDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState('minuta');
  const [signOpen, setSignOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Novo aditivo
  const [addTitle, setAddTitle] = useState('');
  const [addType, setAddType] = useState<ContractAddendumType>('acrescimo_convidados');
  const [addGuestDelta, setAddGuestDelta] = useState(10);
  const [addAmountDelta, setAddAmountDelta] = useState(0);
  const [addNegativeAmount, setAddNegativeAmount] = useState(false);
  const [addDate, setAddDate] = useState(getSaoPauloDateKey());
  const [addDesc, setAddDesc] = useState('');
  const [addApproveNow, setAddApproveNow] = useState(canApprove);

  // Visualizar snapshot de versão
  const [previewVersionId, setPreviewVersionId] = useState<string | null>(null);

  const apiBase = resolveApiBaseUrl('');

  const loadDetail = useCallback(async () => {
    try {
      const res = await apiFetch<ContractDetailResponse>(`/api/v1/contracts/${contractId}`);
      setDetail(res);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao carregar contrato.',
        tone: 'error',
      });
    }
  }, [contractId, showToast]);

  useEffect(() => {
    let active = true;
    apiFetch<ContractDetailResponse>(`/api/v1/contracts/${contractId}`)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title: err instanceof ApiClientError ? err.message : 'Erro ao carregar contrato.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [contractId, showToast]);

  const handleSendForSignature = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/contracts/${contractId}/send`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showToast({ title: 'Contrato marcado como Aguardando Assinatura.', tone: 'success' });
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao enviar contrato.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleArchivePdf = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/contracts/${contractId}/archive-pdf`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showToast({ title: 'Cópia oficial do PDF salva em Anexos do contrato.', tone: 'success' });
      setSubTab('anexos');
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao arquivar PDF.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAddendum = async (e: FormEvent) => {
    e.preventDefault();
    if (!addTitle.trim()) return;
    setBusy(true);
    try {
      const signedDelta = addNegativeAmount ? -Math.abs(addAmountDelta) : Math.abs(addAmountDelta);
      await apiFetch(`/api/v1/contracts/${contractId}/addendums`, {
        method: 'POST',
        body: JSON.stringify({
          addendumType: addType,
          title: addTitle.trim(),
          description: addDesc.trim(),
          guestDelta: addGuestDelta,
          amountDeltaCents: signedDelta,
          effectiveDate: addDate,
          approveImmediately: canApprove && addApproveNow,
        }),
      });
      setAddTitle('');
      setAddDesc('');
      setAddAmountDelta(0);
      setAddGuestDelta(0);
      showToast({ title: 'Aditivo contratual registrado.', tone: 'success' });
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao registrar aditivo.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApproveAddendum = async (addendumId: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/contracts/${contractId}/addendums/${addendumId}/approve`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showToast({ title: 'Aditivo aprovado e consolidado no valor do contrato.', tone: 'success' });
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao aprovar aditivo.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelContract = async () => {
    if (!cancelReason.trim()) {
      showToast({ title: 'Informe o motivo do distrato.', tone: 'error' });
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/api/v1/contracts/${contractId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      showToast({ title: 'Distrato registrado no contrato.', tone: 'success' });
      setCancelOpen(false);
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao distratar contrato.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteContract = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/contracts/${contractId}`, { method: 'DELETE' });
      showToast({ title: 'Contrato removido logicamente.', tone: 'success' });
      await onChanged();
      onClose();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao excluir contrato.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  if (loading || !detail) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
        <div className="w-full max-w-4xl space-y-3 rounded-[12px] border border-[#E2E8F0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  const c = detail.item;

  const tabs: TabItem[] = [
    {
      id: 'minuta',
      label: `Minuta & Assinatura (v${c.version})`,
      content: (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-[#E2E8F0] p-3.5 text-xs dark:border-slate-800">
              <p className="font-medium text-[#64748B] dark:text-slate-400">Contratante & Festa</p>
              <p className="mt-1 text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                {c.client.fullName}
              </p>
              <p className="text-[#64748B] dark:text-slate-400">
                {c.client.document || 'Documento não informado'}
              </p>
              {c.buffetEvent && (
                <p className="mt-1.5 font-semibold text-[#0099E5]">
                  Evento: {c.buffetEvent.code} · {c.buffetEvent.title}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] p-3.5 text-xs dark:border-slate-800">
              <p className="font-medium text-[#64748B] dark:text-slate-400">Data, Horário e Convidados</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                {c.eventDate ? formatDateBR(c.eventDate) : 'Data a definir'} · {c.startTime} às {c.endTime}
              </p>
              <p className="text-[#64748B] dark:text-slate-400">{c.venueName}</p>
              <p className="mt-1 font-semibold tabular-nums text-[#0B1E38] dark:text-slate-200">
                {c.guestCount} convidados ({c.adultsCount} ad. + {c.childrenCount} cr.)
              </p>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] p-3.5 text-xs dark:border-slate-800">
              <p className="font-medium text-[#64748B] dark:text-slate-400">Composição Financeira</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-[#059669]">
                Total Vigente: {formatBRL(c.finalAmountCents)}
              </p>
              <p className="tabular-nums text-[#64748B] dark:text-slate-400">
                Base {formatBRL(c.baseAmountCents)} · Desc. {formatBRL(c.discountCents)} · Aditivos{' '}
                {formatBRL(c.addendumsTotalCents)}
              </p>
              {c.paymentTerms && (
                <p className="mt-1 text-[#0B1E38] dark:text-slate-300">{c.paymentTerms}</p>
              )}
            </div>
          </div>

          {c.status === 'assinado' && c.signedAt && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-900 dark:text-emerald-200">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <span>Contrato Assinado e Autenticado</span>
                  </div>
                  <p className="text-emerald-900 dark:text-emerald-100">
                    Signatário: <strong>{c.signedByName}</strong>
                    {c.signedByDocument ? ` · CPF/CNPJ ${c.signedByDocument}` : ''}
                    {c.signedByEmail ? ` · ${c.signedByEmail}` : ''}
                  </p>
                  <p className="text-emerald-800 dark:text-emerald-300">
                    {CONTRACT_SIGNATURE_MODE_LABELS[c.signatureMode]} · Em {formatDateTimeBR(c.signedAt)}
                  </p>
                  {c.signatureHash && (
                    <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                      SHA-256: {c.signatureHash}
                    </p>
                  )}
                </div>
                {c.signatureDataUrl && (
                  <div className="rounded-lg border border-emerald-200 bg-white p-2">
                    <img
                      src={c.signatureDataUrl}
                      alt={`Assinatura de ${c.signedByName}`}
                      className="h-16 w-44 object-contain"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {c.status === 'distratado' && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
              <strong>Contrato Distratado:</strong> {c.cancelReason}
            </div>
          )}

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-950">
            <p className="mb-2 text-xs font-bold text-[#0B1E38] dark:text-slate-100">
              Texto Integral da Minuta (v{c.version})
            </p>
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#0B1E38] dark:text-slate-200">
              {c.bodyText}
            </pre>
          </div>
        </div>
      ),
    },
    {
      id: 'aditivos',
      label: `Aditivos (${c.addendums.length})`,
      content: (
        <div className="space-y-4">
          {canEdit && c.status !== 'distratado' && (
            <form
              onSubmit={handleCreateAddendum}
              className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F4F7FA] p-3.5 dark:border-slate-800 dark:bg-slate-950"
            >
              <p className="text-xs font-bold text-[#0B1E38] dark:text-slate-100">
                Registrar Aditivo Contratual
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <FormField label="Tipo de aditivo" htmlFor="add-type">
                  <select
                    id="add-type"
                    value={addType}
                    onChange={(e) => setAddType(e.target.value as ContractAddendumType)}
                    className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    {CONTRACT_ADDENDUM_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {CONTRACT_ADDENDUM_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </FormField>

                <div className="lg:col-span-2">
                  <FormField label="Título do aditivo" required htmlFor="add-title">
                    <input
                      id="add-title"
                      type="text"
                      required
                      value={addTitle}
                      onChange={(e) => setAddTitle(e.target.value)}
                      placeholder="Ex.: Inclusão de 15 adultos e ilha de crepes"
                      className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </FormField>
                </div>

                <FormField label="Variação convidados" htmlFor="add-guests">
                  <input
                    id="add-guests"
                    type="number"
                    value={addGuestDelta}
                    onChange={(e) => setAddGuestDelta(Number(e.target.value) || 0)}
                    className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900"
                  />
                </FormField>

                <FormField label="Data de vigência" htmlFor="add-date">
                  <DatePicker id="add-date" value={addDate} onChange={setAddDate} />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
                <FormField label="Valor do aditivo (R$)" htmlFor="add-amount">
                  <MoneyInput
                    id="add-amount"
                    valueCents={addAmountDelta}
                    onChangeCents={setAddAmountDelta}
                  />
                </FormField>

                <FormField label="Detalhamento / Cláusula adicional" htmlFor="add-desc">
                  <input
                    id="add-desc"
                    type="text"
                    value={addDesc}
                    onChange={(e) => setAddDesc(e.target.value)}
                    placeholder="Condições de pagamento do aditivo..."
                    className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </FormField>

                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#0B1E38] dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={addNegativeAmount}
                      onChange={(e) => setAddNegativeAmount(e.target.checked)}
                      className="accent-red-600"
                    />
                    <span>É abatimento/redução</span>
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3.5 text-xs font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Adicionar Aditivo</span>
                  </button>
                </div>
              </div>

              {canApprove && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={addApproveNow}
                    onChange={(e) => setAddApproveNow(e.target.checked)}
                    className="accent-[#10B981]"
                  />
                  <span>Aprovar e somar ao contrato imediatamente (gera nova versão)</span>
                </label>
              )}
            </form>
          )}

          {c.addendums.length === 0 ? (
            <EmptyState
              illustration="document"
              title="Nenhum aditivo registrado"
              description="Registre acréscimos de convidados, serviços extras ou ajustes de valor sem perder a versão original do contrato."
            />
          ) : (
            <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] dark:divide-slate-800 dark:border-slate-800">
              {c.addendums.map((add) => (
                <div
                  key={add.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#0099E5]">{add.code}</span>
                      <span className="font-bold text-[#0B1E38] dark:text-slate-100">{add.title}</span>
                      <StatusBadge
                        label={CONTRACT_ADDENDUM_STATUS_LABELS[add.status]}
                        variant={
                          add.status === 'aprovado'
                            ? 'success'
                            : add.status === 'rascunho'
                              ? 'amber'
                              : 'danger'
                        }
                      />
                    </div>
                    <p className="text-[#64748B] dark:text-slate-400">
                      {CONTRACT_ADDENDUM_TYPE_LABELS[add.addendumType]} · Vigência{' '}
                      {formatDateBR(add.effectiveDate)} ·{' '}
                      {add.guestDelta >= 0 ? `+${add.guestDelta}` : add.guestDelta} convidados ·{' '}
                      <strong className="tabular-nums">
                        {add.amountDeltaCents >= 0 ? '+' : ''}
                        {formatBRL(add.amountDeltaCents)}
                      </strong>
                    </p>
                    {add.description && (
                      <p className="text-[#0B1E38] dark:text-slate-300">{add.description}</p>
                    )}
                  </div>

                  {add.status === 'rascunho' && canApprove && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleApproveAddendum(add.id)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#10B981] px-3 text-xs font-semibold text-white hover:bg-[#059669]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Aprovar Aditivo</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'versoes',
      label: `Versões (${c.versions.length})`,
      content: (
        <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] dark:divide-slate-800 dark:border-slate-800">
          {c.versions.map((ver) => {
            const expanded = previewVersionId === ver.id;
            return (
              <div key={ver.id} className="p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#0B1E38] dark:text-slate-100">
                      <span className="mr-2 font-mono text-[#0099E5]">v{ver.versionNumber}</span>
                      {ver.changeSummary}
                    </p>
                    <p className="mt-0.5 tabular-nums text-[#64748B] dark:text-slate-400">
                      {formatDateTimeBR(ver.createdAt)} · Por {ver.createdByName || 'ZiNC Buffet'} ·{' '}
                      {ver.guestCount} convidados · {formatBRL(ver.amountCents)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewVersionId(expanded ? null : ver.id)}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {expanded ? 'Ocultar texto' : 'Ver texto desta versão'}
                  </button>
                </div>
                {expanded && (
                  <pre className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-sans text-xs text-[#0B1E38] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                    {ver.bodyText}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      ),
    },
    {
      id: 'anexos',
      label: 'Anexos & PDF',
      content: (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F4F7FA] p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
            <span className="text-[#64748B] dark:text-slate-400">
              Gere e baixe o PDF oficial atualizado ou arquive uma cópia definitiva nos anexos do contrato.
            </span>
            <div className="flex flex-wrap gap-2">
              {canExport && (
                <a
                  href={`${apiBase}/api/v1/contracts/${c.id}/pdf?download=1`}
                  download={`${c.code}-v${c.version}.pdf`}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Baixar PDF</span>
                </a>
              )}
              {canEdit && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleArchivePdf}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3 font-semibold text-white hover:bg-[#007AB8]"
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Arquivar PDF nos Anexos</span>
                </button>
              )}
            </div>
          </div>

          <AttachmentManager
            entityType="Contract"
            entityId={c.id}
            canCreate={canEdit}
            canDelete={canDelete || canEdit}
          />
        </div>
      ),
    },
  ];

  const defaultSignerContact = c.client.email || '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
      <div className="flex max-h-[93vh] w-full max-w-5xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <FileSignature className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                  {c.code} · {c.title}
                </h2>
                <StatusBadge
                  label={CONTRACT_STATUS_LABELS[c.status]}
                  variant={contractStatusToVariant(c.status)}
                />
              </div>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {c.client.fullName} · Versão v{c.version} · Emitido em {formatDateBR(c.contractDate)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canEdit && c.status === 'rascunho' && (
              <button
                type="button"
                disabled={busy}
                onClick={handleSendForSignature}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Send className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                <span>Enviar p/ Assinatura</span>
              </button>
            )}

            {canEdit && (c.status === 'rascunho' || c.status === 'aguardando_assinatura') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setSignOpen(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#10B981] px-3 text-xs font-semibold text-white hover:bg-[#059669]"
              >
                <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Assinar Contrato</span>
              </button>
            )}

            {canExport && (
              <a
                href={`${apiBase}/api/v1/contracts/${c.id}/pdf?download=1`}
                download={`${c.code}-v${c.version}.pdf`}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                <span>PDF</span>
              </a>
            )}

            {canEdit && sourceRow && c.status !== 'distratado' && (c.status !== 'assinado' || canApprove) && (
              <button
                type="button"
                onClick={() => onEdit(sourceRow)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Editar</span>
              </button>
            )}

            {(canDelete || canApprove) && c.status !== 'distratado' && (
              <button
                type="button"
                onClick={() => setCancelOpen((prev) => !prev)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:bg-slate-900"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Distratar</span>
              </button>
            )}

            {canDelete && (
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                title="Excluir contrato"
                className="inline-flex min-h-[34px] items-center rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-red-600 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-900"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar detalhes do contrato"
              className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {cancelOpen && (
          <div className="flex flex-wrap items-center gap-2 border-b border-red-200 bg-red-50 px-5 py-2.5 text-xs dark:border-red-900/60 dark:bg-red-950/30">
            <span className="font-bold text-red-800 dark:text-red-200">Motivo do distrato:</span>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Ex.: Desistência formalizada pelo contratante..."
              className="min-h-[34px] min-w-[260px] flex-1 rounded-lg border border-red-300 bg-white px-3 text-xs dark:border-red-800 dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
              className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-3 font-semibold text-[#0B1E38]"
            >
              Voltar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleCancelContract}
              className="min-h-[34px] rounded-lg bg-red-600 px-3.5 font-semibold text-white hover:bg-red-700"
            >
              Confirmar Distrato
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-5">
          <Tabs items={tabs} activeId={subTab} onChange={setSubTab} fillViewport />
        </div>
      </div>

      {signOpen && (
        <ContractSignModal
          contractId={c.id}
          contractCode={c.code}
          contractTitle={c.title}
          defaultSignerName={c.client.fullName}
          defaultSignerDocument={c.client.document}
          defaultSignerEmail={defaultSignerContact}
          onClose={() => setSignOpen(false)}
          onSigned={async () => {
            setSignOpen(false);
            await Promise.all([loadDetail(), onChanged()]);
          }}
        />
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Excluir contrato?"
        description={`O contrato ${c.code} ("${c.title}") será removido logicamente da listagem ativa e registrado na auditoria.`}
        confirmLabel="Confirmar exclusão"
        danger
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDeleteContract}
      />
    </div>
  );
}

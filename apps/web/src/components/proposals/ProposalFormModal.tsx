import { useState, type FormEvent } from 'react';
import {
  DEFAULT_PROPOSAL_INCLUSIONS_TEXT,
  DEFAULT_PROPOSAL_PAYMENT_TERMS,
  EVENT_TYPES,
  EVENT_VENUE_MODES,
  EVENT_VENUE_MODE_LABELS,
  PROPOSAL_BILLING_BASES,
  PROPOSAL_BILLING_BASIS_LABELS,
  PROPOSAL_ITEM_TYPES,
  PROPOSAL_ITEM_TYPE_LABELS,
  PROPOSAL_STANDARD_DISCOUNT_LIMIT_BPS,
  calculateProposalLineAmounts,
  calculateProposalTotals,
  formatBRL,
  getSaoPauloDateKey,
  shiftIsoDate,
  type BuffetEventType,
  type EventVenueMode,
  type ProposalBillingBasis,
  type ProposalItemType,
} from '@zinc/shared';
import { AlertTriangle, FileSpreadsheet, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { DatePicker, FormField, MoneyInput, useToast } from '../ui';
import type {
  ProposalClientOption,
  ProposalConsultantOption,
  ProposalDetailResponse,
  ProposalEventOption,
  ProposalExtraServiceOption,
  ProposalPackageOption,
  ProposalVenueOption,
} from './types';

interface EditableProposalItem {
  key: string;
  itemType: ProposalItemType;
  billingBasis: ProposalBillingBasis;
  referenceId: string | null;
  code: string;
  name: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  unitCostCents: number;
}

export interface ProposalFormModalProps {
  initialProposal: ProposalDetailResponse['item'] | null;
  clients: ProposalClientOption[];
  buffetEvents: ProposalEventOption[];
  packages: ProposalPackageOption[];
  extraServices: ProposalExtraServiceOption[];
  venues: ProposalVenueOption[];
  consultants: ProposalConsultantOption[];
  canApproveDiscount: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function makeDefaultItems(
  pkg: ProposalPackageOption | undefined,
  venue: ProposalVenueOption | undefined,
): EditableProposalItem[] {
  const list: EditableProposalItem[] = [];
  if (pkg) {
    list.push({
      key: `pkg-ad-${Date.now()}`,
      itemType: 'pacote_buffet',
      billingBasis: 'adulto',
      referenceId: pkg.id,
      code: pkg.code,
      name: `${pkg.name} — Adultos`,
      description: pkg.description || `Cardápio ${pkg.serviceFormat}`,
      quantity: 80,
      unitPriceCents: pkg.basePricePerGuestCents,
      unitCostCents: pkg.estimatedCostPerGuestCents,
    });
    if (pkg.childPriceCents > 0) {
      list.push({
        key: `pkg-ch-${Date.now() + 1}`,
        itemType: 'pacote_buffet',
        billingBasis: 'crianca',
        referenceId: pkg.id,
        code: pkg.code,
        name: `${pkg.name} — Crianças`,
        description: 'Tarifa infantil (5 a 10 anos)',
        quantity: 20,
        unitPriceCents: pkg.childPriceCents,
        unitCostCents: Math.round(pkg.estimatedCostPerGuestCents * 0.5),
      });
    }
  } else {
    list.push({
      key: `custom-${Date.now()}`,
      itemType: 'pacote_buffet',
      billingBasis: 'adulto',
      referenceId: null,
      code: '',
      name: 'Serviço Completo de Buffet',
      description: 'Gastronomia, bebidas não alcoólicas, louças e equipe de salão.',
      quantity: 80,
      unitPriceCents: 18500,
      unitCostCents: 9200,
    });
  }

  if (venue && venue.defaultFeeCents > 0) {
    list.push({
      key: `venue-${Date.now() + 2}`,
      itemType: 'espaco_salao',
      billingBasis: 'fixo',
      referenceId: venue.id,
      code: '',
      name: `Locação de Espaço: ${venue.name}`,
      description: `Capacidade até ${venue.capacityGuests} convidados`,
      quantity: 1,
      unitPriceCents: venue.defaultFeeCents,
      unitCostCents: 0,
    });
  }
  return list;
}

export function ProposalFormModal({
  initialProposal,
  clients,
  buffetEvents,
  packages,
  extraServices,
  venues,
  consultants,
  canApproveDiscount,
  onClose,
  onSaved,
}: ProposalFormModalProps) {
  const { showToast } = useToast();
  const isEditing = Boolean(initialProposal);
  const today = getSaoPauloDateKey();
  const defaultVenue = venues.find((v) => v.isOwnSpace) ?? venues[0];
  const defaultPackage = packages[0];

  const [buffetEventId, setBuffetEventId] = useState(initialProposal?.buffetEventId ?? '');
  const [clientId, setClientId] = useState(initialProposal?.clientId ?? clients[0]?.id ?? '');
  const [packageId, setPackageId] = useState(initialProposal?.packageId ?? defaultPackage?.id ?? '');
  const [venueId, setVenueId] = useState(initialProposal?.venueId ?? defaultVenue?.id ?? '');
  const [consultantId, setConsultantId] = useState(initialProposal?.consultantId ?? '');

  const [title, setTitle] = useState(initialProposal?.title ?? '');
  const [status, setStatus] = useState<'rascunho' | 'enviada' | 'em_negociacao' | 'aprovada'>(
    initialProposal?.status === 'enviada' ||
      initialProposal?.status === 'em_negociacao' ||
      initialProposal?.status === 'aprovada'
      ? initialProposal.status
      : 'rascunho',
  );
  const [eventType, setEventType] = useState<BuffetEventType>(
    initialProposal?.eventType ?? 'Aniversário Infantil',
  );
  const [eventDate, setEventDate] = useState(initialProposal?.eventDate ?? '');
  const [startTime, setStartTime] = useState(initialProposal?.startTime ?? '19:00');
  const [endTime, setEndTime] = useState(initialProposal?.endTime ?? '23:30');
  const [durationHours, setDurationHours] = useState(initialProposal?.durationHours ?? 4.5);
  const [venueMode, setVenueMode] = useState<EventVenueMode>(
    initialProposal?.venueMode ?? 'salao_proprio',
  );
  const [venueName, setVenueName] = useState(
    initialProposal?.venueName ?? defaultVenue?.name ?? 'Salão Principal ZiNC Buffet',
  );
  const [adultsCount, setAdultsCount] = useState(initialProposal?.adultsCount ?? 80);
  const [childrenCount, setChildrenCount] = useState(initialProposal?.childrenCount ?? 20);
  const [issueDate, setIssueDate] = useState(initialProposal?.issueDate ?? today);
  const [validUntilDate, setValidUntilDate] = useState(
    initialProposal?.validUntilDate ?? shiftIsoDate(today, 10),
  );

  const [discountPercentInput, setDiscountPercentInput] = useState(
    initialProposal ? Number((initialProposal.discountPercentBps / 100).toFixed(2)) : 0,
  );
  const [discountCents, setDiscountCents] = useState(initialProposal?.discountCents ?? 0);
  const [paymentTerms, setPaymentTerms] = useState(
    initialProposal?.paymentTerms ?? DEFAULT_PROPOSAL_PAYMENT_TERMS,
  );
  const [inclusionsText, setInclusionsText] = useState(
    initialProposal?.inclusionsText ?? DEFAULT_PROPOSAL_INCLUSIONS_TEXT,
  );
  const [notes, setNotes] = useState(initialProposal?.notes ?? '');
  const [internalNotes, setInternalNotes] = useState(initialProposal?.internalNotes ?? '');
  const [changeSummary, setChangeSummary] = useState('');

  const [items, setItems] = useState<EditableProposalItem[]>(() => {
    if (initialProposal?.items?.length) {
      return initialProposal.items.map((item, idx) => ({
        key: item.id || `item-${idx}`,
        itemType: item.itemType,
        billingBasis: item.billingBasis,
        referenceId: item.referenceId,
        code: item.code,
        name: item.name,
        description: item.description,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        unitCostCents: item.unitCostCents,
      }));
    }
    return makeDefaultItems(defaultPackage, defaultVenue);
  });

  const [selectedExtraId, setSelectedExtraId] = useState(extraServices[0]?.id ?? '');
  const [submitting, setSubmitting] = useState(false);

  const computedLines = items.map((item) => ({
    ...item,
    ...calculateProposalLineAmounts(item, adultsCount, childrenCount, durationHours),
  }));

  const discountPercentBps = Math.max(0, Math.min(10000, Math.round(discountPercentInput * 100)));
  const totals = calculateProposalTotals({
    items: computedLines,
    discountPercentBps,
    discountCents,
  });

  const handleSelectEvent = (nextEventId: string) => {
    setBuffetEventId(nextEventId);
    const ev = buffetEvents.find((e) => e.id === nextEventId);
    if (!ev) return;

    setClientId(ev.clientId);
    if (ev.consultantId) setConsultantId(ev.consultantId);
    if (ev.packageId) setPackageId(ev.packageId);
    if (ev.venueId) setVenueId(ev.venueId);
    setEventType((ev.eventType as BuffetEventType) || 'Outro');
    setEventDate(ev.eventDate);
    setStartTime(ev.startTime);
    setEndTime(ev.endTime);
    setVenueMode((ev.venueMode as EventVenueMode) || 'salao_proprio');
    setVenueName(ev.venueName);
    setAdultsCount(ev.adultsCount);
    setChildrenCount(ev.childrenCount);
    if (!title.trim()) {
      setTitle(`Proposta ${ev.title}`);
    }
  };

  const handleApplyPackage = (nextPackageId: string) => {
    setPackageId(nextPackageId);
    const pkg = packages.find((p) => p.id === nextPackageId);
    if (!pkg) return;

    const nonPackageItems = items.filter((i) => i.itemType !== 'pacote_buffet');
    const newPackageLines: EditableProposalItem[] = [
      {
        key: `pkg-ad-${Date.now()}`,
        itemType: 'pacote_buffet',
        billingBasis: 'adulto',
        referenceId: pkg.id,
        code: pkg.code,
        name: `${pkg.name} — Adultos`,
        description: pkg.description || `Cardápio ${pkg.serviceFormat}`,
        quantity: adultsCount,
        unitPriceCents: pkg.basePricePerGuestCents,
        unitCostCents: pkg.estimatedCostPerGuestCents,
      },
    ];
    if (pkg.childPriceCents > 0) {
      newPackageLines.push({
        key: `pkg-ch-${Date.now() + 1}`,
        itemType: 'pacote_buffet',
        billingBasis: 'crianca',
        referenceId: pkg.id,
        code: pkg.code,
        name: `${pkg.name} — Crianças`,
        description: 'Tarifa infantil (5 a 10 anos)',
        quantity: childrenCount,
        unitPriceCents: pkg.childPriceCents,
        unitCostCents: Math.round(pkg.estimatedCostPerGuestCents * 0.5),
      });
    }
    setItems([...newPackageLines, ...nonPackageItems]);
  };

  const handleSelectVenue = (nextVenueId: string) => {
    setVenueId(nextVenueId);
    const venue = venues.find((v) => v.id === nextVenueId);
    if (!venue) return;
    setVenueName(venue.name);
    setVenueMode(venue.isOwnSpace ? 'salao_proprio' : 'salao_parceiro');
  };

  const handleAddExtraService = () => {
    const svc = extraServices.find((s) => s.id === selectedExtraId);
    if (!svc) return;

    const billingBasis: ProposalBillingBasis =
      svc.pricingMode === 'por_pessoa'
        ? 'convidado_total'
        : svc.pricingMode === 'por_hora'
          ? 'hora'
          : 'fixo';

    setItems((prev) => [
      ...prev,
      {
        key: `extra-${Date.now()}-${Math.random()}`,
        itemType: 'servico_extra',
        billingBasis,
        referenceId: svc.id,
        code: svc.code,
        name: svc.name,
        description: svc.description,
        quantity: billingBasis === 'hora' ? durationHours : Math.max(1, svc.minQuantity),
        unitPriceCents: svc.salePriceCents,
        unitCostCents: svc.estimatedCostCents,
      },
    ]);
  };

  const handleAddCustomItem = () => {
    setItems((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}-${Math.random()}`,
        itemType: 'item_personalizado',
        billingBasis: 'fixo',
        referenceId: null,
        code: '',
        name: 'Item ou ajuste personalizado',
        description: '',
        quantity: 1,
        unitPriceCents: 0,
        unitCostCents: 0,
      },
    ]);
  };

  const updateItem = (key: string, patch: Partial<EditableProposalItem>) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((it) => it.key !== key));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      showToast({ title: 'Selecione o cliente contratante.', tone: 'warning' });
      return;
    }
    if (items.length === 0) {
      showToast({ title: 'Adicione ao menos 1 item ao orçamento.', tone: 'warning' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim() || `Proposta ${eventType}`,
        status,
        clientId,
        buffetEventId: buffetEventId || null,
        packageId: packageId || null,
        venueId: venueId || null,
        consultantId: consultantId || null,
        eventType,
        eventDate,
        startTime,
        endTime,
        durationHours,
        venueMode,
        venueName: venueName.trim() || 'Salão Principal ZiNC Buffet',
        adultsCount,
        childrenCount,
        issueDate,
        validUntilDate,
        discountPercentBps,
        discountCents,
        paymentTerms,
        inclusionsText,
        notes,
        internalNotes,
        changeSummary: changeSummary.trim(),
        items: items.map((it) => ({
          itemType: it.itemType,
          billingBasis: it.billingBasis,
          referenceId: it.referenceId,
          code: it.code,
          name: it.name,
          description: it.description,
          quantity: Number(it.quantity) || 1,
          unitPriceCents: Math.max(0, Math.round(it.unitPriceCents)),
          unitCostCents: Math.max(0, Math.round(it.unitCostCents)),
        })),
      };

      if (isEditing && initialProposal) {
        await apiFetch(`/api/v1/proposals/${initialProposal.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Proposta comercial atualizada.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/proposals', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Proposta comercial gerada com sucesso.', tone: 'success' });
      }
      await onSaved();
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível salvar a proposta.',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#0B1E38] dark:text-white">
              {isEditing
                ? `Editar Proposta ${initialProposal?.code} (v${initialProposal?.version})`
                : 'Nova Proposta Comercial / Orçamento'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="Cliente contratante" required>
                <select
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Selecione...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Evento pré-agendado (opcional)">
                <select
                  value={buffetEventId}
                  onChange={(e) => handleSelectEvent(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Orçamento avulso (sem evento)</option>
                  {buffetEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.code} · {ev.title}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Consultor comercial">
                <select
                  value={consultantId}
                  onChange={(e) => setConsultantId(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Atendimento direto</option>
                  {consultants.map((cons) => (
                    <option key={cons.id} value={cons.id}>
                      {cons.name}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Situação inicial">
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(
                      e.target.value as 'rascunho' | 'enviada' | 'em_negociacao' | 'aprovada',
                    )
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="rascunho">Rascunho</option>
                  <option value="enviada">Enviada ao Cliente</option>
                  <option value="em_negociacao">Em Negociação</option>
                  <option value="aprovada">Aprovada pelo Cliente</option>
                </select>
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="lg:col-span-2">
                <FormField label="Título da proposta / festa" required>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex.: Aniversário 15 Anos Sofia"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              <FormField label="Tipo de festa">
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as BuffetEventType)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {EVENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Pacote principal de buffet">
                <select
                  value={packageId}
                  onChange={(e) => handleApplyPackage(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Personalizado / Sem pacote</option>
                  {packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatBRL(p.basePricePerGuestCents)}/ad.)
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <FormField label="Data pretendida">
                <DatePicker value={eventDate} onChange={setEventDate} />
              </FormField>

              <FormField label="Início">
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              <FormField label="Término">
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              <FormField label="Duração (h)">
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  max={24}
                  value={durationHours}
                  onChange={(e) => setDurationHours(Math.max(0.5, Number(e.target.value) || 4))}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              <FormField label="Adultos">
                <input
                  type="number"
                  min={0}
                  value={adultsCount}
                  onChange={(e) => setAdultsCount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              <FormField label="Crianças">
                <input
                  type="number"
                  min={0}
                  value={childrenCount}
                  onChange={(e) => setChildrenCount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <FormField label="Salão cadastrado">
                <select
                  value={venueId}
                  onChange={(e) => handleSelectVenue(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Local externo / Outro</option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.capacityGuests} lug.)
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Modalidade">
                <select
                  value={venueMode}
                  onChange={(e) => setVenueMode(e.target.value as EventVenueMode)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {EVENT_VENUE_MODES.map((m) => (
                    <option key={m} value={m}>
                      {EVENT_VENUE_MODE_LABELS[m]}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Nome do local">
                <input
                  type="text"
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              <FormField label="Emissão" required>
                <DatePicker value={issueDate} onChange={setIssueDate} />
              </FormField>

              <FormField label="Válida até" required>
                <DatePicker value={validUntilDate} onChange={setValidUntilDate} />
              </FormField>
            </div>

            {/* Itens do Orçamento */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0B1E38] dark:text-white">
                    Composição do Orçamento ({adultsCount + childrenCount} convidados)
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Linhas por adulto, criança ou convidado total acompanham automaticamente a mudança de público acima.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {extraServices.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={selectedExtraId}
                        onChange={(e) => setSelectedExtraId(e.target.value)}
                        className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        {extraServices.map((svc) => (
                          <option key={svc.id} value={svc.id}>
                            {svc.name} ({formatBRL(svc.salePriceCents)})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddExtraService}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                        <span>Incluir Serviço Extra</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleAddCustomItem}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0099E5] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Item Manual</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {computedLines.map((line) => (
                  <div
                    key={line.key}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-[#E2E8F0] bg-white p-2.5 lg:grid-cols-12 lg:items-center dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="lg:col-span-4">
                      <input
                        type="text"
                        value={line.name}
                        onChange={(e) => updateItem(line.key, { name: e.target.value })}
                        placeholder="Nome do item"
                        className="w-full rounded border border-[#CBD5E1] px-2 py-1 text-xs font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <div className="mt-1 flex gap-1.5">
                        <select
                          value={line.itemType}
                          onChange={(e) =>
                            updateItem(line.key, { itemType: e.target.value as ProposalItemType })
                          }
                          className="rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                        >
                          {PROPOSAL_ITEM_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {PROPOSAL_ITEM_TYPE_LABELS[t]}
                            </option>
                          ))}
                        </select>
                        <select
                          value={line.billingBasis}
                          onChange={(e) =>
                            updateItem(line.key, {
                              billingBasis: e.target.value as ProposalBillingBasis,
                            })
                          }
                          className="rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                        >
                          {PROPOSAL_BILLING_BASES.map((b) => (
                            <option key={b} value={b}>
                              {PROPOSAL_BILLING_BASIS_LABELS[b]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[10px] text-[#64748B]">Qtd efetiva</label>
                      {line.billingBasis === 'adulto' ||
                      line.billingBasis === 'crianca' ||
                      line.billingBasis === 'convidado_total' ? (
                        <p className="py-1 text-xs font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                          {line.effectiveQuantity} conv. (auto)
                        </p>
                      ) : (
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          value={line.quantity}
                          onChange={(e) =>
                            updateItem(line.key, { quantity: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full rounded border border-[#CBD5E1] px-2 py-1 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
                        />
                      )}
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[10px] text-[#64748B]">Preço unitário</label>
                      <MoneyInput
                        valueCents={line.unitPriceCents}
                        onChangeCents={(v) => updateItem(line.key, { unitPriceCents: v })}
                      />
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[10px] text-[#64748B]">Custo est. unit.</label>
                      <MoneyInput
                        valueCents={line.unitCostCents}
                        onChangeCents={(v) => updateItem(line.key, { unitCostCents: v })}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 lg:col-span-2 lg:justify-end">
                      <div className="text-right">
                        <p className="text-[10px] text-[#64748B]">Subtotal</p>
                        <p className="text-xs font-bold tabular-nums text-[#0B1E38] dark:text-white">
                          {formatBRL(line.totalCents)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(line.key)}
                        aria-label={`Remover ${line.name}`}
                        className="rounded p-1.5 text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Descontos e Resumo de Margem */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800 dark:bg-slate-900">
              <FormField label="Desconto (%)">
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={100}
                  value={discountPercentInput}
                  onChange={(e) =>
                    setDiscountPercentInput(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              <FormField label="Desconto extra (R$)">
                <MoneyInput valueCents={discountCents} onChangeCents={setDiscountCents} />
              </FormField>

              <div className="flex flex-col justify-center">
                <span className="text-xs text-[#64748B]">Custo est. / Margem</span>
                <span className="text-sm font-bold tabular-nums text-[#059669]">
                  {formatBRL(totals.estimatedMarginCents)} (
                  {(totals.estimatedMarginPercentBps / 100).toFixed(1)}%)
                </span>
                <span className="text-[11px] tabular-nums text-[#64748B]">
                  Custo base: {formatBRL(totals.estimatedCostCents)}
                </span>
              </div>

              <div className="flex flex-col justify-center">
                <span className="text-xs text-[#64748B]">Desconto total</span>
                <span className="text-sm font-bold tabular-nums text-[#D97706]">
                  - {formatBRL(totals.totalDiscountCents)} (
                  {(totals.effectiveDiscountBps / 100).toFixed(1)}%)
                </span>
              </div>

              <div className="flex flex-col justify-center text-right">
                <span className="text-xs font-semibold text-[#64748B]">Valor Final da Proposta</span>
                <span className="text-lg font-extrabold tabular-nums text-[#0B1E38] dark:text-white">
                  {formatBRL(totals.finalAmountCents)}
                </span>
                <span className="text-[11px] tabular-nums text-[#64748B]">
                  {adultsCount + childrenCount > 0
                    ? `${formatBRL(Math.round(totals.finalAmountCents / (adultsCount + childrenCount)))} / convidado`
                    : '—'}
                </span>
              </div>
            </div>

            {totals.requiresDiscountApproval && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <span>
                  Desconto acima de {(PROPOSAL_STANDARD_DISCOUNT_LIMIT_BPS / 100).toFixed(0)}%:
                  {canApproveDiscount
                    ? ' seu perfil possui alçada (proposals:approve) para liberar este desconto especial.'
                    : ' somente usuários com permissão proposals:approve podem salvar descontos acima de 5%.'}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <FormField label="Condições de pagamento">
                <textarea
                  rows={2}
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              <FormField label="Observações ao cliente (aparecem no PDF)">
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Degustação, cortesia, horários extras..."
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <FormField label="Itens inclusos e condições gerais">
                <textarea
                  rows={3}
                  value={inclusionsText}
                  onChange={(e) => setInclusionsText(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </FormField>

              <div className="space-y-2">
                <FormField label="Notas internas comerciais">
                  <textarea
                    rows={2}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="Negociação interna / histórico com o cliente"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </FormField>
                {isEditing && (
                  <FormField label="Motivo da revisão (para histórico de versões)">
                    <input
                      type="text"
                      value={changeSummary}
                      onChange={(e) => setChangeSummary(e.target.value)}
                      placeholder="Ex.: Ajuste para 120 convidados e inclusão de bartender"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </FormField>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 dark:border-slate-800 dark:bg-slate-950">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || (totals.requiresDiscountApproval && !canApproveDiscount)}
              className="rounded-lg bg-[#0099E5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
            >
              {submitting
                ? 'Salvando...'
                : isEditing
                  ? 'Salvar Revisão'
                  : 'Emitir Proposta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import {
  formatBRL,
  getSaoPauloDateKey,
  renderContractTemplate,
} from '@zinc/shared';
import { FileSignature, Wand2, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { DatePicker, FormField, MoneyInput, useToast } from '../ui';
import type {
  ContractClientOption,
  ContractConsultantOption,
  ContractEventOption,
  ContractRow,
  ContractTemplateRow,
} from './types';

export interface ContractFormModalProps {
  initialContract: ContractRow | null;
  templates: ContractTemplateRow[];
  clients: ContractClientOption[];
  buffetEvents: ContractEventOption[];
  consultants: ContractConsultantOption[];
  companySummary: {
    name: string;
    cnpj: string;
    address: string;
    defaultContractText: string;
  };
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function formatClientAddress(client: ContractClientOption | undefined): string {
  if (!client) return '';
  const addr = client.addresses.find((a) => a.isPrimary) ?? client.addresses[0];
  if (!addr) return '';
  return [addr.street, addr.number, addr.neighborhood, addr.city, addr.state]
    .filter(Boolean)
    .join(', ');
}

function formatClientContact(client: ContractClientOption | undefined): string {
  if (!client) return '';
  const phone = client.phones.find((p) => p.isPrimary) ?? client.phones[0];
  return [phone?.number, client.email].filter(Boolean).join(' · ');
}

export function ContractFormModal({
  initialContract,
  templates,
  clients,
  buffetEvents,
  consultants,
  companySummary,
  onClose,
  onSaved,
}: ContractFormModalProps) {
  const { showToast } = useToast();
  const isEditing = Boolean(initialContract);
  const today = getSaoPauloDateKey();
  const defaultTemplate =
    templates.find((t) => t.isDefault && t.active) ?? templates.find((t) => t.active) ?? templates[0] ?? null;

  const [buffetEventId, setBuffetEventId] = useState(initialContract?.buffetEventId ?? '');
  const [clientId, setClientId] = useState(initialContract?.clientId ?? clients[0]?.id ?? '');
  const [templateId, setTemplateId] = useState(
    initialContract?.templateId ?? defaultTemplate?.id ?? '',
  );
  const [consultantId, setConsultantId] = useState(initialContract?.consultantId ?? '');
  const [title, setTitle] = useState(initialContract?.title ?? '');
  const [status, setStatus] = useState<'rascunho' | 'aguardando_assinatura'>(
    initialContract?.status === 'aguardando_assinatura' ? 'aguardando_assinatura' : 'rascunho',
  );
  const [contractDate, setContractDate] = useState(initialContract?.contractDate ?? today);
  const [eventDate, setEventDate] = useState(initialContract?.eventDate ?? '');
  const [startTime, setStartTime] = useState(initialContract?.startTime ?? '19:00');
  const [endTime, setEndTime] = useState(initialContract?.endTime ?? '23:30');
  const [venueName, setVenueName] = useState(
    initialContract?.venueName ?? 'Salão Principal ZiNC Buffet',
  );
  const [adultsCount, setAdultsCount] = useState(initialContract?.adultsCount ?? 80);
  const [childrenCount, setChildrenCount] = useState(initialContract?.childrenCount ?? 20);
  const [baseAmountCents, setBaseAmountCents] = useState(initialContract?.baseAmountCents ?? 0);
  const [discountCents, setDiscountCents] = useState(initialContract?.discountCents ?? 0);
  const [paymentTerms, setPaymentTerms] = useState(
    initialContract?.paymentTerms ??
      '30% de sinal na assinatura e saldo em até 10 dias antes do evento via Pix ou cartão.',
  );
  const [bodyText, setBodyText] = useState(() => {
    if (initialContract?.bodyText) return initialContract.bodyText;
    const client = clients[0];
    if (defaultTemplate) {
      return renderContractTemplate(defaultTemplate.bodyText, {
        contractDate: today,
        companyName: companySummary.name,
        companyCnpj: companySummary.cnpj,
        companyAddress: companySummary.address,
        clientName: client?.fullName,
        clientDocument: client?.document,
        clientContact: formatClientContact(client),
        clientAddress: formatClientAddress(client),
        guestCount: 100,
        adultsCount: 80,
        childrenCount: 20,
        finalAmountCents: 0,
        paymentTerms:
          '30% de sinal na assinatura e saldo em até 10 dias antes do evento via Pix ou cartão.',
      });
    }
    return companySummary.defaultContractText || '';
  });
  const [notes, setNotes] = useState(initialContract?.notes ?? '');
  const [internalNotes, setInternalNotes] = useState(initialContract?.internalNotes ?? '');
  const [changeSummary, setChangeSummary] = useState('');
  const [saving, setSaving] = useState(false);

  const netAmountCents = Math.max(0, baseAmountCents - discountCents);

  const applyTemplateToBody = (
    tplId: string,
    overrides?: {
      cId?: string;
      evId?: string;
      evTitle?: string;
      evType?: string;
      evDate?: string;
      sTime?: string;
      eTime?: string;
      vName?: string;
      pkgName?: string;
      adults?: number;
      children?: number;
      amount?: number;
    },
  ) => {
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    const effectiveClient = clients.find((c) => c.id === (overrides?.cId ?? clientId));
    const effectiveEvent = buffetEvents.find((ev) => ev.id === (overrides?.evId ?? buffetEventId));
    const aCount = overrides?.adults ?? adultsCount;
    const cCount = overrides?.children ?? childrenCount;

    const rendered = renderContractTemplate(tpl.bodyText, {
      contractCode: initialContract?.code ?? 'CONT-NOVO',
      contractDate,
      companyName: companySummary.name,
      companyCnpj: companySummary.cnpj,
      companyAddress: companySummary.address,
      clientName: effectiveClient?.fullName,
      clientDocument: effectiveClient?.document,
      clientContact: formatClientContact(effectiveClient),
      clientAddress: formatClientAddress(effectiveClient),
      eventTitle: overrides?.evTitle ?? title ?? effectiveEvent?.title,
      eventType: overrides?.evType ?? effectiveEvent?.eventType,
      eventDate: overrides?.evDate ?? eventDate,
      startTime: overrides?.sTime ?? startTime,
      endTime: overrides?.eTime ?? endTime,
      venueName: overrides?.vName ?? venueName,
      packageName: overrides?.pkgName ?? effectiveEvent?.buffetPackage?.name,
      guestCount: aCount + cCount,
      adultsCount: aCount,
      childrenCount: cCount,
      finalAmountCents: overrides?.amount ?? netAmountCents,
      paymentTerms,
    });
    setBodyText(rendered);
  };

  const handleEventSelected = (nextEventId: string) => {
    setBuffetEventId(nextEventId);
    const ev = buffetEvents.find((item) => item.id === nextEventId);
    if (!ev) return;

    setClientId(ev.clientId);
    if (ev.consultantId) setConsultantId(ev.consultantId);
    setTitle(`Contrato Buffet — ${ev.title}`);
    setEventDate(ev.eventDate);
    setStartTime(ev.startTime);
    setEndTime(ev.endTime);
    setVenueName(ev.venueName);
    setAdultsCount(ev.adultsCount);
    setChildrenCount(ev.childrenCount);
    setBaseAmountCents(ev.contractedAmountCents);

    if (templateId && !isEditing) {
      applyTemplateToBody(templateId, {
        cId: ev.clientId,
        evId: ev.id,
        evTitle: ev.title,
        evType: ev.eventType,
        evDate: ev.eventDate,
        sTime: ev.startTime,
        eTime: ev.endTime,
        vName: ev.venueName,
        pkgName: ev.buffetPackage?.name,
        adults: ev.adultsCount,
        children: ev.childrenCount,
        amount: Math.max(0, ev.contractedAmountCents - discountCents),
      });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      showToast({ title: 'Selecione um cliente contratante.', tone: 'error' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title,
        status: initialContract?.status === 'assinado' ? undefined : status,
        clientId,
        buffetEventId: buffetEventId || null,
        templateId: templateId || null,
        consultantId: consultantId || null,
        contractDate,
        eventDate,
        startTime,
        endTime,
        venueName,
        adultsCount,
        childrenCount,
        baseAmountCents,
        discountCents,
        paymentTerms,
        bodyText,
        notes,
        internalNotes,
        changeSummary,
      };

      if (isEditing && initialContract) {
        await apiFetch(`/api/v1/contracts/${initialContract.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: `Contrato ${initialContract.code} atualizado.`, tone: 'success' });
      } else {
        await apiFetch('/api/v1/contracts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Contrato de evento emitido com histórico v1.', tone: 'success' });
      }
      await onSaved();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar contrato.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
      <div className="flex max-h-[93vh] w-full max-w-5xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <FileSignature className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                {isEditing ? `Editar Contrato ${initialContract?.code}` : 'Novo Contrato de Evento'}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Vincule a uma festa da agenda e gere a minuta personalizada a partir dos modelos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar formulário de contrato"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <FormField label="Festa vinculada na Agenda (opcional)" htmlFor="ctr-event">
                <select
                  id="ctr-event"
                  value={buffetEventId}
                  onChange={(e) => handleEventSelected(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Sem vínculo direto (contrato avulso)</option>
                  {buffetEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.code} · {ev.title} ({ev.eventDate})
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <div className="sm:col-span-2">
              <FormField label="Cliente contratante" required htmlFor="ctr-client">
                <select
                  id="ctr-client"
                  required
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {clients.length === 0 ? (
                    <option value="">Nenhum cliente cadastrado</option>
                  ) : (
                    clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.personType})
                      </option>
                    ))
                  )}
                </select>
              </FormField>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <FormField label="Título do contrato" required htmlFor="ctr-title">
                <input
                  id="ctr-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Contrato Buffet — Aniversário 15 Anos"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
            </div>

            <FormField label="Data de emissão" required htmlFor="ctr-cdate">
              <DatePicker id="ctr-cdate" value={contractDate} onChange={setContractDate} />
            </FormField>

            {initialContract?.status !== 'assinado' ? (
              <FormField label="Situação inicial" htmlFor="ctr-status">
                <select
                  id="ctr-status"
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as 'rascunho' | 'aguardando_assinatura')
                  }
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="rascunho">Rascunho</option>
                  <option value="aguardando_assinatura">Aguardando Assinatura</option>
                </select>
              </FormField>
            ) : (
              <FormField label="Consultor comercial" htmlFor="ctr-cons">
                <select
                  id="ctr-cons"
                  value={consultantId}
                  onChange={(e) => setConsultantId(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Sem consultor</option>
                  {consultants.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <FormField label="Data do evento" htmlFor="ctr-edate">
              <DatePicker id="ctr-edate" value={eventDate} onChange={setEventDate} />
            </FormField>
            <FormField label="Início" htmlFor="ctr-start">
              <input
                id="ctr-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Término" htmlFor="ctr-end">
              <input
                id="ctr-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <div className="lg:col-span-2">
              <FormField label="Salão / Local" htmlFor="ctr-venue">
                <input
                  id="ctr-venue"
                  type="text"
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <FormField label="Adultos" htmlFor="ctr-adults">
              <input
                id="ctr-adults"
                type="number"
                min={0}
                value={adultsCount}
                onChange={(e) => setAdultsCount(Number(e.target.value) || 0)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Crianças" htmlFor="ctr-children">
              <input
                id="ctr-children"
                type="number"
                min={0}
                value={childrenCount}
                onChange={(e) => setChildrenCount(Number(e.target.value) || 0)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Valor base do contrato" htmlFor="ctr-base">
              <MoneyInput
                id="ctr-base"
                valueCents={baseAmountCents}
                onChangeCents={setBaseAmountCents}
              />
            </FormField>
            <FormField label="Desconto comercial" htmlFor="ctr-disc">
              <MoneyInput
                id="ctr-disc"
                valueCents={discountCents}
                onChangeCents={setDiscountCents}
              />
            </FormField>
            <div className="flex flex-col justify-center rounded-xl border border-[#E2E8F0] bg-[#F4F7FA] px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
              <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                Valor líquido inicial
              </span>
              <span className="text-sm font-bold tabular-nums text-[#059669]">
                {formatBRL(netAmountCents)}
              </span>
            </div>
          </div>

          <FormField label="Condições de pagamento" htmlFor="ctr-pay">
            <input
              id="ctr-pay"
              type="text"
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </FormField>

          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[#E2E8F0] bg-[#F4F7FA] p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="min-w-[240px] flex-1">
              <FormField label="Aplicar modelo de contrato" htmlFor="ctr-tpl">
                <select
                  id="ctr-tpl"
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="">Selecionar modelo...</option>
                  {templates
                    .filter((t) => t.active)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} · {t.name}
                      </option>
                    ))}
                </select>
              </FormField>
            </div>
            <button
              type="button"
              disabled={!templateId}
              onClick={() => applyTemplateToBody(templateId)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#0B1E38] hover:border-[#0099E5] hover:text-[#0099E5] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preencher Texto com Dados</span>
            </button>
          </div>

          <FormField label="Minuta / Cláusulas do contrato" required htmlFor="ctr-body">
            <textarea
              id="ctr-body"
              rows={11}
              required
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 font-mono text-xs leading-relaxed text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="Observações gerais" htmlFor="ctr-notes">
              <textarea
                id="ctr-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Notas internas (não vão ao PDF)" htmlFor="ctr-int">
              <textarea
                id="ctr-int"
                rows={2}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField
              label={isEditing ? 'Resumo desta revisão (histórico)' : 'Observação da v1'}
              htmlFor="ctr-chg"
            >
              <textarea
                id="ctr-chg"
                rows={2}
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                placeholder="Ex.: Ajuste na cláusula de horário adicional..."
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !clientId}
              className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
            >
              {saving ? 'Salvando...' : isEditing ? 'Salvar Nova Versão' : 'Emitir Contrato'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

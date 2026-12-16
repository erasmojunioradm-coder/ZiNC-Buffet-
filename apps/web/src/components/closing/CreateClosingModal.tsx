import { useState, type FormEvent } from 'react';
import {
  CLOSING_STRUCTURE_BASES,
  CLOSING_STRUCTURE_BASE_LABELS,
  formatBRL,
  formatDateBR,
  type ClosingStructureBase,
} from '@zinc/shared';
import { Handshake, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { useToast } from '../ui';
import type { ClosingOverviewResponse } from './types';

interface CreateClosingModalProps {
  open: boolean;
  availableEvents: ClosingOverviewResponse['availableEvents'];
  onClose: () => void;
  onCreated: (closingId: string) => void;
}

export function CreateClosingModal({
  open,
  availableEvents,
  onClose,
  onCreated,
}: CreateClosingModalProps) {
  const { showToast } = useToast();
  const pendingEvents = availableEvents.filter((e) => !e.hasClosing);

  const [buffetEventId, setBuffetEventId] = useState(() => pendingEvents[0]?.id ?? '');
  const [partnerName, setPartnerName] = useState('Parceria Comercial');
  const [structureFeePercent, setStructureFeePercent] = useState('30');
  const [structureBase, setStructureBase] = useState<ClosingStructureBase>('receita_bruta');
  const [zincSharePercent, setZincSharePercent] = useState('50');
  const [taxPercent, setTaxPercent] = useState('0');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const parsePercentToBps = (raw: string, fallbackBps: number): number => {
    const clean = Number(raw.replace(',', '.'));
    if (!Number.isFinite(clean) || clean < 0) return fallbackBps;
    return Math.round(clean * 100);
  };

  const zincBps = Math.min(10000, Math.max(0, parsePercentToBps(zincSharePercent, 5000)));
  const partnerPercentLabel = ((10000 - zincBps) / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!buffetEventId) {
      setErrorMsg('Selecione um evento da Agenda para iniciar o fechamento.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ item: { id: string; code: string } }>('/api/v1/closing', {
        method: 'POST',
        body: JSON.stringify({
          buffetEventId,
          partnerName: partnerName.trim() || 'Parceria Comercial',
          structureFeeBps: parsePercentToBps(structureFeePercent, 3000),
          structureBase,
          taxPercentBps: parsePercentToBps(taxPercent, 0),
          zincShareBps: zincBps,
          notes: notes.trim(),
        }),
      });
      showToast({
        title: `Fechamento ${res.item.code} iniciado`,
        description: 'Base única da festa consolidada com Agenda, Contratos, Estoque e Financeiro.',
        tone: 'success',
      });
      onCreated(res.item.id);
      onClose();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : 'Não foi possível iniciar o fechamento.';
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-closing-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0099E5]/10 text-[#0099E5]">
              <Handshake className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="create-closing-title"
                className="text-base font-bold text-[#0B1E38] dark:text-slate-50"
              >
                Iniciar Fechamento de Festa
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Consolida automaticamente contratos, recebimentos, estoque e despesas do centro de custo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] hover:text-[#0B1E38] dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-5">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-xs font-medium text-[#B91C1C] dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
              Evento da Agenda (sem fechamento aberto) *
            </label>
            {pendingEvents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs text-[#64748B] dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                Todos os eventos ativos da Agenda já possuem fechamento iniciado.
              </div>
            ) : (
              <select
                value={buffetEventId}
                onChange={(e) => setBuffetEventId(e.target.value)}
                required
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] outline-hidden focus:border-[#0099E5] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {pendingEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.code} — {ev.title} ({formatDateBR(ev.eventDate)} · {ev.clientName} ·{' '}
                    {formatBRL(ev.contractedAmountCents)})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                Nome da Parceria / Sócia *
              </label>
              <input
                type="text"
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                required
                placeholder="Ex.: Sócia / Parceria Eventos"
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] outline-hidden focus:border-[#0099E5] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                Reserva Estrutura ZiNC (%)
              </label>
              <input
                type="text"
                value={structureFeePercent}
                onChange={(e) => setStructureFeePercent(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm tabular-nums text-[#0B1E38] outline-hidden focus:border-[#0099E5] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                Base dos 30% Estrutura
              </label>
              <select
                value={structureBase}
                onChange={(e) => setStructureBase(e.target.value as ClosingStructureBase)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] outline-hidden focus:border-[#0099E5] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {CLOSING_STRUCTURE_BASES.map((base) => (
                  <option key={base} value={base}>
                    {CLOSING_STRUCTURE_BASE_LABELS[base]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                Cota ZiNC (%) / Parceria {partnerPercentLabel}%
              </label>
              <input
                type="text"
                value={zincSharePercent}
                onChange={(e) => setZincSharePercent(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm tabular-nums text-[#0B1E38] outline-hidden focus:border-[#0099E5] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                Imposto / NF (%)
              </label>
              <input
                type="text"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm tabular-nums text-[#0B1E38] outline-hidden focus:border-[#0099E5] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
              Observações iniciais
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anotações sobre combinados, itens extras ou acordos desta festa..."
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] outline-hidden focus:border-[#0099E5] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || pendingEvents.length === 0}
              className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
            >
              {saving ? 'Consolidando...' : 'Iniciar e consolidar Base Única'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

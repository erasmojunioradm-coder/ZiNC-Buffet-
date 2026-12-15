import { useState, type FormEvent } from 'react';
import { formatBRL } from '@zinc/shared';
import { Building2, Edit3, Plus, Trash2, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import {
  ConfirmDialog,
  DataTable,
  FormField,
  MoneyInput,
  SectionCard,
  StatusBadge,
  useToast,
  type DataTableColumn,
} from '../ui';
import type { EventVenueRow } from './types';

export interface VenuesPanelProps {
  venues: EventVenueRow[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onReload: () => Promise<void>;
}

export function VenuesPanel({
  venues,
  canCreate,
  canEdit,
  canDelete,
  onReload,
}: VenuesPanelProps) {
  const { showToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EventVenueRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventVenueRow | null>(null);

  const [name, setName] = useState('');
  const [isOwnSpace, setIsOwnSpace] = useState(true);
  const [capacityGuests, setCapacityGuests] = useState(150);
  const [turnaroundMinutes, setTurnaroundMinutes] = useState(60);
  const [defaultFeeCents, setDefaultFeeCents] = useState(0);
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const openModal = (venue: EventVenueRow | null) => {
    setEditing(venue);
    setName(venue?.name ?? '');
    setIsOwnSpace(venue?.isOwnSpace ?? true);
    setCapacityGuests(venue?.capacityGuests ?? 150);
    setTurnaroundMinutes(venue?.turnaroundMinutes ?? 60);
    setDefaultFeeCents(venue?.defaultFeeCents ?? 0);
    setAddress(venue?.address ?? '');
    setNotes(venue?.notes ?? '');
    setActive(venue?.active ?? true);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        isOwnSpace,
        capacityGuests,
        turnaroundMinutes,
        defaultFeeCents,
        address,
        notes,
        active,
      };
      if (editing) {
        await apiFetch(`/api/v1/events/venues/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Espaço atualizado.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/events/venues', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Salão / espaço cadastrado.', tone: 'success' });
      }
      setModalOpen(false);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar espaço.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/v1/events/venues/${deleteTarget.id}`, { method: 'DELETE' });
      showToast({ title: 'Espaço removido.', tone: 'success' });
      setDeleteTarget(null);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao excluir espaço.',
        tone: 'error',
      });
    }
  };

  const columns: DataTableColumn<EventVenueRow>[] = [
    {
      key: 'name',
      header: 'Salão / Espaço',
      sortable: true,
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">{r.name}</p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {r.isOwnSpace ? 'Salão próprio ZiNC Buffet' : 'Espaço parceiro'}
            {r.address ? ` · ${r.address}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'capacity',
      header: 'Capacidade',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.capacityGuests,
      render: (r) => <span className="font-semibold tabular-nums">{r.capacityGuests} conv.</span>,
    },
    {
      key: 'turnaround',
      header: 'Intervalo limpeza',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.turnaroundMinutes,
      render: (r) => <span className="tabular-nums">{r.turnaroundMinutes} min</span>,
    },
    {
      key: 'fee',
      header: 'Taxa base',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.defaultFeeCents,
      render: (r) => <span className="tabular-nums">{formatBRL(r.defaultFeeCents)}</span>,
    },
    {
      key: 'status',
      header: 'Situação',
      render: (r) => (
        <StatusBadge
          label={r.active ? 'Ativo' : 'Inativo'}
          variant={r.active ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
          {canEdit && (
            <button
              type="button"
              onClick={() => openModal(r)}
              title="Editar espaço"
              className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setDeleteTarget(r)}
              title="Excluir espaço"
              className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-900"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <SectionCard
      title="Salões e Espaços para Festas"
      description="Capacidade de convidados e intervalo mínimo entre eventos usados na detecção automática de conflitos."
      actions={
        canCreate ? (
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo Espaço</span>
          </button>
        ) : undefined
      }
    >
      <DataTable
        rows={venues}
        columns={columns}
        rowKey={(r) => r.id}
        searchPlaceholder="Buscar salão ou endereço..."
        searchPredicate={(r, q) =>
          `${r.name} ${r.address} ${r.notes}`.toLowerCase().includes(q)
        }
        csvFilename="espacos-eventos-zinc.csv"
        emptyTitle="Nenhum salão cadastrado"
        emptyDescription="Cadastre os salões próprios ou parceiros do ZiNC Buffet para controlar conflitos de agenda."
      />

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-lg rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                  {editing ? 'Editar Espaço' : 'Novo Salão / Espaço'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <FormField label="Nome do espaço" required htmlFor="venue-name">
                <input
                  id="venue-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FormField label="Capacidade (convidados)" required htmlFor="venue-cap">
                  <input
                    id="venue-cap"
                    type="number"
                    min={10}
                    max={5000}
                    required
                    value={capacityGuests}
                    onChange={(e) => setCapacityGuests(Number(e.target.value) || 10)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Intervalo limpeza (min)" htmlFor="venue-turn">
                  <input
                    id="venue-turn"
                    type="number"
                    min={0}
                    max={480}
                    value={turnaroundMinutes}
                    onChange={(e) => setTurnaroundMinutes(Number(e.target.value) || 0)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Taxa base de uso" htmlFor="venue-fee">
                  <MoneyInput
                    id="venue-fee"
                    valueCents={defaultFeeCents}
                    onChangeCents={setDefaultFeeCents}
                  />
                </FormField>
              </div>

              <FormField label="Endereço" htmlFor="venue-addr">
                <input
                  id="venue-addr"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>

              <FormField label="Observações" htmlFor="venue-notes">
                <textarea
                  id="venue-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>

              <div className="flex flex-wrap gap-4 pt-1 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[#0B1E38] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isOwnSpace}
                    onChange={(e) => setIsOwnSpace(e.target.checked)}
                    className="accent-[#0099E5]"
                  />
                  <span>Salão próprio do ZiNC Buffet</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[#0B1E38] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="accent-[#0099E5]"
                  />
                  <span>Espaço ativo para novos eventos</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[36px] rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[36px] rounded-lg bg-[#0099E5] px-4 text-xs font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
                >
                  {saving ? 'Salvando...' : 'Salvar Espaço'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Excluir espaço?"
        description={`O espaço "${deleteTarget?.name ?? ''}" será inativado e removido da lista de seleção para novos eventos.`}
        confirmLabel="Excluir espaço"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </SectionCard>
  );
}

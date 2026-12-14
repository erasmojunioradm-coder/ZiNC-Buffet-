import { useMemo, useState } from 'react';
import {
  ASSET_INVENTORY_FINDINGS,
  ASSET_INVENTORY_FINDING_LABELS,
  STOCK_LOCATIONS,
  STOCK_LOCATION_LABELS,
  type AssetInventoryFinding,
  type StockLocation,
} from '@zinc/shared';
import { CheckCircle2, ClipboardCheck, Plus, Search, ShieldCheck, X, XCircle } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { ConfirmDialog, FormField, SectionCard, StatusBadge, useToast } from '../ui';
import type { InventoryItemCountRow, InventorySessionRow } from './types';

const inputCls =
  'min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

export function PhysicalInventoryPanel({
  sessions,
  canCreate,
  canEdit,
  canApprove,
  onReload,
}: {
  sessions: InventorySessionRow[];
  canCreate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  onReload: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [selectedSessionId, setSelectedSessionId] = useState<string>(sessions[0]?.id ?? '');
  const [scanFilter, setScanFilter] = useState('');

  // Nova sessão
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newScope, setNewScope] = useState<'insumos' | 'patrimonio'>('insumos');
  const [newLocation, setNewLocation] = useState('geral');
  const [newInitialBalance, setNewInitialBalance] = useState(false);
  const [newNotes, setNewNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // Edição por linha
  const [draftCounts, setDraftCounts] = useState<
    Record<string, { qty: string; finding: AssetInventoryFinding | ''; justification: string }>
  >({});
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [confirmDecision, setConfirmDecision] = useState<'aprovar' | 'rejeitar' | null>(null);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) ?? sessions[0] ?? null,
    [selectedSessionId, sessions],
  );

  const filteredCounts = useMemo(() => {
    if (!activeSession) return [];
    const q = scanFilter.trim().toLowerCase();
    if (!q) return activeSession.counts;
    return activeSession.counts.filter((row) =>
      `${row.itemCode} ${row.itemName} ${row.lotNumber}`.toLowerCase().includes(q),
    );
  }, [activeSession, scanFilter]);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiFetch<{ item: InventorySessionRow }>('/api/v1/inventory/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle,
          scope: newScope,
          location: newLocation,
          isInitialBalance: newInitialBalance,
          notes: newNotes,
        }),
      });
      showToast({
        title: `Inventário ${res.item.code} criado com ${res.item.counts.length} itens.`,
        tone: 'success',
      });
      setCreateOpen(false);
      setSelectedSessionId(res.item.id);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao criar sessão de inventário.',
        tone: 'error',
      });
    } finally {
      setCreating(false);
    }
  };

  const getDraft = (row: InventoryItemCountRow) => {
    const existing = draftCounts[row.id];
    if (existing) return existing;
    return {
      qty: String(row.recountedQty ?? row.countedQty ?? row.systemQty),
      finding: (row.assetFinding as AssetInventoryFinding) || '',
      justification: row.justification || '',
    };
  };

  const handleSaveRow = async (row: InventoryItemCountRow, recount: boolean) => {
    if (!activeSession) return;
    const draft = getDraft(row);
    const countedQty = Math.max(0, Number(draft.qty.replace(',', '.')) || 0);
    setSavingRowId(row.id);
    try {
      await apiFetch(`/api/v1/inventory/sessions/${activeSession.id}/count`, {
        method: 'POST',
        body: JSON.stringify({
          countId: row.id,
          countedQty,
          recount,
          assetFinding: activeSession.scope === 'patrimonio' && draft.finding ? draft.finding : null,
          justification: draft.justification,
        }),
      });
      showToast({ title: recount ? 'Recontagem registrada.' : 'Contagem salva.', tone: 'success' });
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao gravar contagem.',
        tone: 'error',
      });
    } finally {
      setSavingRowId(null);
    }
  };

  const handleApproveDecision = async (decision: 'aprovar' | 'rejeitar') => {
    if (!activeSession) return;
    try {
      await apiFetch(`/api/v1/inventory/sessions/${activeSession.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          notes: decision === 'aprovar' ? 'Aprovado pela gestão ZiNC Buffet' : 'Contagem cancelada',
        }),
      });
      showToast({
        title:
          decision === 'aprovar'
            ? 'Inventário aprovado e ajustes auditáveis aplicados ao estoque!'
            : 'Sessão de inventário rejeitada sem alterar saldos.',
        tone: decision === 'aprovar' ? 'success' : 'info',
      });
      setConfirmDecision(null);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao finalizar inventário.',
        tone: 'error',
      });
    }
  };

  return (
    <div className="space-y-3">
      <SectionCard
        title="Sessões de Inventário Físico"
        description="Contagem separada para insumos (com lote e validade) e patrimônio (utensílios e equipamentos), com saldo inicial de implantação e aprovação auditável."
        actions={
          canCreate ? (
            <button
              type="button"
              onClick={() => {
                setNewTitle(`Contagem Física ${new Date().toLocaleDateString('pt-BR')}`);
                setNewScope('insumos');
                setNewLocation('geral');
                setNewInitialBalance(false);
                setNewNotes('');
                setCreateOpen(true);
              }}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova Sessão de Inventário
            </button>
          ) : undefined
        }
      >
        <div className="flex flex-wrap gap-2">
          {sessions.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              Nenhuma sessão de inventário aberta ainda. Clique em "Nova Sessão de Inventário" para iniciar.
            </p>
          ) : (
            sessions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSessionId(s.id)}
                className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                  activeSession?.id === s.id
                    ? 'border-[#0099E5] bg-[#0099E5]/10 text-[#0B1E38] dark:text-slate-100'
                    : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F4F7FA] dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  <span>{s.code}</span>
                  <StatusBadge
                    variant={
                      s.status === 'aprovada'
                        ? 'success'
                        : s.status === 'cancelada'
                          ? 'danger'
                          : 'warning'
                    }
                    label={
                      s.status === 'aprovada'
                        ? 'Aprovada'
                        : s.status === 'cancelada'
                          ? 'Cancelada'
                          : 'Em andamento'
                    }
                  />
                </div>
                <p className="mt-0.5 font-medium text-[#0B1E38] dark:text-slate-200">{s.title}</p>
                <p className="text-[11px]">
                  {s.scope === 'insumos' ? 'Insumos' : 'Patrimônio'} · {s.counts.length} itens
                  {s.isInitialBalance ? ' · Implantação' : ''}
                </p>
              </button>
            ))
          )}
        </div>
      </SectionCard>

      {activeSession && (
        <SectionCard
          title={`${activeSession.code} — ${activeSession.title}`}
          description={`Escopo: ${activeSession.scope === 'insumos' ? 'Insumos, bebidas e descartáveis' : 'Utensílios e patrimônio'} · Local: ${activeSession.location === 'geral' ? 'Todos os locais' : STOCK_LOCATION_LABELS[activeSession.location as StockLocation] ?? activeSession.location}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
                <input
                  type="text"
                  value={scanFilter}
                  onChange={(e) => setScanFilter(e.target.value)}
                  placeholder="Ler QR / código ou buscar..."
                  className="h-9 rounded-lg border border-[#CBD5E1] bg-white pl-8 pr-3 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {activeSession.status === 'em_andamento' && canApprove && (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmDecision('rejeitar')}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#EF4444]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444]/8"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Rejeitar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDecision('aprovar')}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#059669]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Aprovar e Aplicar Ajustes
                  </button>
                </>
              )}
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B] dark:border-slate-800">
                  <th className="py-2 pr-3 font-semibold">Item / Código / Lote</th>
                  <th className="px-2 py-2 text-right font-semibold">Sistema</th>
                  <th className="px-2 py-2 font-semibold">Contagem Física</th>
                  <th className="px-2 py-2 text-right font-semibold">Diferença</th>
                  {activeSession.scope === 'patrimonio' && (
                    <th className="px-2 py-2 font-semibold">Situação Física</th>
                  )}
                  <th className="px-2 py-2 font-semibold">Justificativa</th>
                  <th className="py-2 pl-2 text-right font-semibold">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                {filteredCounts.map((row) => {
                  const draft = getDraft(row);
                  const numericDraft = Math.max(0, Number(draft.qty.replace(',', '.')) || 0);
                  const previewDiff = Math.round((numericDraft - row.systemQty) * 1000) / 1000;
                  const locked = activeSession.status !== 'em_andamento' || !canEdit;

                  return (
                    <tr key={row.id} className="align-top">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
                          {row.itemCode ? `${row.itemCode} · ` : ''}
                          {row.itemName}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {row.lotNumber ? `Lote/QR: ${row.lotNumber}` : 'Sem lote'}{' '}
                          {row.expiryDate ? `· Validade: ${row.expiryDate}` : ''}
                        </p>
                      </td>
                      <td className="px-2 py-2.5 text-right font-medium tabular-nums text-[#0B1E38] dark:text-slate-200">
                        {row.systemQty} {row.unitLabel}
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          disabled={locked}
                          value={draft.qty}
                          onChange={(e) =>
                            setDraftCounts((prev) => ({
                              ...prev,
                              [row.id]: { ...draft, qty: e.target.value },
                            }))
                          }
                          className="h-8 w-24 rounded-md border border-[#CBD5E1] px-2 text-right tabular-nums text-[#0B1E38] disabled:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                        {row.countedQty !== null && (
                          <p className="mt-0.5 text-[10px] text-[#10B981]">
                            <CheckCircle2 className="mr-0.5 inline h-3 w-3" />
                            Gravado ({row.recountedQty ?? row.countedQty})
                          </p>
                        )}
                      </td>
                      <td
                        className={`px-2 py-2.5 text-right font-bold tabular-nums ${
                          previewDiff === 0
                            ? 'text-[#64748B]'
                            : previewDiff > 0
                              ? 'text-[#10B981]'
                              : 'text-[#EF4444]'
                        }`}
                      >
                        {previewDiff > 0 ? `+${previewDiff}` : previewDiff}
                      </td>
                      {activeSession.scope === 'patrimonio' && (
                        <td className="px-2 py-2">
                          <select
                            disabled={locked}
                            value={draft.finding}
                            onChange={(e) =>
                              setDraftCounts((prev) => ({
                                ...prev,
                                [row.id]: {
                                  ...draft,
                                  finding: e.target.value as AssetInventoryFinding,
                                },
                              }))
                            }
                            className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2 text-xs text-[#0B1E38]"
                          >
                            <option value="">Selecionar...</option>
                            {ASSET_INVENTORY_FINDINGS.map((f) => (
                              <option key={f} value={f}>
                                {ASSET_INVENTORY_FINDING_LABELS[f]}
                              </option>
                            ))}
                          </select>
                        </td>
                      )}
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          disabled={locked}
                          placeholder="Motivo da divergência..."
                          value={draft.justification}
                          onChange={(e) =>
                            setDraftCounts((prev) => ({
                              ...prev,
                              [row.id]: { ...draft, justification: e.target.value },
                            }))
                          }
                          className="h-8 w-full min-w-[160px] rounded-md border border-[#CBD5E1] px-2 text-xs text-[#0B1E38] disabled:bg-[#F4F7FA]"
                        />
                      </td>
                      <td className="py-2 pl-2 text-right">
                        {!locked && (
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              disabled={savingRowId === row.id}
                              onClick={() => handleSaveRow(row, row.countedQty !== null)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#0099E5] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
                            >
                              <ClipboardCheck className="h-3 w-3" />
                              {row.countedQty !== null ? 'Recontar' : 'Registrar'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {/* Modal Nova Sessão */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateSession}
            className="w-full max-w-lg rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                Iniciar Sessão de Inventário Físico
              </h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <FormField label="Título da Sessão" required>
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className={inputCls}
                />
              </FormField>
              <FormField label="Escopo do Inventário" required>
                <select
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value as 'insumos' | 'patrimonio')}
                  className={inputCls}
                >
                  <option value="insumos">Alimentos, bebidas, matérias-primas e descartáveis</option>
                  <option value="patrimonio">Utensílios, equipamentos e patrimônio operacional</option>
                </select>
              </FormField>
              <FormField label="Local de Conferência">
                <select
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  className={inputCls}
                >
                  <option value="geral">Todos os locais do ZiNC Buffet</option>
                  {STOCK_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {STOCK_LOCATION_LABELS[loc]}
                    </option>
                  ))}
                </select>
              </FormField>
              <label className="flex items-center gap-2 text-xs font-medium text-[#0B1E38]">
                <input
                  type="checkbox"
                  checked={newInitialBalance}
                  onChange={(e) => setNewInitialBalance(e.target.checked)}
                  className="h-4 w-4 accent-[#0099E5]"
                />
                Saldo inicial de implantação (sem gerar compras fictícias)
              </label>
              <FormField label="Observações">
                <input
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className={inputCls}
                />
              </FormField>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating || newTitle.trim().length < 2}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8]"
              >
                {creating ? 'Criando...' : 'Abrir Sessão'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmDecision !== null}
        danger={confirmDecision === 'rejeitar'}
        title={
          confirmDecision === 'aprovar'
            ? 'Aprovar inventário e aplicar ajustes?'
            : 'Rejeitar sessão de inventário?'
        }
        description={
          confirmDecision === 'aprovar'
            ? 'As divergências contadas gerarão movimentações auditáveis de ajuste ou saldo inicial sem apagar o histórico.'
            : 'A sessão será marcada como cancelada e nenhuma quantidade em estoque será alterada.'
        }
        confirmLabel={confirmDecision === 'aprovar' ? 'Aprovar e Ajustar' : 'Rejeitar Sessão'}
        onConfirm={() => confirmDecision && handleApproveDecision(confirmDecision)}
        onCancel={() => setConfirmDecision(null)}
      />
    </div>
  );
}

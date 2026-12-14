import { Suspense, useState } from 'react';
import {
  REQUISITION_STATUS_LABELS,
  STOCK_LOCATIONS,
  STOCK_LOCATION_LABELS,
  formatBRL,
  getSaoPauloDateKey,
  type RequisitionStatus,
  type StockLocation,
} from '@zinc/shared';
import {
  Calculator,
  CheckCircle,
  Lock,
  PackageMinus,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { LazyBarChart } from '../../charts/LazyCharts';
import { apiFetch, ApiClientError } from '../../lib/api';
import { FormField, SectionCard, Skeleton, StatCard, StatusBadge, useToast } from '../ui';
import type {
  EventRequisitionRow,
  InventoryReportsResponse,
  SimplePackageOption,
  SimpleRecipeOption,
  StockPositionRow,
} from './types';

const inputCls =
  'min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

function badgeForReqStatus(status: string): 'info' | 'warning' | 'success' | 'danger' | 'neutral' {
  if (status === 'reservada') return 'info';
  if (status === 'retirada_producao') return 'warning';
  if (status === 'retorno_concluido') return 'success';
  if (status === 'cancelada') return 'danger';
  return 'neutral';
}

export function EventRequisitionsAndReportsPanel({
  mode,
  requisitions,
  positions,
  recipes,
  packages,
  reports,
  canCreate,
  canEdit,
  onReload,
}: {
  mode: 'requisitions' | 'reports';
  requisitions: EventRequisitionRow[];
  positions: StockPositionRow[];
  recipes: SimpleRecipeOption[];
  packages: SimplePackageOption[];
  reports: InventoryReportsResponse | null;
  canCreate: boolean;
  canEdit: boolean;
  onReload: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const today = getSaoPauloDateKey();

  // Nova requisição
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState(today);
  const [adultsCount, setAdultsCount] = useState('100');
  const [childrenCount, setChildrenCount] = useState('0');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [selectedRecipeId, setSelectedRecipeId] = useState('');
  const [responsibleName, setResponsibleName] = useState('');
  const [reserveImmediately, setReserveImmediately] = useState(true);
  const [reqItems, setReqItems] = useState<
    Array<{ supplyItemId: string; requestedQtyConsumption: string; notes: string }>
  >([]);
  const [savingReq, setSavingReq] = useState(false);

  // Retorno e sobras
  const [returnReq, setReturnReq] = useState<EventRequisitionRow | null>(null);
  const [returnRows, setReturnRows] = useState<
    Record<string, { used: string; usable: string; discarded: string; lost: string; location: StockLocation }>
  >({});
  const [foodSafetyAuthorized, setFoodSafetyAuthorized] = useState(false);
  const [savingReturn, setSavingReturn] = useState(false);

  const handleCalculateFromMenu = async () => {
    if (!selectedPackageId && !selectedRecipeId) {
      showToast({ title: 'Selecione um pacote ou ficha técnica para calcular.', tone: 'warning' });
      return;
    }
    try {
      const qs = new URLSearchParams({
        adultsCount: String(Math.max(0, Number(adultsCount) || 0)),
        childrenCount: String(Math.max(0, Number(childrenCount) || 0)),
      });
      if (selectedPackageId) qs.set('packageId', selectedPackageId);
      if (selectedRecipeId) qs.set('recipeId', selectedRecipeId);

      const res = await apiFetch<{
        items: Array<{ supplyItemId: string; requestedQtyConsumption: number; notes: string }>;
      }>(`/api/v1/inventory/requisitions/calculate-from-menu?${qs.toString()}`);

      if (res.items.length === 0) {
        showToast({
          title: 'A ficha/pacote selecionado ainda não possui ingredientes vinculados.',
          tone: 'warning',
        });
        return;
      }
      setReqItems(
        res.items.map((it) => ({
          supplyItemId: it.supplyItemId,
          requestedQtyConsumption: String(it.requestedQtyConsumption),
          notes: it.notes,
        })),
      );
      showToast({
        title: `${res.items.length} insumo(s) calculado(s) pela ficha técnica.`,
        tone: 'success',
      });
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao calcular necessidades.',
        tone: 'error',
      });
    }
  };

  const handleCreateRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reqItems.length === 0) return;
    setSavingReq(true);
    try {
      const adults = Math.max(0, Number(adultsCount) || 0);
      const children = Math.max(0, Number(childrenCount) || 0);
      await apiFetch('/api/v1/inventory/requisitions', {
        method: 'POST',
        body: JSON.stringify({
          eventTitle,
          eventDate,
          guestCount: Math.max(1, adults + children),
          adultsCount: adults,
          childrenCount: children,
          packageId: selectedPackageId || null,
          recipeId: selectedRecipeId || null,
          responsibleName,
          reserveImmediately,
          items: reqItems.map((it) => ({
            supplyItemId: it.supplyItemId,
            requestedQtyConsumption: Math.max(
              0.001,
              Number(it.requestedQtyConsumption.replace(',', '.')) || 0,
            ),
            notes: it.notes,
          })),
        }),
      });
      showToast({
        title: reserveImmediately
          ? 'Requisição criada e estoque reservado com sucesso!'
          : 'Requisição criada em rascunho.',
        tone: 'success',
      });
      setReqModalOpen(false);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao criar requisição.',
        tone: 'error',
      });
    } finally {
      setSavingReq(false);
    }
  };

  const runReqAction = async (
    id: string,
    action: 'reserve' | 'withdraw' | 'cancel',
    successMsg: string,
  ) => {
    try {
      await apiFetch(`/api/v1/inventory/requisitions/${id}/${action}`, {
        method: 'POST',
        body: '{}',
      });
      showToast({ title: successMsg, tone: 'success' });
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Operação não permitida.',
        tone: 'error',
      });
    }
  };

  const openReturnModal = (req: EventRequisitionRow) => {
    const initial: typeof returnRows = {};
    for (const item of req.items) {
      initial[item.id] = {
        used: String(item.withdrawnQtyConsumption),
        usable: '0',
        discarded: '0',
        lost: '0',
        location: 'despensa_seca',
      };
    }
    setReturnRows(initial);
    setFoodSafetyAuthorized(false);
    setReturnReq(req);
  };

  const handleSaveReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnReq) return;
    setSavingReturn(true);
    try {
      await apiFetch(`/api/v1/inventory/requisitions/${returnReq.id}/return`, {
        method: 'POST',
        body: JSON.stringify({
          foodSafetyAuthorized,
          items: returnReq.items.map((it) => {
            const row = returnRows[it.id]!;
            return {
              itemId: it.id,
              usedQtyConsumption: Math.max(0, Number(row.used.replace(',', '.')) || 0),
              usableLeftoverQty: Math.max(0, Number(row.usable.replace(',', '.')) || 0),
              discardedLeftoverQty: Math.max(0, Number(row.discarded.replace(',', '.')) || 0),
              lostQty: Math.max(0, Number(row.lost.replace(',', '.')) || 0),
              returnStorageLocation: row.location,
            };
          }),
        }),
      });
      showToast({ title: 'Consumo real e sobras do evento registrados.', tone: 'success' });
      setReturnReq(null);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao lançar retorno de sobras.',
        tone: 'error',
      });
    } finally {
      setSavingReturn(false);
    }
  };

  if (mode === 'reports') {
    if (!reports) return <Skeleton className="h-64" />;

    const topAbcChartData = reports.abcCurve.slice(0, 10).map((row) => ({
      label: `${row.abcClass} · ${row.name.slice(0, 18)}`,
      value: Math.round(row.valueCents / 100),
      color: row.abcClass === 'A' ? '#0099E5' : row.abcClass === 'B' ? '#F59E0B' : '#94A3B8',
    }));

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard
            label="Itens Classe A (Curva ABC)"
            value={String(reports.abcCurve.filter((i) => i.abcClass === 'A').length)}
            helper={
              reports.abcBasis === 'consumo_saidas'
                ? 'Base: consumo real em eventos'
                : 'Base: valor imobilizado em estoque'
            }
            tone="primary"
          />
          <StatCard
            label="Perdas / Vencimentos no Período"
            value={formatBRL(reports.totalLossesValueCents)}
            helper="Inclui avarias, descartes e validade"
            tone={reports.totalLossesValueCents > 0 ? 'danger' : 'success'}
          />
          <StatCard
            label="Lotes a Vencer / Vencidos"
            value={String(reports.expiringOrExpiredLots.length)}
            helper="Acompanhamento FEFO ativo"
            tone={reports.expiringOrExpiredLots.length > 0 ? 'amber' : 'success'}
          />
        </div>

        {topAbcChartData.length > 0 && (
          <Suspense fallback={<Skeleton className="h-64" />}>
            <LazyBarChart
              title="Curva ABC de Insumos (Top 10 por impacto financeiro)"
              subtitle="Classe A concentra ~80% do impacto financeiro; Classe B ~15%; Classe C ~5%."
              data={topAbcChartData}
              formatValue={(v) => formatBRL(v * 100)}
              filename="curva-abc-insumos-zinc"
            />
          </Suspense>
        )}

        <SectionCard title="Giro de Estoque e Perdas por Insumo">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-2 pr-3 font-semibold">Insumo</th>
                  <th className="px-2 py-2 text-right font-semibold">Entradas</th>
                  <th className="px-2 py-2 text-right font-semibold">Saídas Produção</th>
                  <th className="px-2 py-2 text-right font-semibold">Perdas / Descartes</th>
                  <th className="py-2 pl-2 text-right font-semibold">Custo Perdas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {reports.turnover.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-[#64748B]">
                      Ainda não há movimentações suficientes para compor o giro do período.
                    </td>
                  </tr>
                ) : (
                  reports.turnover.map((t) => (
                    <tr key={t.supplyItemId}>
                      <td className="py-2 pr-3 font-semibold text-[#0B1E38]">
                        {t.code ? `${t.code} · ` : ''}
                        {t.name}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-[#10B981]">
                        +{t.entriesQty} {t.unit}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-[#0B1E38]">
                        {t.exitsQty} {t.unit}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-[#EF4444]">
                        {t.lossesQty} {t.unit}
                      </td>
                      <td className="py-2 pl-2 text-right font-bold tabular-nums text-[#EF4444]">
                        {formatBRL(t.lossesValueCents)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <SectionCard
        title="Separação, Reserva e Consumo por Evento"
        description="Calcule necessidades pelas fichas técnicas, bloqueie reservas entre festas simultâneas, execute baixa FEFO na retirada e registre sobras aproveitáveis."
        actions={
          canCreate ? (
            <button
              type="button"
              onClick={() => {
                setEventTitle('');
                setEventDate(today);
                setAdultsCount('100');
                setChildrenCount('0');
                setSelectedPackageId('');
                setSelectedRecipeId('');
                setResponsibleName('');
                setReserveImmediately(true);
                setReqItems(
                  positions[0]
                    ? [
                        {
                          supplyItemId: positions[0].supplyItemId,
                          requestedQtyConsumption: '100',
                          notes: '',
                        },
                      ]
                    : [],
                );
                setReqModalOpen(true);
              }}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova Requisição de Evento
            </button>
          ) : undefined
        }
      >
        {requisitions.length === 0 ? (
          <p className="text-sm text-[#64748B]">
            Nenhuma requisição de evento lançada ainda. Crie uma requisição para reservar estoque para uma festa sem risco de conflito simultâneo.
          </p>
        ) : (
          <div className="space-y-2.5">
            {requisitions.map((req) => (
              <div
                key={req.id}
                className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#0B1E38] dark:text-slate-100">
                        {req.code} · {req.eventTitle}
                      </span>
                      <StatusBadge
                        variant={badgeForReqStatus(req.status)}
                        label={REQUISITION_STATUS_LABELS[req.status as RequisitionStatus] ?? req.status}
                      />
                    </div>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      Data: {req.eventDate} · {req.adultsCount} adultos / {req.childrenCount} crianças ·
                      Resp.: {req.responsibleName || 'Cozinha'}
                    </p>
                  </div>

                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {req.status === 'aberta' && (
                        <button
                          type="button"
                          onClick={() =>
                            runReqAction(req.id, 'reserve', `Estoque reservado para ${req.eventTitle}.`)
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0099E5] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Reservar Estoque
                        </button>
                      )}
                      {(req.status === 'aberta' || req.status === 'reservada') && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              runReqAction(
                                req.id,
                                'withdraw',
                                `Baixa FEFO executada para produção de ${req.eventTitle}.`,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#059669]"
                          >
                            <PackageMinus className="h-3.5 w-3.5" />
                            Retirar p/ Produção (FEFO)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runReqAction(req.id, 'cancel', `Requisição ${req.code} cancelada.`)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#64748B] hover:text-[#EF4444]"
                          >
                            Cancelar
                          </button>
                        </>
                      )}
                      {req.status === 'retirada_producao' && (
                        <button
                          type="button"
                          onClick={() => openReturnModal(req)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F59E0B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#D97706]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Lançar Consumo e Sobras
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {req.items.map((it) => (
                    <div
                      key={it.id}
                      className="rounded-lg bg-[#F4F7FA] px-2.5 py-1.5 text-xs dark:bg-slate-800/70"
                    >
                      <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
                        {it.supplyItem.name}
                      </p>
                      <p className="tabular-nums text-[#64748B]">
                        Solicitado: {it.requestedQtyConsumption} {it.unit}
                        {it.reservedQtyConsumption > 0 ? ` · Reservado: ${it.reservedQtyConsumption}` : ''}
                        {it.withdrawnQtyConsumption > 0 ? ` · Retirado: ${it.withdrawnQtyConsumption}` : ''}
                        {it.usableLeftoverQty > 0 ? ` · Sobra útil: +${it.usableLeftoverQty}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Modal Nova Requisição */}
      {reqModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateRequisition}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                Nova Requisição de Estoque para Evento
              </h3>
              <button type="button" onClick={() => setReqModalOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <FormField label="Nome do Evento / Festa" required>
                  <input
                    placeholder="Ex.: Casamento Marina & Lucas"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    className={inputCls}
                  />
                </FormField>
              </div>
              <FormField label="Data do Evento" required>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className={inputCls}
                />
              </FormField>
              <FormField label="Adultos">
                <input
                  type="number"
                  min="0"
                  value={adultsCount}
                  onChange={(e) => setAdultsCount(e.target.value)}
                  className={inputCls}
                />
              </FormField>
              <FormField label="Crianças">
                <input
                  type="number"
                  min="0"
                  value={childrenCount}
                  onChange={(e) => setChildrenCount(e.target.value)}
                  className={inputCls}
                />
              </FormField>
              <FormField label="Responsável">
                <input
                  placeholder="Chef / Estoquista"
                  value={responsibleName}
                  onChange={(e) => setResponsibleName(e.target.value)}
                  className={inputCls}
                />
              </FormField>
            </div>

            <div className="mt-3 rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-3">
              <p className="mb-2 text-xs font-bold text-[#0B1E38]">
                Cálculo Automático por Ficha Técnica ou Pacote de Buffet
              </p>
              <div className="flex flex-wrap items-end gap-2">
                <select
                  value={selectedPackageId}
                  onChange={(e) => {
                    setSelectedPackageId(e.target.value);
                    if (e.target.value) setSelectedRecipeId('');
                  }}
                  className="h-9 min-w-[180px] flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs"
                >
                  <option value="">Pacote de buffet...</option>
                  {packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedRecipeId}
                  onChange={(e) => {
                    setSelectedRecipeId(e.target.value);
                    if (e.target.value) setSelectedPackageId('');
                  }}
                  className="h-9 min-w-[180px] flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs"
                >
                  <option value="">Ou ficha técnica avulsa...</option>
                  {recipes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} · {r.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleCalculateFromMenu}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#0099E5] bg-white px-3 text-xs font-semibold text-[#0099E5] hover:bg-[#0099E5]/10"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  Calcular Insumos
                </button>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0B1E38]">Itens Requisitados</span>
                <button
                  type="button"
                  onClick={() => {
                    const firstPos = positions[0];
                    if (!firstPos) return;
                    setReqItems((prev) => [
                      ...prev,
                      {
                        supplyItemId: firstPos.supplyItemId,
                        requestedQtyConsumption: '1',
                        notes: '',
                      },
                    ]);
                  }}
                  className="text-xs font-semibold text-[#0099E5] hover:underline"
                >
                  + Adicionar insumo
                </button>
              </div>
              {reqItems.map((it, idx) => {
                const pos = positions.find((p) => p.supplyItemId === it.supplyItemId);
                return (
                  <div key={`${it.supplyItemId}-${idx}`} className="flex items-center gap-2">
                    <select
                      value={it.supplyItemId}
                      onChange={(e) =>
                        setReqItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, supplyItemId: e.target.value } : row,
                          ),
                        )
                      }
                      className="h-9 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs"
                    >
                      {positions.map((p) => (
                        <option key={p.supplyItemId} value={p.supplyItemId}>
                          {p.name} (Livre: {p.freeAvailableQty} {p.consumptionUnit})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      value={it.requestedQtyConsumption}
                      onChange={(e) =>
                        setReqItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, requestedQtyConsumption: e.target.value } : row,
                          ),
                        )
                      }
                      className="h-9 w-28 rounded-lg border border-[#CBD5E1] px-2 text-right text-xs tabular-nums"
                    />
                    <span className="w-10 text-xs text-[#64748B]">{pos?.consumptionUnit ?? 'un'}</span>
                    <button
                      type="button"
                      onClick={() => setReqItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-[#64748B] hover:text-[#EF4444]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            <label className="mt-4 flex items-center gap-2 text-xs font-semibold text-[#0B1E38]">
              <input
                type="checkbox"
                checked={reserveImmediately}
                onChange={(e) => setReserveImmediately(e.target.checked)}
                className="h-4 w-4 accent-[#0099E5]"
              />
              Reservar imediatamente no estoque (bloqueia consumo simultâneo por outras festas)
            </label>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReqModalOpen(false)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingReq || eventTitle.trim().length < 2 || reqItems.length === 0}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
              >
                {savingReq ? 'Salvando...' : 'Criar Requisição'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Retorno de Sobras e Consumo Real */}
      {returnReq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveReturn}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38]">
                  Retorno de Produção e Sobras — {returnReq.code}
                </h3>
                <p className="text-xs text-[#64748B]">{returnReq.eventTitle}</p>
              </div>
              <button type="button" onClick={() => setReturnReq(null)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              {returnReq.items.map((it) => {
                const row = returnRows[it.id]!;
                return (
                  <div key={it.id} className="rounded-lg border border-[#E2E8F0] p-3 text-xs">
                    <p className="font-bold text-[#0B1E38]">
                      {it.supplyItem.name} (Retirado: {it.withdrawnQtyConsumption} {it.unit})
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                      <FormField label="Consumo real">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={row.used}
                          onChange={(e) =>
                            setReturnRows((prev) => ({
                              ...prev,
                              [it.id]: { ...row, used: e.target.value },
                            }))
                          }
                          className={inputCls}
                        />
                      </FormField>
                      <FormField label="Sobra aproveitável">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={row.usable}
                          onChange={(e) =>
                            setReturnRows((prev) => ({
                              ...prev,
                              [it.id]: { ...row, usable: e.target.value },
                            }))
                          }
                          className={inputCls}
                        />
                      </FormField>
                      <FormField label="Sobra descartada">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={row.discarded}
                          onChange={(e) =>
                            setReturnRows((prev) => ({
                              ...prev,
                              [it.id]: { ...row, discarded: e.target.value },
                            }))
                          }
                          className={inputCls}
                        />
                      </FormField>
                      <FormField label="Perda">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={row.lost}
                          onChange={(e) =>
                            setReturnRows((prev) => ({
                              ...prev,
                              [it.id]: { ...row, lost: e.target.value },
                            }))
                          }
                          className={inputCls}
                        />
                      </FormField>
                      <FormField label="Local retorno">
                        <select
                          value={row.location}
                          onChange={(e) =>
                            setReturnRows((prev) => ({
                              ...prev,
                              [it.id]: { ...row, location: e.target.value as StockLocation },
                            }))
                          }
                          className={inputCls}
                        >
                          {STOCK_LOCATIONS.map((loc) => (
                            <option key={loc} value={loc}>
                              {STOCK_LOCATION_LABELS[loc]}
                            </option>
                          ))}
                        </select>
                      </FormField>
                    </div>
                  </div>
                );
              })}
            </div>

            <label className="mt-4 flex items-center gap-2 rounded-lg border border-[#10B981]/30 bg-[#10B981]/8 p-3 text-xs font-semibold text-[#065F46]">
              <input
                type="checkbox"
                checked={foodSafetyAuthorized}
                onChange={(e) => setFoodSafetyAuthorized(e.target.checked)}
                className="h-4 w-4 accent-[#10B981]"
              />
              <CheckCircle className="h-4 w-4 shrink-0" />
              Autorizo o retorno das sobras aproveitáveis ao estoque conforme boas práticas de segurança alimentar e temperatura.
            </label>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnReq(null)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingReturn}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8]"
              >
                {savingReturn ? 'Salvando...' : 'Concluir Retorno'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  STOCK_LOCATIONS,
  STOCK_LOCATION_LABELS,
  formatBRL,
  type StockLocation,
} from '@zinc/shared';
import {
  AlertTriangle,
  ArrowRightLeft,
  History,
  MinusCircle,
  PackageCheck,
  Plus,
  X,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import {
  DataTable,
  FormField,
  SectionCard,
  StatCard,
  StatusBadge,
  useToast,
  type DataTableColumn,
} from '../ui';
import type {
  InventoryOverviewResponse,
  SimpleSupplierOption,
  StockPositionRow,
  SupplyLotRow,
} from './types';

const inputCls =
  'min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

function formatDateBr(iso: string): string {
  if (!iso) return 'Sem validade';
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

export function StockOverviewAndLotsPanel({
  overview,
  suppliers,
  canCreate,
  onReload,
}: {
  overview: InventoryOverviewResponse;
  suppliers: SimpleSupplierOption[];
  canCreate: boolean;
  onReload: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [viewMode, setViewMode] = useState<'posicao' | 'lotes' | 'precos'>('posicao');

  // Modal de entrada de lote / saldo inicial
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entrySupplyId, setEntrySupplyId] = useState('');
  const [entryLotNumber, setEntryLotNumber] = useState('');
  const [entryMfgDate, setEntryMfgDate] = useState('');
  const [entryExpDate, setEntryExpDate] = useState('');
  const [entryLocation, setEntryLocation] = useState<StockLocation>('despensa_seca');
  const [entryCondition, setEntryCondition] = useState('Ambiente seco e fechado');
  const [entrySupplierId, setEntrySupplierId] = useState('');
  const [entryQtyPurchase, setEntryQtyPurchase] = useState('1');
  const [entryCostReais, setEntryCostReais] = useState('0');
  const [entryInitialBalance, setEntryInitialBalance] = useState(false);
  const [entryDocRef, setEntryDocRef] = useState('');
  const [entryReason, setEntryReason] = useState('Entrada de estoque no ZiNC Buffet');
  const [savingEntry, setSavingEntry] = useState(false);

  // Modal de movimentação / baixa FEFO / perda / transferência
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [exitSupplyId, setExitSupplyId] = useState('');
  const [exitLotId, setExitLotId] = useState('');
  const [exitType, setExitType] = useState<
    | 'saida'
    | 'transferencia'
    | 'perda'
    | 'desperdicio'
    | 'vencimento'
    | 'avaria'
    | 'consumo_interno'
    | 'devolucao_fornecedor'
  >('saida');
  const [exitQty, setExitQty] = useState('1');
  const [exitSourceLocation, setExitSourceLocation] = useState<StockLocation>('despensa_seca');
  const [exitTargetLocation, setExitTargetLocation] = useState<StockLocation>('cozinha');
  const [exitEventTitle, setExitEventTitle] = useState('');
  const [exitReason, setExitReason] = useState('');
  const [savingExit, setSavingExit] = useState(false);

  const openEntryModal = (supplyId?: string, initialBalance = false) => {
    const target = overview.positions.find((p) => p.supplyItemId === supplyId) ?? overview.positions[0];
    setEntrySupplyId(target?.supplyItemId ?? '');
    setEntryLotNumber('');
    setEntryMfgDate('');
    setEntryExpDate('');
    setEntryLocation((target?.storageLocation as StockLocation) || 'despensa_seca');
    setEntryCondition('');
    setEntrySupplierId('');
    setEntryQtyPurchase('1');
    setEntryCostReais(target ? (target.purchaseCostCents / 100).toFixed(2) : '0.00');
    setEntryInitialBalance(initialBalance);
    setEntryDocRef('');
    setEntryReason(initialBalance ? 'Saldo inicial de implantação' : 'Reposição direta de estoque');
    setEntryModalOpen(true);
  };

  const openExitModal = (
    supplyId?: string,
    lot?: SupplyLotRow,
    presetType: typeof exitType = 'saida',
  ) => {
    const target =
      overview.positions.find((p) => p.supplyItemId === (lot?.supplyItemId ?? supplyId)) ??
      overview.positions[0];
    setExitSupplyId(target?.supplyItemId ?? '');
    setExitLotId(lot?.id ?? '');
    setExitType(presetType);
    setExitQty(lot ? String(lot.freeAvailableQtyConsumption || lot.remainingQtyConsumption) : '1');
    setExitSourceLocation(
      (lot?.storageLocation as StockLocation) ||
        (target?.storageLocation as StockLocation) ||
        'despensa_seca',
    );
    setExitTargetLocation('cozinha');
    setExitEventTitle('');
    setExitReason(
      presetType === 'vencimento'
        ? 'Descarte de lote vencido'
        : presetType === 'transferencia'
          ? 'Transferência interna entre locais do buffet'
          : 'Baixa operacional de cozinha',
    );
    setExitModalOpen(true);
  };

  const selectedEntrySupply = useMemo(
    () => overview.positions.find((p) => p.supplyItemId === entrySupplyId) ?? null,
    [entrySupplyId, overview.positions],
  );

  const selectedExitSupply = useMemo(
    () => overview.positions.find((p) => p.supplyItemId === exitSupplyId) ?? null,
    [exitSupplyId, overview.positions],
  );

  const exitCandidateLots = useMemo(
    () => overview.lots.filter((l) => l.supplyItemId === exitSupplyId),
    [exitSupplyId, overview.lots],
  );

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entrySupplyId) return;
    setSavingEntry(true);
    try {
      const qty = Number(entryQtyPurchase.replace(',', '.'));
      const costCents = Math.max(0, Math.round(Number(entryCostReais.replace(',', '.')) * 100));
      await apiFetch('/api/v1/inventory/lots/entry', {
        method: 'POST',
        body: JSON.stringify({
          supplyItemId: entrySupplyId,
          lotNumber: entryLotNumber,
          manufactureDate: entryMfgDate,
          expiryDate: entryExpDate,
          storageLocation: entryLocation,
          conservationCondition: entryCondition,
          supplierId: entrySupplierId || null,
          quantityInPurchaseUnits: Number.isFinite(qty) ? qty : 0,
          unitPurchaseCostCents: Number.isFinite(costCents) ? costCents : 0,
          isInitialBalance: entryInitialBalance,
          documentRef: entryDocRef,
          reason: entryReason,
        }),
      });
      showToast({ title: 'Entrada de estoque e lote registrada com sucesso.', tone: 'success' });
      setEntryModalOpen(false);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao registrar entrada de lote.',
        tone: 'error',
      });
    } finally {
      setSavingEntry(false);
    }
  };

  const handleSaveExit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exitSupplyId) return;
    setSavingExit(true);
    try {
      const qty = Number(exitQty.replace(',', '.'));
      await apiFetch('/api/v1/inventory/movements', {
        method: 'POST',
        body: JSON.stringify({
          supplyItemId: exitSupplyId,
          lotId: exitLotId || null,
          movementType: exitType,
          quantityConsumption: Number.isFinite(qty) ? qty : 0,
          storageLocation: exitSourceLocation,
          targetLocation: exitType === 'transferencia' ? exitTargetLocation : null,
          eventTitle: exitEventTitle,
          reason: exitReason,
        }),
      });
      showToast({ title: 'Movimentação registrada seguindo regra FEFO.', tone: 'success' });
      setExitModalOpen(false);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao registrar movimentação.',
        tone: 'error',
      });
    } finally {
      setSavingExit(false);
    }
  };

  const positionColumns: DataTableColumn<StockPositionRow>[] = [
    {
      key: 'code',
      header: 'Insumo',
      sortable: true,
      sortValue: (r) => r.name,
      csvValue: (r) => `${r.code} - ${r.name}`,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">{r.name}</p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {r.code || 'S/C'} · {r.categoryLabel || r.supplyGroup} ·{' '}
            {STOCK_LOCATION_LABELS[r.storageLocation as StockLocation] ?? r.storageLocation}
          </p>
        </div>
      ),
    },
    {
      key: 'freeAvailableQty',
      header: 'Saldo Livre / Reservado',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.freeAvailableQty,
      csvValue: (r) => `${r.freeAvailableQty} ${r.consumptionUnit}`,
      render: (r) => (
        <div className="tabular-nums text-right">
          <p className="font-bold text-[#0B1E38] dark:text-slate-100">
            {r.freeAvailableQty} {r.consumptionUnit}
          </p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Total: {r.onHandQty} · Res.: {r.reservedQty}
            {r.expiredQty > 0 ? ` · Vencido: ${r.expiredQty}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'nextExpiryDate',
      header: 'Próximo Vencimento',
      sortable: true,
      sortValue: (r) => r.nextExpiryDate || '9999-12-31',
      csvValue: (r) => r.nextExpiryDate || 'Sem validade',
      render: (r) => (
        <div className="text-xs">
          <span className="font-medium text-[#0B1E38] dark:text-slate-200">
            {formatDateBr(r.nextExpiryDate)}
          </span>
          <p className="text-[#64748B] dark:text-slate-400">{r.lotsCount} lote(s)</p>
        </div>
      ),
    },
    {
      key: 'valuationCents',
      header: 'Valor em Estoque',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.valuationCents,
      csvValue: (r) => (r.valuationCents / 100).toFixed(2),
      render: (r) => (
        <span className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
          {formatBRL(r.valuationCents)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) =>
        r.isBelowMin ? (
          <StatusBadge variant="warning" label={`Abaixo do mínimo (${r.minStockConsumption})`} />
        ) : r.expiredQty > 0 ? (
          <StatusBadge variant="danger" label="Com lote vencido" />
        ) : r.freeAvailableQty > 0 ? (
          <StatusBadge variant="success" label="Abastecido" />
        ) : (
          <StatusBadge variant="neutral" label="Sem saldo" />
        ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (r) =>
        canCreate ? (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => openEntryModal(r.supplyItemId, false)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              + Entrada
            </button>
            <button
              type="button"
              onClick={() => openExitModal(r.supplyItemId)}
              disabled={r.onHandQty <= 0 && r.expiredQty <= 0}
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              Baixa / Mov.
            </button>
          </div>
        ) : null,
    },
  ];

  const lotColumns: DataTableColumn<SupplyLotRow>[] = [
    {
      key: 'lotNumber',
      header: 'Lote & Insumo',
      sortable: true,
      sortValue: (l) => l.expiryDate || '9999-12-31',
      render: (l) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            {l.lotNumber || 'S/N'} — {l.supplyName}
          </p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {STOCK_LOCATION_LABELS[l.storageLocation as StockLocation] ?? l.storageLocation}
            {l.supplierName ? ` · Forn.: ${l.supplierName}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'expiryDate',
      header: 'Validade (FEFO)',
      sortable: true,
      sortValue: (l) => l.expiryDate || '9999-12-31',
      render: (l) => (
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium tabular-nums text-[#0B1E38] dark:text-slate-200">
            {formatDateBr(l.expiryDate)}
          </span>
          {l.expiryStatus === 'vencido' && <StatusBadge variant="danger" label="Vencido" />}
          {l.expiryStatus === 'vencendo' && <StatusBadge variant="warning" label="Vencendo" />}
          {l.expiryStatus === 'ok' && <StatusBadge variant="success" label="Válido" />}
        </div>
      ),
    },
    {
      key: 'remaining',
      header: 'Saldo / Reservado',
      align: 'right',
      render: (l) => (
        <div className="tabular-nums text-right text-xs">
          <p className="font-bold text-[#0B1E38] dark:text-slate-100">
            {l.freeAvailableQtyConsumption} {l.consumptionUnit} livres
          </p>
          <p className="text-[#64748B] dark:text-slate-400">
            Físico: {l.remainingQtyConsumption} · Res.: {l.reservedQtyConsumption}
          </p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Operações',
      align: 'right',
      render: (l) =>
        canCreate ? (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() =>
                openExitModal(
                  l.supplyItemId,
                  l,
                  l.expiryStatus === 'vencido' ? 'vencimento' : 'saida',
                )
              }
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {l.expiryStatus === 'vencido' ? 'Baixar Vencido' : 'Baixar Lote'}
            </button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Valor Total em Estoque"
          value={formatBRL(overview.summary.totalStockValueCents)}
          helper={`${overview.summary.totalSuppliesCount} insumos cadastrados`}
          tone="primary"
        />
        <StatCard
          label="Abaixo do Estoque Mínimo"
          value={String(overview.summary.belowMinCount)}
          helper="Itens que exigem reposição"
          tone={overview.summary.belowMinCount > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Lotes Vencendo (15 dias)"
          value={String(overview.summary.expiringSoonLotsCount)}
          helper="Prioridade máxima na regra FEFO"
          tone={overview.summary.expiringSoonLotsCount > 0 ? 'amber' : 'success'}
        />
        <StatCard
          label="Lotes Vencidos"
          value={String(overview.summary.expiredLotsCount)}
          helper="Bloqueados para consumo em eventos"
          tone={overview.summary.expiredLotsCount > 0 ? 'danger' : 'success'}
        />
      </div>

      {overview.alerts.length > 0 && (
        <SectionCard
          title="Alertas de Validade e Reposição"
          description="Monitoramento automático FEFO e níveis mínimos de segurança."
        >
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {overview.alerts.slice(0, 6).map((alert) => (
              <div
                key={alert.id}
                className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-xs ${
                  alert.severity === 'danger'
                    ? 'border-[#EF4444]/30 bg-[#EF4444]/8 text-[#991B1B] dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
                    : 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#92400E] dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                }`}
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{alert.message}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <SectionCard
        title="Posição de Estoque e Lotes (FEFO)"
        description="Saldos derivados de movimentações auditáveis, reservas por festa e validade."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('posicao')}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold ${
                  viewMode === 'posicao'
                    ? 'bg-white text-[#0B1E38] shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-[#64748B] dark:text-slate-300'
                }`}
              >
                Posição Geral
              </button>
              <button
                type="button"
                onClick={() => setViewMode('lotes')}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold ${
                  viewMode === 'lotes'
                    ? 'bg-white text-[#0B1E38] shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-[#64748B] dark:text-slate-300'
                }`}
              >
                Lotes e Validades ({overview.lots.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('precos')}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold ${
                  viewMode === 'precos'
                    ? 'bg-white text-[#0B1E38] shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-[#64748B] dark:text-slate-300'
                }`}
              >
                <History className="mr-1 inline h-3.5 w-3.5" />
                Histórico de Preços
              </button>
            </div>
            {canCreate && (
              <>
                <button
                  type="button"
                  onClick={() => openEntryModal(undefined, true)}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <PackageCheck className="h-3.5 w-3.5" />
                  Saldo Inicial
                </button>
                <button
                  type="button"
                  onClick={() => openExitModal()}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  Baixa / Perda / Transf.
                </button>
                <button
                  type="button"
                  onClick={() => openEntryModal(undefined, false)}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Entrada de Lote
                </button>
              </>
            )}
          </div>
        }
      >
        {viewMode === 'posicao' && (
          <DataTable
            rows={overview.positions}
            columns={positionColumns}
            rowKey={(r) => r.supplyItemId}
            searchPlaceholder="Buscar insumo por nome, código ou código de barras..."
            searchPredicate={(r, q) =>
              `${r.code} ${r.name} ${r.barcode} ${r.categoryLabel}`.toLowerCase().includes(q)
            }
            csvFilename="posicao-estoque-zinc-buffet.csv"
            pageSize={10}
          />
        )}

        {viewMode === 'lotes' && (
          <DataTable
            rows={overview.lots}
            columns={lotColumns}
            rowKey={(l) => l.id}
            searchPlaceholder="Buscar por lote, insumo ou fornecedor..."
            searchPredicate={(l, q) =>
              `${l.lotNumber} ${l.supplyName} ${l.supplierName}`.toLowerCase().includes(q)
            }
            csvFilename="lotes-validades-zinc-buffet.csv"
            pageSize={10}
          />
        )}

        {viewMode === 'precos' && (
          <DataTable
            rows={overview.priceHistory}
            rowKey={(p) => p.id}
            csvFilename="historico-precos-fornecedores.csv"
            pageSize={10}
            columns={[
              {
                key: 'recordedDate',
                header: 'Data',
                sortable: true,
                sortValue: (p) => p.recordedDate,
                render: (p) => (
                  <span className="tabular-nums text-xs">{formatDateBr(p.recordedDate)}</span>
                ),
              },
              {
                key: 'supplyName',
                header: 'Insumo',
                sortable: true,
                sortValue: (p) => p.supplyName,
                render: (p) => (
                  <span className="font-semibold text-[#0B1E38] dark:text-slate-100">
                    {p.supplyCode ? `${p.supplyCode} · ` : ''}
                    {p.supplyName}
                  </span>
                ),
              },
              {
                key: 'supplierName',
                header: 'Fornecedor',
                render: (p) => (
                  <span className="text-xs text-[#64748B]">{p.supplierName || 'Direto'}</span>
                ),
              },
              {
                key: 'unitPurchaseCostCents',
                header: 'Custo Unit. Compra',
                align: 'right',
                render: (p) => (
                  <span className="font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(p.unitPurchaseCostCents)} / {p.purchaseUnit}
                  </span>
                ),
              },
              {
                key: 'notes',
                header: 'Referência',
                render: (p) => <span className="text-xs text-[#64748B]">{p.notes}</span>,
              },
            ]}
          />
        )}
      </SectionCard>

      {/* Modal Entrada de Lote / Saldo Inicial */}
      {entryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEntry}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                  {entryInitialBalance
                    ? 'Lançar Saldo Inicial (Implantação)'
                    : 'Entrada de Estoque por Lote'}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Converte automaticamente da unidade de compra para a unidade de consumo da ficha técnica.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEntryModalOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FormField label="Insumo" required>
                  <select
                    value={entrySupplyId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setEntrySupplyId(nextId);
                      const found = overview.positions.find((p) => p.supplyItemId === nextId);
                      if (found) {
                        setEntryCostReais((found.purchaseCostCents / 100).toFixed(2));
                        setEntryLocation((found.storageLocation as StockLocation) || 'despensa_seca');
                      }
                    }}
                    className={inputCls}
                  >
                    {overview.positions.map((p) => (
                      <option key={p.supplyItemId} value={p.supplyItemId}>
                        {p.code ? `${p.code} · ` : ''}
                        {p.name} (1 {p.purchaseUnit} = {p.conversionFactor} {p.consumptionUnit})
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <FormField label={`Quantidade (${selectedEntrySupply?.purchaseUnit ?? 'un'})`} required>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={entryQtyPurchase}
                  onChange={(e) => setEntryQtyPurchase(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField
                label={`Custo unitário (R$ / ${selectedEntrySupply?.purchaseUnit ?? 'un'})`}
              >
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={entryCostReais}
                  onChange={(e) => setEntryCostReais(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField label="Número do Lote">
                <input
                  placeholder="Automático se vazio"
                  value={entryLotNumber}
                  onChange={(e) => setEntryLotNumber(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField label="Local de Armazenamento">
                <select
                  value={entryLocation}
                  onChange={(e) => setEntryLocation(e.target.value as StockLocation)}
                  className={inputCls}
                >
                  {STOCK_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {STOCK_LOCATION_LABELS[loc]}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Data de Fabricação">
                <input
                  type="date"
                  value={entryMfgDate}
                  onChange={(e) => setEntryMfgDate(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField label="Data de Validade (FEFO)">
                <input
                  type="date"
                  value={entryExpDate}
                  onChange={(e) => setEntryExpDate(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField label="Fornecedor">
                <select
                  value={entrySupplierId}
                  onChange={(e) => setEntrySupplierId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">Sem vínculo / estoque próprio</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.tradeName || s.companyName}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Documento / NF-e">
                <input
                  placeholder="Ex.: NF-e 1245"
                  value={entryDocRef}
                  onChange={(e) => setEntryDocRef(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <div className="sm:col-span-2">
                <FormField label="Condição de Conservação">
                  <input
                    placeholder="Ex.: Refrigerado entre 0°C e 4°C / Embalagem lacrada"
                    value={entryCondition}
                    onChange={(e) => setEntryCondition(e.target.value)}
                    className={inputCls}
                  />
                </FormField>
              </div>

              <div className="sm:col-span-2">
                <FormField label="Motivo / Observação" required>
                  <input
                    value={entryReason}
                    onChange={(e) => setEntryReason(e.target.value)}
                    className={inputCls}
                  />
                </FormField>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEntryModalOpen(false)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEntry || !entrySupplyId}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
              >
                {savingEntry ? 'Salvando...' : 'Confirmar Entrada'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Saída / Baixa FEFO / Perda / Transferência */}
      {exitModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveExit}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <MinusCircle className="h-5 w-5 text-[#0099E5]" />
                <div>
                  <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                    Registrar Baixa, Perda ou Transferência
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Quando nenhum lote for fixado, o sistema consome automaticamente pelo critério FEFO.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExitModalOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FormField label="Insumo" required>
                  <select
                    value={exitSupplyId}
                    onChange={(e) => {
                      setExitSupplyId(e.target.value);
                      setExitLotId('');
                    }}
                    className={inputCls}
                  >
                    {overview.positions.map((p) => (
                      <option key={p.supplyItemId} value={p.supplyItemId}>
                        {p.name} (Livre: {p.freeAvailableQty} {p.consumptionUnit})
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <FormField label="Tipo de Movimentação" required>
                <select
                  value={exitType}
                  onChange={(e) => setExitType(e.target.value as typeof exitType)}
                  className={inputCls}
                >
                  <option value="saida">Saída para produção</option>
                  <option value="transferencia">Transferência entre locais</option>
                  <option value="perda">Perda operacional</option>
                  <option value="desperdicio">Desperdício / descarte</option>
                  <option value="vencimento">Baixa por vencimento</option>
                  <option value="avaria">Avaria</option>
                  <option value="consumo_interno">Consumo interno / degustação</option>
                  <option value="devolucao_fornecedor">Devolução ao fornecedor</option>
                </select>
              </FormField>

              <FormField label={`Quantidade (${selectedExitSupply?.consumptionUnit ?? 'un'})`} required>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={exitQty}
                  onChange={(e) => setExitQty(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <div className="sm:col-span-2">
                <FormField label="Lote (opcional — automático FEFO)">
                  <select
                    value={exitLotId}
                    onChange={(e) => setExitLotId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Seleção automática por vencimento mais próximo (FEFO)</option>
                    {exitCandidateLots.map((l) => (
                      <option key={l.id} value={l.id}>
                        Lote {l.lotNumber} · Val.: {formatDateBr(l.expiryDate)} · Disp.:{' '}
                        {l.freeAvailableQtyConsumption} {l.consumptionUnit} (
                        {STOCK_LOCATION_LABELS[l.storageLocation as StockLocation] ??
                          l.storageLocation}
                        )
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              {exitType === 'transferencia' && (
                <>
                  <FormField label="Local de Origem">
                    <select
                      value={exitSourceLocation}
                      onChange={(e) => setExitSourceLocation(e.target.value as StockLocation)}
                      className={inputCls}
                    >
                      {STOCK_LOCATIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {STOCK_LOCATION_LABELS[loc]}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField label="Local de Destino" required>
                    <select
                      value={exitTargetLocation}
                      onChange={(e) => setExitTargetLocation(e.target.value as StockLocation)}
                      className={inputCls}
                    >
                      {STOCK_LOCATIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {STOCK_LOCATION_LABELS[loc]}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </>
              )}

              <div className="sm:col-span-2">
                <FormField label="Evento / Festa vinculada (opcional)">
                  <input
                    placeholder="Ex.: Casamento Silva & Rocha"
                    value={exitEventTitle}
                    onChange={(e) => setExitEventTitle(e.target.value)}
                    className={inputCls}
                  />
                </FormField>
              </div>

              <div className="sm:col-span-2">
                <FormField label="Motivo detalhado" required>
                  <input
                    placeholder="Descreva o motivo para auditoria"
                    value={exitReason}
                    onChange={(e) => setExitReason(e.target.value)}
                    className={inputCls}
                  />
                </FormField>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setExitModalOpen(false)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingExit || !exitSupplyId || exitReason.trim().length < 3}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
              >
                {savingExit ? 'Registrando...' : 'Confirmar Movimentação'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

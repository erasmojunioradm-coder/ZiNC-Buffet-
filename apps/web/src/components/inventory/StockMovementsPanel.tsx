import {
  STOCK_LOCATION_LABELS,
  STOCK_MOVEMENT_LABELS,
  formatBRL,
  type StockLocation,
  type StockMovementType,
} from '@zinc/shared';
import { DataTable, SectionCard, StatusBadge, type DataTableColumn } from '../ui';
import type { StockMovementRow } from './types';

function badgeVariantForMovement(type: string): 'success' | 'danger' | 'warning' | 'info' | 'neutral' {
  if (type === 'entrada' || type === 'saldo_inicial' || type === 'retorno_sobra') return 'success';
  if (type === 'perda' || type === 'desperdicio' || type === 'vencimento' || type === 'avaria')
    return 'danger';
  if (type === 'reserva' || type === 'transferencia') return 'info';
  if (type === 'ajuste' || type === 'devolucao_fornecedor') return 'warning';
  return 'neutral';
}

export function StockMovementsPanel({ movements }: { movements: StockMovementRow[] }) {
  const columns: DataTableColumn<StockMovementRow>[] = [
    {
      key: 'createdAt',
      header: 'Data / Código',
      sortable: true,
      sortValue: (m) => m.createdAt,
      csvValue: (m) => `${m.code} - ${m.createdAt}`,
      render: (m) => (
        <div>
          <p className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">{m.code}</p>
          <p className="text-xs tabular-nums text-[#64748B]">
            {new Date(m.createdAt).toLocaleString('pt-BR')}
          </p>
        </div>
      ),
    },
    {
      key: 'movementType',
      header: 'Tipo',
      render: (m) => (
        <StatusBadge
          variant={badgeVariantForMovement(m.movementType)}
          label={STOCK_MOVEMENT_LABELS[m.movementType as StockMovementType] ?? m.movementType}
        />
      ),
    },
    {
      key: 'supplyName',
      header: 'Insumo & Lote',
      sortable: true,
      sortValue: (m) => m.supplyName,
      render: (m) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">{m.supplyName}</p>
          <p className="text-xs text-[#64748B]">
            {m.lotNumber ? `Lote ${m.lotNumber}` : 'Sem lote'} ·{' '}
            {STOCK_LOCATION_LABELS[m.storageLocation as StockLocation] ?? m.storageLocation}
            {m.targetLocation
              ? ` → ${STOCK_LOCATION_LABELS[m.targetLocation as StockLocation] ?? m.targetLocation}`
              : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'quantityConsumption',
      header: 'Quantidade',
      align: 'right',
      render: (m) => (
        <span className="font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
          {m.quantityConsumption} {m.consumptionUnit}
        </span>
      ),
    },
    {
      key: 'totalCostCents',
      header: 'Valor',
      align: 'right',
      render: (m) => <span className="tabular-nums text-xs">{formatBRL(m.totalCostCents)}</span>,
    },
    {
      key: 'reason',
      header: 'Motivo / Evento / Resp.',
      render: (m) => (
        <div className="max-w-xs text-xs">
          <p className="text-[#0B1E38] dark:text-slate-200">{m.reason}</p>
          <p className="text-[#64748B]">
            {m.eventTitle ? `Evento: ${m.eventTitle} · ` : ''}
            {m.actorName ? `Resp.: ${m.actorName}` : ''}
          </p>
        </div>
      ),
    },
  ];

  return (
    <SectionCard
      title="Extrato Imutável de Movimentações"
      description="Todo saldo de insumos no ZiNC Buffet é rastreado a partir deste livro-razão de movimentações."
    >
      <DataTable
        rows={movements}
        columns={columns}
        rowKey={(m) => m.id}
        searchPlaceholder="Buscar por insumo, lote, evento, documento ou responsável..."
        searchPredicate={(m, q) =>
          `${m.code} ${m.supplyName} ${m.lotNumber} ${m.reason} ${m.eventTitle} ${m.actorName}`
            .toLowerCase()
            .includes(q)
        }
        filterLabel="Tipo"
        filterOptions={[
          { value: 'entrada', label: 'Entradas' },
          { value: 'saida', label: 'Saídas produção' },
          { value: 'reserva', label: 'Reservas evento' },
          { value: 'retorno_sobra', label: 'Retorno de sobras' },
          { value: 'ajuste', label: 'Ajustes de inventário' },
          { value: 'perda', label: 'Perdas' },
          { value: 'vencimento', label: 'Vencimentos' },
        ]}
        filterPredicate={(m, f) => m.movementType === f}
        csvFilename="movimentacoes-estoque-zinc-buffet.csv"
        pageSize={12}
      />
    </SectionCard>
  );
}

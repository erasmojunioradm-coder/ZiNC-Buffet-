import { Suspense } from 'react';
import {
  BANK_ACCOUNT_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  formatBRL,
  type CashFlowPeriod,
} from '@zinc/shared';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { LazyDonutPieChart, LazyStackedColumnChart } from '../../charts/LazyCharts';
import { SectionCard, Skeleton, StatCard, StatusBadge } from '../ui';
import type { FinanceOverviewResponse } from './types';

function formatIsoDateShort(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function FinanceOverviewPanel({
  overview,
  period,
  onPeriodChange,
  onNavigateTab,
}: {
  overview: FinanceOverviewResponse;
  period: CashFlowPeriod;
  onPeriodChange: (next: CashFlowPeriod) => void;
  onNavigateTab: (tabId: string) => void;
}) {
  const { kpis } = overview;

  const cashFlowChartData = overview.series.map((point) => ({
    label: point.label,
    segments: [
      {
        key: 'entradas',
        label: 'Entradas recebidas',
        value: Math.round(point.receivedCents / 100),
        color: '#10B981',
      },
      {
        key: 'saidas',
        label: 'Saídas pagas',
        value: Math.round(point.paidCents / 100),
        color: '#EF4444',
      },
    ],
  }));

  const categoryChartData =
    overview.expenseBreakdown.length > 0
      ? overview.expenseBreakdown.slice(0, 6).map((item) => ({
          label: item.label,
          value: Math.round(item.valueCents / 100),
        }))
      : overview.revenueBreakdown.slice(0, 6).map((item) => ({
          label: item.label,
          value: Math.round(item.valueCents / 100),
        }));

  const hasOverdue = kpis.overdueReceivableCents > 0 || kpis.overduePayableCents > 0;

  return (
    <div className="space-y-3">
      {/* Filtro de período + Saldo Consolidado */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E2E8F0] bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            Período do fluxo:
          </span>
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-0.5 dark:border-slate-800 dark:bg-slate-950">
            {(
              [
                { id: 'semanal', label: 'Semanal' },
                { id: 'mensal', label: 'Mensal' },
                { id: 'anual', label: 'Anual' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onPeriodChange(opt.id)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  period === opt.id
                    ? 'bg-[#0099E5] text-white'
                    : 'text-[#64748B] hover:text-[#0B1E38] dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-[#64748B] tabular-nums dark:text-slate-400">
            {formatIsoDateShort(overview.rangeStart)} a {formatIsoDateShort(overview.rangeEnd)}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="text-[#64748B] dark:text-slate-400">
            Disponível em caixas e bancos:{' '}
            <strong className="font-mono text-sm font-bold text-[#0B1E38] tabular-nums dark:text-slate-100">
              {formatBRL(kpis.totalCashBalanceCents)}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => onNavigateTab('lancamentos')}
            className="min-h-[34px] rounded-lg bg-[#0099E5] px-3 py-1 text-xs font-semibold text-white hover:bg-[#007AB8]"
          >
            Abrir Contas a Receber e Pagar
          </button>
        </div>
      </div>

      {/* 4 Indicadores principais */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Entradas recebidas"
          value={formatBRL(kpis.receivedInCents)}
          helper="Recebimentos confirmados no período"
          icon={ArrowDownLeft}
          tone="success"
        />
        <StatCard
          label="Saídas pagas"
          value={formatBRL(kpis.paidOutCents)}
          helper="Pagamentos liquidados no período"
          icon={ArrowUpRight}
          tone="danger"
        />
        <StatCard
          label="Resultado de caixa"
          value={formatBRL(kpis.cashResultCents)}
          helper="Entradas menos saídas confirmadas"
          icon={TrendingUp}
          tone={kpis.cashResultCents >= 0 ? 'primary' : 'warning'}
        />
        <StatCard
          label="Saldo em aberto"
          value={formatBRL(kpis.netOpenBalanceCents)}
          helper={`Receber ${formatBRL(kpis.openReceivableCents)} · Pagar ${formatBRL(kpis.openPayableCents)}`}
          icon={Wallet}
          tone={kpis.netOpenBalanceCents >= 0 ? 'default' : 'warning'}
        />
      </div>

      {hasOverdue && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-amber-300 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Parcelas vencidas em aberto — A receber:{' '}
              <strong className="tabular-nums">{formatBRL(kpis.overdueReceivableCents)}</strong> · A pagar:{' '}
              <strong className="tabular-nums">{formatBRL(kpis.overduePayableCents)}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('lancamentos')}
            className="font-semibold text-[#007AB8] underline-offset-2 hover:underline dark:text-[#00D2FF]"
          >
            Ver vencidas
          </button>
        </div>
      )}

      {/* Gráficos 2D */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Suspense fallback={<Skeleton className="h-72" />}>
            <LazyStackedColumnChart
              title="Fluxo de caixa confirmado (Entradas x Saídas)"
              subtitle="Somente valores efetivamente recebidos ou pagos no período selecionado"
              data={cashFlowChartData}
              formatValue={(v) => formatBRL(Math.round(v * 100))}
              filename={`fluxo-caixa-${period}-zinc`}
            />
          </Suspense>
        </div>
        <div className="lg:col-span-5">
          <Suspense fallback={<Skeleton className="h-72" />}>
            {categoryChartData.length > 0 ? (
              <LazyDonutPieChart
                title={
                  overview.expenseBreakdown.length > 0
                    ? 'Saídas pagas por categoria'
                    : 'Entradas recebidas por categoria'
                }
                subtitle="Distribuição pelo plano de contas do ZiNC Buffet"
                data={categoryChartData}
                formatValue={(v) => formatBRL(Math.round(v * 100))}
                filename={`categorias-financeiro-${period}-zinc`}
              />
            ) : (
              <SectionCard
                title="Distribuição por categoria"
                description="Sem baixas confirmadas neste período ainda"
              >
                <p className="py-12 text-center text-sm text-[#64748B] dark:text-slate-400">
                  Assim que houver recebimentos ou pagamentos confirmados no período, o gráfico por categoria aparecerá aqui.
                </p>
              </SectionCard>
            )}
          </Suspense>
        </div>
      </div>

      {/* Saldos por conta + Movimentações recentes */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <SectionCard
            title="Contas bancárias e caixas"
            description="Saldos atualizados do ZiNC Buffet"
            actions={
              <button
                type="button"
                onClick={() => onNavigateTab('caixas')}
                className="text-xs font-semibold text-[#0099E5] hover:text-[#007AB8]"
              >
                Gerenciar contas
              </button>
            }
          >
            <div className="space-y-2">
              {overview.accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F4F7FA]/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <Landmark className="h-4 w-4 shrink-0 text-[#0099E5]" strokeWidth={1.75} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#0B1E38] dark:text-slate-100">
                        {acc.name}
                      </p>
                      <p className="truncate text-xs text-[#64748B] dark:text-slate-400">
                        {BANK_ACCOUNT_TYPE_LABELS[acc.accountType] ?? acc.accountType}
                        {acc.bankName ? ` · ${acc.bankName}` : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-sm font-bold tabular-nums ${
                      acc.currentBalanceCents >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {formatBRL(acc.currentBalanceCents)}
                  </span>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>

        <div className="lg:col-span-7">
          <SectionCard
            title="Últimas baixas confirmadas"
            description="Recebimentos e pagamentos registrados em caixa ou banco"
          >
            {overview.recentSettlements.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#64748B] dark:text-slate-400">
                Nenhuma baixa financeira registrada no período.
              </p>
            ) : (
              <div className="space-y-2">
                {overview.recentSettlements.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0B1E38] dark:text-slate-100">
                        {item.entry.title}
                      </p>
                      <p className="text-[#64748B] dark:text-slate-400">
                        {formatIsoDateShort(item.settledDate)} · {item.bankAccount.name} ·{' '}
                        {PAYMENT_METHOD_LABELS[item.paymentMethod] ?? item.paymentMethod}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={item.entry.entryType === 'receber' ? 'Entrada' : 'Saída'}
                        variant={item.entry.entryType === 'receber' ? 'success' : 'danger'}
                      />
                      <span className="font-mono text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                        {item.entry.entryType === 'receber' ? '+' : '-'}
                        {formatBRL(item.amountCents)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

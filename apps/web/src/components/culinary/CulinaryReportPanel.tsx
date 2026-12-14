import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  MENU_CATEGORY_LABELS,
  SUPPLY_GROUP_LABELS,
  formatBRL,
} from '@zinc/shared';
import { BarChart3, Flame, Scale, TrendingUp, UtensilsCrossed } from 'lucide-react';
import { BarChart, HorizontalRankingChart } from '../../charts';
import { apiFetch, ApiClientError } from '../../lib/api';
import {
  DataTable,
  FormField,
  SectionCard,
  Skeleton,
  StatCard,
  useToast,
  type DataTableColumn,
} from '../ui';
import type { BuffetPackageRecord, CulinaryReportResponse } from './types';

export interface CulinaryReportPanelProps {
  packages: BuffetPackageRecord[];
}

export function CulinaryReportPanel({ packages }: CulinaryReportPanelProps) {
  const { showToast } = useToast();
  const [packageId, setPackageId] = useState('');
  const [adults, setAdults] = useState('100');
  const [children, setChildren] = useState('15');
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<CulinaryReportResponse | null>(null);

  const buildReportUrl = (pkg: string, ad: string, ch: string) => {
    const params = new URLSearchParams();
    if (pkg) params.set('packageId', pkg);
    params.set('adults', String(Math.max(0, Number.parseInt(ad, 10) || 100)));
    params.set('children', String(Math.max(0, Number.parseInt(ch, 10) || 0)));
    return `/api/v1/culinary/report?${params.toString()}`;
  };

  useEffect(() => {
    let active = true;
    apiFetch<CulinaryReportResponse>(buildReportUrl('', '100', '15'))
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((err) => {
        if (active) {
          showToast({
            title:
              err instanceof ApiClientError
                ? err.message
                : 'Erro ao carregar relatório de consumo e custos.',
            tone: 'error',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const handleRunSimulation = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await apiFetch<CulinaryReportResponse>(
        buildReportUrl(packageId, adults, children),
      );
      setReport(data);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao atualizar simulação.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  const avgRecipeLoss = useMemo(() => {
    if (!report || report.recipeWasteRows.length === 0) return 0;
    const sum = report.recipeWasteRows.reduce((acc, r) => acc + r.avgLossPercent, 0);
    return Math.round((sum / report.recipeWasteRows.length) * 100) / 100;
  }, [report]);

  const bestMarginPct = useMemo(() => {
    if (!report || report.packageSummaries.length === 0) return 0;
    return Math.max(...report.packageSummaries.map((p) => p.estimatedMarginPercent));
  }, [report]);

  const topSupplyCostData = useMemo(() => {
    if (!report) return [];
    return report.supplyConsumption.slice(0, 8).map((s) => ({
      label: s.name.length > 22 ? `${s.name.slice(0, 22)}...` : s.name,
      value: Math.round(s.totalCostCents / 100),
    }));
  }, [report]);

  const packageMarginChartData = useMemo(() => {
    if (!report) return [];
    return report.packageSummaries.slice(0, 8).map((p) => ({
      label: p.name.length > 18 ? `${p.name.slice(0, 18)}...` : p.name,
      value: p.estimatedMarginPercent,
    }));
  }, [report]);

  const supplyColumns: DataTableColumn<CulinaryReportResponse['supplyConsumption'][number]>[] = [
    {
      key: 'name',
      header: 'Insumo',
      sortable: true,
      sortValue: (r) => r.name,
      csvValue: (r) => `${r.code} - ${r.name}`,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">{r.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {r.code} · {SUPPLY_GROUP_LABELS[r.supplyGroup]}
          </p>
        </div>
      ),
    },
    {
      key: 'grossNet',
      header: 'Consumo Bruto / Líquido',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.totalGrossQty,
      csvValue: (r) => `${r.totalGrossQty} ${r.consumptionUnit}`,
      render: (r) => (
        <div className="text-right text-xs tabular-nums">
          <p className="font-medium text-[#0B1E38] dark:text-slate-100">
            Bruto: {r.totalGrossQty} {r.consumptionUnit}
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Líquido: {r.totalNetQty} {r.consumptionUnit}
          </p>
        </div>
      ),
    },
    {
      key: 'waste',
      header: 'Desperdício / Perda',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.lossPercent,
      csvValue: (r) => `${r.wasteQty} ${r.consumptionUnit} (${r.lossPercent}%)`,
      render: (r) => (
        <div className="text-right text-xs tabular-nums">
          <p className="font-medium text-slate-800 dark:text-slate-200">
            {r.wasteQty} {r.consumptionUnit}
          </p>
          <p className="text-slate-500 dark:text-slate-400">{r.lossPercent}% de perda</p>
        </div>
      ),
    },
    {
      key: 'purchase',
      header: 'Compra Estimada',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.purchaseUnitsNeeded,
      csvValue: (r) => `${r.purchaseUnitsNeeded} ${r.purchaseUnit}`,
      render: (r) => (
        <span className="text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200">
          {r.purchaseUnitsNeeded} {r.purchaseUnit}
        </span>
      ),
    },
    {
      key: 'cost',
      header: 'Custo Total Estimado',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.totalCostCents,
      csvValue: (r) => formatBRL(r.totalCostCents),
      render: (r) => (
        <span className="font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
          {formatBRL(r.totalCostCents)}
        </span>
      ),
    },
  ];

  const recipeColumns: DataTableColumn<CulinaryReportResponse['recipeWasteRows'][number]>[] = [
    {
      key: 'name',
      header: 'Ficha Técnica',
      sortable: true,
      sortValue: (r) => r.name,
      csvValue: (r) => `${r.code} - ${r.name}`,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">{r.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {r.code} · {MENU_CATEGORY_LABELS[r.category]}
          </p>
        </div>
      ),
    },
    {
      key: 'loss',
      header: 'Peso Bruto / Líquido & Perda',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.avgLossPercent,
      csvValue: (r) => `${r.avgLossPercent}%`,
      render: (r) => (
        <div className="text-right text-xs tabular-nums">
          <p className="text-slate-800 dark:text-slate-200">
            {r.totalGrossQuantity} → {r.totalNetQuantity}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Perda média: {r.avgLossPercent}%</p>
        </div>
      ),
    },
    {
      key: 'costs',
      header: 'Custo Receita / Porção / Pessoa',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.costPerAdultCents,
      csvValue: (r) => formatBRL(r.costPerAdultCents),
      render: (r) => (
        <div className="text-right text-xs tabular-nums">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            Receita: {formatBRL(r.totalCostCents)} · Porção: {formatBRL(r.costPerPortionCents)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Adulto: {formatBRL(r.costPerAdultCents)} · Criança: {formatBRL(r.costPerChildCents)}
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <SectionCard
        title="Simulador de consumo, desperdício e custos de cardápio"
        description="Simule quantos insumos e quanto custo cada pacote ou conjunto de fichas exige para um determinado número de adultos e crianças."
      >
        <form
          onSubmit={handleRunSimulation}
          className="grid grid-cols-1 items-end gap-3 sm:grid-cols-12"
        >
          <div className="sm:col-span-5">
            <FormField label="Pacote de Buffet para simular">
              <select
                value={packageId}
                onChange={(e) => setPackageId(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Todas as fichas técnicas ativas (1x cada)</option>
                {packages.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.code} · {pkg.name} ({pkg.items.length} itens)
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          <div className="sm:col-span-2">
            <FormField label="Adultos">
              <input
                type="number"
                min={0}
                max={5000}
                value={adults}
                onChange={(e) => setAdults(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
          </div>
          <div className="sm:col-span-2">
            <FormField label="Crianças">
              <input
                type="number"
                min={0}
                max={2000}
                value={children}
                onChange={(e) => setChildren(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={loading}
              className="min-h-[38px] w-full rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
            >
              {loading ? 'Calculando...' : 'Atualizar simulação'}
            </button>
          </div>
        </form>
      </SectionCard>

      {loading && !report ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        report && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Custo estimado da simulação"
                value={formatBRL(report.simulation.totalEstimatedCostCents)}
                helper={`${report.simulation.adults} adultos + ${report.simulation.children} crianças`}
                icon={UtensilsCrossed}
                tone="primary"
              />
              <StatCard
                label="Insumos mobilizados"
                value={report.supplyConsumption.length}
                helper={report.simulation.packageName}
                icon={Scale}
                tone="default"
              />
              <StatCard
                label="Perda média nas fichas"
                value={`${avgRecipeLoss}%`}
                helper={`${report.recipeWasteRows.length} ficha(s) técnica(s)`}
                icon={Flame}
                tone="warning"
              />
              <StatCard
                label="Maior margem entre pacotes"
                value={`${bestMarginPct}%`}
                helper={`${report.packageSummaries.length} pacote(s) ativo(s)`}
                icon={TrendingUp}
                tone="success"
              />
            </div>

            {(topSupplyCostData.length > 0 || packageMarginChartData.length > 0) && (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {topSupplyCostData.length > 0 && (
                  <HorizontalRankingChart
                    title="Principais insumos por custo estimado (R$)"
                    subtitle="Valores arredondados em reais na simulação atual"
                    data={topSupplyCostData}
                    formatValue={(v) => `R$ ${v}`}
                    filename="ranking-custo-insumos-zinc"
                  />
                )}
                {packageMarginChartData.length > 0 && (
                  <BarChart
                    title="Margem bruta estimada por pacote (%)"
                    subtitle="Comparativo com base nas fichas técnicas atuais"
                    data={packageMarginChartData}
                    formatValue={(v) => `${v}%`}
                    filename="margem-pacotes-zinc"
                  />
                )}
              </div>
            )}

            <SectionCard
              title="Consumo projetado e desperdício por insumo"
              description="Consolida necessidade bruta, aproveitamento líquido, aparas/perdas e quantidade em unidades de compra."
            >
              <DataTable
                rows={report.supplyConsumption}
                columns={supplyColumns}
                rowKey={(r) => r.supplyItemId}
                searchPlaceholder="Filtrar insumo no relatório..."
                searchPredicate={(r, q) =>
                  r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)
                }
                csvFilename="relatorio-consumo-desperdicio-insumos-zinc.csv"
                emptyTitle="Sem consumo calculado"
                emptyDescription="Cadastre insumos e fichas técnicas para visualizar a projeção de consumo e desperdício."
              />
            </SectionCard>

            <SectionCard
              title="Análise de perda e custo por ficha técnica"
              description="Comparativo de peso bruto versus líquido e custos unitários por porção, adulto e criança."
            >
              <DataTable
                rows={report.recipeWasteRows}
                columns={recipeColumns}
                rowKey={(r) => r.recipeId}
                searchPlaceholder="Filtrar ficha técnica..."
                searchPredicate={(r, q) =>
                  r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)
                }
                csvFilename="relatorio-custo-fichas-tecnicas-zinc.csv"
                emptyTitle="Nenhuma ficha técnica ativa"
                emptyDescription="Cadastre fichas técnicas para acompanhar rendimento, perda média e custo por convidado."
              />
            </SectionCard>

            {report.packageSummaries.length > 0 && (
              <SectionCard
                title="Resumo de rentabilidade dos pacotes"
                description="Comparativo rápido entre valor cobrado por adulto e custo calculado pelos insumos."
              >
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {report.packageSummaries.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="rounded-[10px] border border-[#E2E8F0] bg-[#F4F7FA] p-4 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                            {pkg.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{pkg.code}</p>
                        </div>
                        <BarChart3 className="h-4 w-4 text-[#0099E5] shrink-0" aria-hidden="true" />
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-xs tabular-nums">
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Venda</span>
                          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
                            {formatBRL(pkg.basePricePerGuestCents)}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Custo</span>
                          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
                            {formatBRL(pkg.estimatedCostPerGuestCents)}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Margem</span>
                          <p className="font-bold text-[#0099E5] dark:text-[#00D2FF]">
                            {pkg.estimatedMarginPercent}%
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </SectionCard>
            )}
          </>
        )
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  ASSET_CATEGORIES,
  ASSET_CATEGORY_LABELS,
  ASSET_CONDITIONS,
  ASSET_CONDITION_LABELS,
  ASSET_MOVEMENT_LABELS,
  ASSET_MOVEMENT_TYPES,
  STOCK_LOCATIONS,
  STOCK_LOCATION_LABELS,
  calculateAssetDepreciation,
  formatBRL,
  getSaoPauloDateKey,
  type AssetCategory,
  type AssetCondition,
  type AssetMovementType,
  type StockLocation,
} from '@zinc/shared';
import { Download, Plus, QrCode, Wrench, X } from 'lucide-react';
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
import type { AssetMovementRow, OperationalAssetRow } from './types';

const inputCls =
  'min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

function badgeForCondition(cond: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (cond === 'otimo' || cond === 'bom') return 'success';
  if (cond === 'regular') return 'info';
  if (cond === 'manutencao') return 'warning';
  if (cond === 'avariado' || cond === 'baixado') return 'danger';
  return 'neutral';
}

export function OperationalAssetsPanel({
  assets,
  movements,
  canCreate,
  canEdit,
  canExport,
  onReload,
}: {
  assets: OperationalAssetRow[];
  movements: AssetMovementRow[];
  canCreate: boolean;
  canEdit: boolean;
  canExport: boolean;
  onReload: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const today = getSaoPauloDateKey();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<OperationalAssetRow | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetCategory>('panelas_rechauds');
  const [controlMode, setControlMode] = useState<'individual' | 'lote_quantidade'>('lote_quantidade');
  const [serialNumber, setSerialNumber] = useState('');
  const [barcodeOrQr, setBarcodeOrQr] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [location, setLocation] = useState<StockLocation>('cozinha');
  const [condition, setCondition] = useState<AssetCondition>('bom');
  const [responsibleName, setResponsibleName] = useState('');
  const [acquisitionDate, setAcquisitionDate] = useState(today);
  const [acquisitionCostReais, setAcquisitionCostReais] = useState('0.00');
  const [isPatrimonial, setIsPatrimonial] = useState(true);
  const [annualRatePercent, setAnnualRatePercent] = useState('10');
  const [residualValueReais, setResidualValueReais] = useState('0.00');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Modal de movimentação / manutenção
  const [movAsset, setMovAsset] = useState<OperationalAssetRow | null>(null);
  const [movType, setMovType] = useState<AssetMovementType>('movimentacao_local');
  const [movToLocation, setMovToLocation] = useState<StockLocation>('salao');
  const [movQty, setMovQty] = useState('1');
  const [movCondition, setMovCondition] = useState<AssetCondition>('bom');
  const [movEventTitle, setMovEventTitle] = useState('');
  const [movReason, setMovReason] = useState('');
  const [savingMov, setSavingMov] = useState(false);

  // Modal de etiqueta QR / código de barras
  const [tagAsset, setTagAsset] = useState<OperationalAssetRow | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory('panelas_rechauds');
    setControlMode('lote_quantidade');
    setSerialNumber('');
    setBarcodeOrQr('');
    setQuantity('1');
    setLocation('cozinha');
    setCondition('bom');
    setResponsibleName('');
    setAcquisitionDate(today);
    setAcquisitionCostReais('0.00');
    setIsPatrimonial(true);
    setAnnualRatePercent('10');
    setResidualValueReais('0.00');
    setNotes('');
    setFormOpen(true);
  };

  const openEdit = (row: OperationalAssetRow) => {
    setEditing(row);
    setName(row.name);
    setCategory((row.category as AssetCategory) || 'panelas_rechauds');
    setControlMode(row.controlMode);
    setSerialNumber(row.serialNumber);
    setBarcodeOrQr(row.barcodeOrQr);
    setQuantity(String(row.quantity));
    setLocation((row.location as StockLocation) || 'cozinha');
    setCondition((row.condition as AssetCondition) || 'bom');
    setResponsibleName(row.responsibleName);
    setAcquisitionDate(row.acquisitionDate || today);
    setAcquisitionCostReais((row.acquisitionCostCents / 100).toFixed(2));
    setIsPatrimonial(row.isPatrimonial);
    setAnnualRatePercent(String(row.annualDepreciationRateBps / 100));
    setResidualValueReais((row.residualValueCents / 100).toFixed(2));
    setNotes(row.notes);
    setFormOpen(true);
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        category,
        controlMode,
        serialNumber,
        barcodeOrQr,
        quantity: controlMode === 'individual' ? 1 : Math.max(0, Number(quantity) || 0),
        location,
        condition,
        responsibleName,
        acquisitionDate,
        acquisitionCostCents: Math.max(
          0,
          Math.round(Number(acquisitionCostReais.replace(',', '.')) * 100),
        ),
        isPatrimonial,
        annualDepreciationRateBps: Math.max(
          0,
          Math.round(Number(annualRatePercent.replace(',', '.')) * 100),
        ),
        residualValueCents: Math.max(
          0,
          Math.round(Number(residualValueReais.replace(',', '.')) * 100),
        ),
        usefulLifeMonths: 60,
        notes,
        active: true,
      };
      if (editing) {
        await apiFetch(`/api/v1/inventory/assets/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Utensílio/equipamento atualizado.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/inventory/assets', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Utensílio/equipamento cadastrado.', tone: 'success' });
      }
      setFormOpen(false);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar item operacional.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movAsset) return;
    setSavingMov(true);
    try {
      await apiFetch(`/api/v1/inventory/assets/${movAsset.id}/movements`, {
        method: 'POST',
        body: JSON.stringify({
          movementType: movType,
          toLocation: movToLocation,
          quantity: Math.max(1, Number(movQty) || 1),
          conditionAfter: movCondition,
          eventTitle: movEventTitle,
          reason: movReason,
          responsibleName: movAsset.responsibleName,
        }),
      });
      showToast({ title: 'Movimentação patrimonial registrada.', tone: 'success' });
      setMovAsset(null);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao movimentar equipamento.',
        tone: 'error',
      });
    } finally {
      setSavingMov(false);
    }
  };

  const handleExportAccountant = async () => {
    try {
      const res = await apiFetch<{
        items: Array<{
          code: string;
          name: string;
          category: string;
          serialNumber: string;
          acquisitionDate: string;
          acquisitionCostCents: number;
          annualDepreciationRateBps: number;
          depreciatedCents: number;
          bookValueCents: number;
          isPatrimonial: boolean;
          condition: string;
          location: string;
        }>;
      }>('/api/v1/inventory/assets/accountant-export');
      const header = [
        'Codigo',
        'Descricao',
        'Categoria',
        'Patrimonio',
        'Serie',
        'DataAquisicao',
        'ValorAquisicaoBRL',
        'TaxaDepreciacaoAnual%',
        'DepreciacaoAcumuladaBRL',
        'ValorContabilAtualBRL',
        'Estado',
        'Local',
      ].join(';');
      const lines = res.items.map((it) =>
        [
          it.code,
          `"${it.name.replace(/"/g, '""')}"`,
          ASSET_CATEGORY_LABELS[it.category as AssetCategory] ?? it.category,
          it.isPatrimonial ? 'Sim' : 'Utensilio',
          it.serialNumber,
          it.acquisitionDate,
          (it.acquisitionCostCents / 100).toFixed(2).replace('.', ','),
          (it.annualDepreciationRateBps / 100).toFixed(2).replace('.', ','),
          (it.depreciatedCents / 100).toFixed(2).replace('.', ','),
          (it.bookValueCents / 100).toFixed(2).replace('.', ','),
          ASSET_CONDITION_LABELS[it.condition as AssetCondition] ?? it.condition,
          STOCK_LOCATION_LABELS[it.location as StockLocation] ?? it.location,
        ].join(';'),
      );
      const blob = new Blob([`\uFEFF${header}\n${lines.join('\n')}`], {
        type: 'text/csv;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `patrimonio-contador-zinc-buffet-${today}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      showToast({ title: 'Relatório contábil de patrimônio exportado.', tone: 'success' });
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao exportar para contador.',
        tone: 'error',
      });
    }
  };

  const totals = useMemo(() => {
    let acquisitionTotal = 0;
    let bookValueTotal = 0;
    let maintenanceCount = 0;
    for (const a of assets) {
      acquisitionTotal += a.acquisitionCostCents;
      const dep = calculateAssetDepreciation({
        acquisitionCostCents: a.acquisitionCostCents,
        acquisitionDate: a.acquisitionDate,
        annualDepreciationRateBps: a.annualDepreciationRateBps,
        residualValueCents: a.residualValueCents,
        referenceDate: today,
      });
      bookValueTotal += dep.bookValueCents;
      if (a.condition === 'manutencao' || a.condition === 'avariado') maintenanceCount += 1;
    }
    return { acquisitionTotal, bookValueTotal, maintenanceCount };
  }, [assets, today]);

  const columns: DataTableColumn<OperationalAssetRow>[] = [
    {
      key: 'name',
      header: 'Utensílio / Equipamento',
      sortable: true,
      sortValue: (a) => a.name,
      render: (a) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            {a.code} · {a.name}
          </p>
          <p className="text-xs text-[#64748B]">
            {ASSET_CATEGORY_LABELS[a.category as AssetCategory] ?? a.category} ·{' '}
            {a.controlMode === 'individual'
              ? `Individual${a.serialNumber ? ` (Série ${a.serialNumber})` : ''}`
              : `Lote (${a.quantity} un)`}{' '}
            · QR: {a.barcodeOrQr}
          </p>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Local & Responsável',
      render: (a) => (
        <div className="text-xs">
          <p className="font-medium text-[#0B1E38] dark:text-slate-200">
            {STOCK_LOCATION_LABELS[a.location as StockLocation] ?? a.location}
          </p>
          <p className="text-[#64748B]">{a.responsibleName || 'Equipe operacional'}</p>
        </div>
      ),
    },
    {
      key: 'condition',
      header: 'Estado',
      render: (a) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge
            variant={badgeForCondition(a.condition)}
            label={ASSET_CONDITION_LABELS[a.condition as AssetCondition] ?? a.condition}
          />
          {a.isPatrimonial && <span className="text-[11px] text-[#64748B]">Ativo Patrimonial</span>}
        </div>
      ),
    },
    {
      key: 'bookValue',
      header: 'Valor Contábil',
      align: 'right',
      render: (a) => {
        const dep = calculateAssetDepreciation({
          acquisitionCostCents: a.acquisitionCostCents,
          acquisitionDate: a.acquisitionDate,
          annualDepreciationRateBps: a.annualDepreciationRateBps,
          residualValueCents: a.residualValueCents,
          referenceDate: today,
        });
        return (
          <div className="tabular-nums text-right text-xs">
            <p className="font-bold text-[#0B1E38] dark:text-slate-100">
              {formatBRL(dep.bookValueCents)}
            </p>
            <p className="text-[#64748B]">Aq.: {formatBRL(a.acquisitionCostCents)}</p>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (a) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setTagAsset(a)}
            title="Etiqueta QR / Código de Barras"
            className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <QrCode className="h-3.5 w-3.5" />
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMovAsset(a);
                  setMovType('movimentacao_local');
                  setMovToLocation((a.location as StockLocation) || 'salao');
                  setMovQty('1');
                  setMovCondition((a.condition as AssetCondition) || 'bom');
                  setMovEventTitle('');
                  setMovReason('');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <Wrench className="h-3 w-3" />
                Mov. / Manut.
              </button>
              <button
                type="button"
                onClick={() => openEdit(a)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                Editar
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          label="Valor de Aquisição"
          value={formatBRL(totals.acquisitionTotal)}
          helper={`${assets.length} cadastros ativos`}
          tone="primary"
        />
        <StatCard
          label="Valor Contábil Depreciado"
          value={formatBRL(totals.bookValueTotal)}
          helper="Calculado com taxa anual configurada"
          tone="success"
        />
        <StatCard
          label="Em Manutenção / Avariados"
          value={String(totals.maintenanceCount)}
          helper="Itens exigindo reparo ou reposição"
          tone={totals.maintenanceCount > 0 ? 'warning' : 'success'}
        />
      </div>

      <SectionCard
        title="Utensílios, Equipamentos e Patrimônio Operacional"
        description="Cadastro separado de insumos consumíveis: panelas, rechauds, freezers, mesas, louças, caixas térmicas e depreciação."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canExport && (
              <button
                type="button"
                onClick={handleExportAccountant}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar para Contador
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
              >
                <Plus className="h-3.5 w-3.5" />
                Novo Utensílio / Equipamento
              </button>
            )}
          </div>
        }
      >
        <DataTable
          rows={assets}
          columns={columns}
          rowKey={(a) => a.id}
          searchPlaceholder="Buscar por código, nome, série ou código QR..."
          searchPredicate={(a, q) =>
            `${a.code} ${a.name} ${a.serialNumber} ${a.barcodeOrQr} ${a.responsibleName}`
              .toLowerCase()
              .includes(q)
          }
          csvFilename="patrimonio-utensilios-zinc-buffet.csv"
          pageSize={8}
        />
      </SectionCard>

      {movements.length > 0 && (
        <SectionCard title="Histórico Recente de Patrimônio e Manutenções">
          <div className="space-y-1.5">
            {movements.slice(0, 8).map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs dark:border-slate-800"
              >
                <div>
                  <span className="font-semibold text-[#0B1E38] dark:text-slate-100">
                    {m.asset?.code} · {m.asset?.name}
                  </span>{' '}
                  <span className="text-[#64748B]">
                    — {ASSET_MOVEMENT_LABELS[m.movementType as AssetMovementType] ?? m.movementType}:{' '}
                    {m.reason}
                  </span>
                </div>
                <span className="tabular-nums text-[#64748B]">
                  {new Date(m.createdAt).toLocaleDateString('pt-BR')} · {m.actorName}
                </span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Modal Cadastro / Edição de Patrimônio */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveAsset}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                {editing ? `Editar ${editing.code}` : 'Novo Utensílio ou Equipamento'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FormField label="Nome do Utensílio / Equipamento" required>
                  <input
                    placeholder="Ex.: Freezer Horizontal 530L / Jogo de Rechaud Inox 9L"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={inputCls}
                  />
                </FormField>
              </div>

              <FormField label="Categoria">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as AssetCategory)}
                  className={inputCls}
                >
                  {ASSET_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {ASSET_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Modo de Controle">
                <select
                  value={controlMode}
                  onChange={(e) => setControlMode(e.target.value as 'individual' | 'lote_quantidade')}
                  className={inputCls}
                >
                  <option value="lote_quantidade">Por lote / quantidade (louças, rechauds)</option>
                  <option value="individual">Individual (nº de série / equipamento único)</option>
                </select>
              </FormField>

              <FormField label="Quantidade">
                <input
                  type="number"
                  min="0"
                  disabled={controlMode === 'individual'}
                  value={controlMode === 'individual' ? '1' : quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField label="Número de Série">
                <input
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField label="Localização Atual">
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value as StockLocation)}
                  className={inputCls}
                >
                  {STOCK_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {STOCK_LOCATION_LABELS[loc]}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Estado de Conservação">
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as AssetCondition)}
                  className={inputCls}
                >
                  {ASSET_CONDITIONS.map((cond) => (
                    <option key={cond} value={cond}>
                      {ASSET_CONDITION_LABELS[cond]}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Data de Aquisição">
                <input
                  type="date"
                  value={acquisitionDate}
                  onChange={(e) => setAcquisitionDate(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField label="Valor de Aquisição (R$)">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={acquisitionCostReais}
                  onChange={(e) => setAcquisitionCostReais(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField label="Taxa Depreciação Anual (%)">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  value={annualRatePercent}
                  onChange={(e) => setAnnualRatePercent(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField label="Valor Residual (R$)">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={residualValueReais}
                  onChange={(e) => setResidualValueReais(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField label="Responsável">
                <input
                  placeholder="Nome do responsável"
                  value={responsibleName}
                  onChange={(e) => setResponsibleName(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <FormField label="Etiqueta QR / Código de Barras">
                <input
                  placeholder="Automático se vazio"
                  value={barcodeOrQr}
                  onChange={(e) => setBarcodeOrQr(e.target.value)}
                  className={inputCls}
                />
              </FormField>

              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-sm font-medium text-[#0B1E38] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isPatrimonial}
                    onChange={(e) => setIsPatrimonial(e.target.checked)}
                    className="h-4 w-4 accent-[#0099E5]"
                  />
                  Classificar como Bem Patrimonial Imobilizado (para cálculo de depreciação contábil)
                </label>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || name.trim().length < 2}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
              >
                {saving ? 'Salvando...' : 'Salvar Item'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Movimentação / Manutenção */}
      {movAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveMovement}
            className="w-full max-w-lg rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                Movimentar — {movAsset.code} · {movAsset.name}
              </h3>
              <button type="button" onClick={() => setMovAsset(null)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Tipo de Ocorrência" required>
                <select
                  value={movType}
                  onChange={(e) => setMovType(e.target.value as AssetMovementType)}
                  className={inputCls}
                >
                  {ASSET_MOVEMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ASSET_MOVEMENT_LABELS[t]}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Quantidade">
                <input
                  type="number"
                  min="1"
                  value={movQty}
                  onChange={(e) => setMovQty(e.target.value)}
                  className={inputCls}
                />
              </FormField>
              <FormField label="Local de Destino">
                <select
                  value={movToLocation}
                  onChange={(e) => setMovToLocation(e.target.value as StockLocation)}
                  className={inputCls}
                >
                  {STOCK_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {STOCK_LOCATION_LABELS[loc]}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Novo Estado">
                <select
                  value={movCondition}
                  onChange={(e) => setMovCondition(e.target.value as AssetCondition)}
                  className={inputCls}
                >
                  {ASSET_CONDITIONS.map((cond) => (
                    <option key={cond} value={cond}>
                      {ASSET_CONDITION_LABELS[cond]}
                    </option>
                  ))}
                </select>
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="Evento / Festa (se aplicável)">
                  <input
                    value={movEventTitle}
                    onChange={(e) => setMovEventTitle(e.target.value)}
                    className={inputCls}
                  />
                </FormField>
              </div>
              <div className="sm:col-span-2">
                <FormField label="Motivo / Detalhes" required>
                  <input
                    value={movReason}
                    onChange={(e) => setMovReason(e.target.value)}
                    className={inputCls}
                  />
                </FormField>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMovAsset(null)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingMov || movReason.trim().length < 2}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
              >
                {savingMov ? 'Registrando...' : 'Registrar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Etiqueta QR / Código de Barras */}
      {tagAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-[12px] border border-[#E2E8F0] bg-white p-5 text-center shadow-xl">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0099E5]">
              Etiqueta Patrimonial ZiNC Buffet
            </p>
            <h4 className="mt-1 text-base font-bold text-[#0B1E38]">{tagAsset.name}</h4>
            <div className="my-4 rounded-lg border-2 border-dashed border-[#CBD5E1] bg-[#F4F7FA] p-4">
              <p className="font-mono text-lg font-bold tracking-widest text-[#0B1E38]">
                {tagAsset.barcodeOrQr}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Código: {tagAsset.code} ·{' '}
                {STOCK_LOCATION_LABELS[tagAsset.location as StockLocation] ?? tagAsset.location}
              </p>
            </div>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg bg-[#0099E5] px-4 py-2 text-xs font-semibold text-white"
              >
                Imprimir Etiqueta
              </button>
              <button
                type="button"
                onClick={() => setTagAsset(null)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0B1E38]"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

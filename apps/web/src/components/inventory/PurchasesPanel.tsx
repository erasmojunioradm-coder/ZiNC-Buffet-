import { useCallback, useEffect, useState } from 'react';
import {
  PURCHASE_CLASSIFICATIONS,
  PURCHASE_CLASSIFICATION_LABELS,
  PURCHASE_STATUS_LABELS,
  STOCK_LOCATIONS,
  STOCK_LOCATION_LABELS,
  formatBRL,
  getSaoPauloDateKey,
  type GroupedShoppingListRow,
  type PurchaseClassification,
  type PurchaseStatus,
  type StockLocation,
} from '@zinc/shared';
import { FileCode2, Layers, PackageCheck, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError } from '../../lib/api';
import { FormField, SectionCard, Skeleton, StatCard, StatusBadge, useToast } from '../ui';
import type {
  InventoryOverviewResponse,
  PurchaseOrderRow,
  SimpleChartAccountOption,
  SimpleSupplierOption,
} from './types';

const inputCls =
  'min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

function badgeForPurchaseStatus(status: string): 'success' | 'warning' | 'info' | 'danger' | 'neutral' {
  if (status === 'recebido_total') return 'success';
  if (status === 'recebido_parcial') return 'warning';
  if (status === 'enviado') return 'info';
  if (status === 'cancelado') return 'danger';
  return 'neutral';
}

export function PurchasesPanel() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();
  const today = getSaoPauloDateKey();

  const canCreate = hasPermission('purchases:create');
  const canEdit = hasPermission('purchases:edit');

  const [loading, setLoading] = useState(true);
  const [subView, setSubView] = useState<'pedidos' | 'agrupada'>('pedidos');
  const [orders, setOrders] = useState<PurchaseOrderRow[]>([]);
  const [suppliers, setSuppliers] = useState<SimpleSupplierOption[]>([]);
  const [overview, setOverview] = useState<InventoryOverviewResponse | null>(null);
  const [expenseAccounts, setExpenseAccounts] = useState<SimpleChartAccountOption[]>([]);
  const [groupedData, setGroupedData] = useState<{
    selectedRequisitions: Array<{
      id: string;
      code: string;
      eventTitle: string;
      eventDate: string;
      guestCount: number;
    }>;
    items: GroupedShoppingListRow[];
    totalEstimatedCostCents: number;
  } | null>(null);

  // Novo Pedido de Compra
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [classification, setClassification] = useState<PurchaseClassification>('insumo_alimenticio');
  const [orderDate, setOrderDate] = useState(today);
  const [expectedDate, setExpectedDate] = useState(today);
  const [nfeNumber, setNfeNumber] = useState('');
  const [nfeKey, setNfeKey] = useState('');
  const [orderItems, setOrderItems] = useState<
    Array<{
      supplyItemId: string;
      itemName: string;
      classification: PurchaseClassification;
      purchaseUnit: string;
      conversionFactor: number;
      quantityOrdered: string;
      unitCostReais: string;
      storageLocation: StockLocation;
    }>
  >([]);
  const [savingOrder, setSavingOrder] = useState(false);

  // Importação XML NF-e
  const [xmlModalOpen, setXmlModalOpen] = useState(false);
  const [xmlContent, setXmlContent] = useState('');
  const [parsingXml, setParsingXml] = useState(false);

  // Recebimento Parcial / Total
  const [receiveOrder, setReceiveOrder] = useState<PurchaseOrderRow | null>(null);
  const [receivedDate, setReceivedDate] = useState(today);
  const [generatePayable, setGeneratePayable] = useState(true);
  const [chartAccountId, setChartAccountId] = useState('');
  const [installmentsCount, setInstallmentsCount] = useState('1');
  const [firstDueDate, setFirstDueDate] = useState(today);
  const [receiveLines, setReceiveLines] = useState<
    Record<
      string,
      {
        qtyReceived: string;
        lotNumber: string;
        expiryDate: string;
        storageLocation: StockLocation;
      }
    >
  >({});
  const [savingReceive, setSavingReceive] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [poRes, supRes, ovRes, grpRes, chartRes] = await Promise.all([
        apiFetch<{ items: PurchaseOrderRow[] }>('/api/v1/purchases'),
        apiFetch<SimpleSupplierOption[]>('/api/v1/suppliers').catch(() => []),
        hasPermission('inventory:view')
          ? apiFetch<InventoryOverviewResponse>('/api/v1/inventory/overview').catch(() => null)
          : Promise.resolve(null),
        apiFetch<{
          selectedRequisitions: Array<{
            id: string;
            code: string;
            eventTitle: string;
            eventDate: string;
            guestCount: number;
          }>;
          items: GroupedShoppingListRow[];
          totalEstimatedCostCents: number;
        }>('/api/v1/inventory/grouped-shopping-list'),
        hasPermission('finance:view')
          ? apiFetch<{ items: SimpleChartAccountOption[] }>('/api/v1/finance/chart-accounts?type=despesa')
              .then((r) => r.items)
              .catch(() => [])
          : Promise.resolve([]),
      ]);

      setOrders(poRes.items);
      setSuppliers(Array.isArray(supRes) ? supRes : []);
      setOverview(ovRes);
      setGroupedData(grpRes);
      setExpenseAccounts(Array.isArray(chartRes) ? chartRes : []);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao carregar compras.',
        tone: 'error',
      });
    }
  }, [hasPermission, showToast]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ items: PurchaseOrderRow[] }>('/api/v1/purchases'),
      apiFetch<SimpleSupplierOption[]>('/api/v1/suppliers').catch(() => []),
      hasPermission('inventory:view')
        ? apiFetch<InventoryOverviewResponse>('/api/v1/inventory/overview').catch(() => null)
        : Promise.resolve(null),
      apiFetch<{
        selectedRequisitions: Array<{
          id: string;
          code: string;
          eventTitle: string;
          eventDate: string;
          guestCount: number;
        }>;
        items: GroupedShoppingListRow[];
        totalEstimatedCostCents: number;
      }>('/api/v1/inventory/grouped-shopping-list'),
      hasPermission('finance:view')
        ? apiFetch<{ items: SimpleChartAccountOption[] }>('/api/v1/finance/chart-accounts?type=despesa')
            .then((r) => r.items)
            .catch(() => [])
        : Promise.resolve([]),
    ])
      .then(([poRes, supRes, ovRes, grpRes, chartRes]) => {
        if (!active) return;
        setOrders(poRes.items);
        setSuppliers(Array.isArray(supRes) ? supRes : []);
        setOverview(ovRes);
        setGroupedData(grpRes);
        setExpenseAccounts(Array.isArray(chartRes) ? chartRes : []);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title: err instanceof ApiClientError ? err.message : 'Erro ao carregar compras.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [hasPermission, showToast]);

  const openNewOrder = (prefilledItems?: typeof orderItems) => {
    const firstSupply = overview?.positions[0];
    setSupplierId(suppliers[0]?.id ?? '');
    setSupplierName(suppliers[0] ? suppliers[0].tradeName || suppliers[0].companyName : '');
    setClassification('insumo_alimenticio');
    setOrderDate(today);
    setExpectedDate(today);
    setNfeNumber('');
    setNfeKey('');
    setOrderItems(
      prefilledItems && prefilledItems.length > 0
        ? prefilledItems
        : [
            {
              supplyItemId: firstSupply?.supplyItemId ?? '',
              itemName: firstSupply?.name ?? 'Insumo de Buffet',
              classification: 'insumo_alimenticio',
              purchaseUnit: firstSupply?.purchaseUnit ?? 'kg',
              conversionFactor: firstSupply?.conversionFactor ?? 1,
              quantityOrdered: '1',
              unitCostReais: firstSupply ? (firstSupply.purchaseCostCents / 100).toFixed(2) : '10.00',
              storageLocation: (firstSupply?.storageLocation as StockLocation) || 'despensa_seca',
            },
          ],
    );
    setOrderModalOpen(true);
  };

  const handleCreateOrderFromGrouped = () => {
    if (!groupedData || groupedData.items.length === 0) return;
    const prefilled = groupedData.items
      .filter((it) => it.suggestedPurchaseUnits > 0)
      .map((it) => {
        const pos = overview?.positions.find((p) => p.supplyItemId === it.supplyItemId);
        return {
          supplyItemId: it.supplyItemId,
          itemName: it.supplyName,
          classification: 'insumo_alimenticio' as PurchaseClassification,
          purchaseUnit: it.purchaseUnit,
          conversionFactor: it.conversionFactor,
          quantityOrdered: String(it.suggestedPurchaseUnits),
          unitCostReais: ((pos?.purchaseCostCents ?? 0) / 100).toFixed(2),
          storageLocation: (pos?.storageLocation as StockLocation) || 'despensa_seca',
        };
      });
    openNewOrder(prefilled);
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (orderItems.length === 0) return;
    setSavingOrder(true);
    try {
      await apiFetch('/api/v1/purchases', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: supplierId || null,
          supplierName: supplierName || 'Fornecedor Buffet',
          classification,
          orderDate,
          expectedDate,
          nfeNumber,
          nfeKey,
          items: orderItems.map((it) => ({
            supplyItemId: it.supplyItemId || null,
            itemName: it.itemName,
            classification: it.classification,
            purchaseUnit: it.purchaseUnit,
            conversionFactor: it.conversionFactor,
            quantityOrdered: Math.max(0.001, Number(it.quantityOrdered.replace(',', '.')) || 1),
            unitCostCents: Math.max(0, Math.round(Number(it.unitCostReais.replace(',', '.')) * 100)),
            storageLocation: it.storageLocation,
          })),
        }),
      });
      showToast({ title: 'Pedido de compra criado com sucesso.', tone: 'success' });
      setOrderModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao criar pedido de compra.',
        tone: 'error',
      });
    } finally {
      setSavingOrder(false);
    }
  };

  const handleParseNfeXml = async (e: React.FormEvent) => {
    e.preventDefault();
    setParsingXml(true);
    try {
      const res = await apiFetch<{
        nfe: {
          nfeKey: string;
          nfeNumber: string;
          issueDate: string;
          matchedSupplierId: string | null;
          matchedSupplierName: string;
          items: Array<{
            name: string;
            purchaseUnit: string;
            quantity: number;
            unitCostCents: number;
            matchedSupplyId: string | null;
            matchedSupplyName: string | null;
            matchedConversionFactor: number;
            matchedStorageLocation: StockLocation;
          }>;
        };
      }>('/api/v1/purchases/parse-nfe-xml', {
        method: 'POST',
        body: JSON.stringify({ xmlContent }),
      });
      setXmlModalOpen(false);
      setSupplierId(res.nfe.matchedSupplierId ?? '');
      setSupplierName(res.nfe.matchedSupplierName);
      setClassification('insumo_alimenticio');
      setOrderDate(res.nfe.issueDate || today);
      setExpectedDate(today);
      setNfeNumber(res.nfe.nfeNumber);
      setNfeKey(res.nfe.nfeKey);
      setOrderItems(
        res.nfe.items.map((it) => ({
          supplyItemId: it.matchedSupplyId ?? '',
          itemName: it.matchedSupplyName || it.name,
          classification: 'insumo_alimenticio',
          purchaseUnit: it.purchaseUnit || 'un',
          conversionFactor: it.matchedConversionFactor || 1,
          quantityOrdered: String(it.quantity),
          unitCostReais: (it.unitCostCents / 100).toFixed(2),
          storageLocation: it.matchedStorageLocation || 'despensa_seca',
        })),
      );
      setOrderModalOpen(true);
      showToast({
        title: `NF-e ${res.nfe.nfeNumber} lida com ${res.nfe.items.length} item(ns). Revise e salve o pedido.`,
        tone: 'success',
      });
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Não foi possível ler o XML da NF-e.',
        tone: 'error',
      });
    } finally {
      setParsingXml(false);
    }
  };

  const openReceiveModal = (order: PurchaseOrderRow) => {
    const initial: typeof receiveLines = {};
    for (const item of order.items) {
      const pending = Math.max(
        0,
        Math.round((item.quantityOrdered - item.quantityReceived) * 1000) / 1000,
      );
      initial[item.id] = {
        qtyReceived: String(pending),
        lotNumber: `LOT-${order.code.replace('CMP-', '')}`,
        expiryDate: '',
        storageLocation: (item.storageLocation as StockLocation) || 'despensa_seca',
      };
    }
    setReceiveLines(initial);
    setReceivedDate(today);
    setFirstDueDate(today);
    setGeneratePayable(true);
    setChartAccountId(expenseAccounts[0]?.id ?? '');
    setInstallmentsCount(String(order.installmentsCount || 1));
    setReceiveOrder(order);
  };

  const handleConfirmReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveOrder) return;
    setSavingReceive(true);
    try {
      await apiFetch(`/api/v1/purchases/${receiveOrder.id}/receive`, {
        method: 'POST',
        body: JSON.stringify({
          receivedDate,
          generatePayable,
          chartAccountId: chartAccountId || null,
          installmentsCount: Math.max(1, Number(installmentsCount) || 1),
          firstDueDate,
          paymentMethod: receiveOrder.paymentMethod || 'boleto',
          items: receiveOrder.items.map((it) => {
            const line = receiveLines[it.id]!;
            return {
              purchaseItemId: it.id,
              quantityReceived: Math.max(0, Number(line.qtyReceived.replace(',', '.')) || 0),
              lotNumber: line.lotNumber,
              expiryDate: line.expiryDate,
              storageLocation: line.storageLocation,
            };
          }),
        }),
      });
      showToast({
        title: 'Recebimento registrado com entrada no estoque e integração financeira!',
        tone: 'success',
      });
      setReceiveOrder(null);
      await loadAll();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao receber pedido.',
        tone: 'error',
      });
    } finally {
      setSavingReceive(false);
    }
  };

  if (loading) return <Skeleton className="h-64" />;

  const pendingOrdersCount = orders.filter(
    (o) => o.status === 'enviado' || o.status === 'recebido_parcial',
  ).length;
  const openOrdersValue = orders
    .filter((o) => o.status !== 'cancelado' && o.status !== 'recebido_total')
    .reduce((acc, o) => acc + o.totalCents, 0);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          label="Pedidos em Aberto / Parciais"
          value={String(pendingOrdersCount)}
          helper={`${formatBRL(openOrdersValue)} previstos`}
          tone="primary"
        />
        <StatCard
          label="Necessidade Lista Agrupada"
          value={formatBRL(groupedData?.totalEstimatedCostCents ?? 0)}
          helper={`${groupedData?.items.length ?? 0} insumos p/ eventos e mínimo`}
          tone="amber"
        />
        <StatCard
          label="Pedidos Concluídos"
          value={String(orders.filter((o) => o.status === 'recebido_total').length)}
          helper="Integrados ao estoque e contas a pagar"
          tone="success"
        />
      </div>

      <SectionCard
        title="Compras, Recebimento com NF-e e Lista Agrupada"
        description="Gere pedidos a partir da lista de compras agrupada entre eventos, importe XML de NF-e e receba parcial ou totalmente integrando ao Contas a Pagar."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-0.5">
              <button
                type="button"
                onClick={() => setSubView('pedidos')}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold ${
                  subView === 'pedidos' ? 'bg-white text-[#0B1E38] shadow-xs' : 'text-[#64748B]'
                }`}
              >
                <ShoppingCart className="mr-1 inline h-3.5 w-3.5" />
                Pedidos de Compra ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setSubView('agrupada')}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold ${
                  subView === 'agrupada' ? 'bg-white text-[#0B1E38] shadow-xs' : 'text-[#64748B]'
                }`}
              >
                <Layers className="mr-1 inline h-3.5 w-3.5" />
                Lista Agrupada ({groupedData?.items.length ?? 0})
              </button>
            </div>
            {canCreate && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setXmlContent('');
                    setXmlModalOpen(true);
                  }}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA]"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  Importar XML NF-e
                </button>
                <button
                  type="button"
                  onClick={() => openNewOrder()}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Novo Pedido de Compra
                </button>
              </>
            )}
          </div>
        }
      >
        {subView === 'pedidos' ? (
          orders.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              Nenhum pedido de compra cadastrado ainda. Use "Novo Pedido de Compra", "Importar XML NF-e" ou gere pela "Lista Agrupada".
            </p>
          ) : (
            <div className="space-y-2.5">
              {orders.map((po) => (
                <div
                  key={po.id}
                  className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#0B1E38] dark:text-slate-100">
                          {po.code} · {po.supplierName}
                        </span>
                        <StatusBadge
                          variant={badgeForPurchaseStatus(po.status)}
                          label={PURCHASE_STATUS_LABELS[po.status as PurchaseStatus] ?? po.status}
                        />
                        <span className="text-xs text-[#64748B]">
                          {PURCHASE_CLASSIFICATION_LABELS[
                            po.classification as PurchaseClassification
                          ] ?? po.classification}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        Data: {po.orderDate} · Total:{' '}
                        <strong className="tabular-nums text-[#0B1E38]">
                          {formatBRL(po.totalCents)}
                        </strong>
                        {po.nfeNumber ? ` · NF-e ${po.nfeNumber}` : ''}
                        {po.financeEntryId ? ' · Conta a pagar gerada' : ''}
                      </p>
                    </div>
                    {canEdit && po.status !== 'recebido_total' && po.status !== 'cancelado' && (
                      <button
                        type="button"
                        onClick={() => openReceiveModal(po)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#059669]"
                      >
                        <PackageCheck className="h-3.5 w-3.5" />
                        Receber (Parcial / Total)
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                    {po.items.map((it) => (
                      <div key={it.id} className="rounded-lg bg-[#F4F7FA] px-2.5 py-1.5 text-xs">
                        <p className="font-semibold text-[#0B1E38]">{it.itemName}</p>
                        <p className="tabular-nums text-[#64748B]">
                          Pedido: {it.quantityOrdered} {it.purchaseUnit} · Recebido:{' '}
                          {it.quantityReceived} {it.purchaseUnit} · {formatBRL(it.unitCostCents)}/
                          {it.purchaseUnit}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F4F7FA] p-3 text-xs">
              <div>
                <p className="font-bold text-[#0B1E38]">
                  Eventos considerados: {groupedData?.selectedRequisitions.length ?? 0} requisição(ões) aberta(s)/reservada(s) + reposição de estoque mínimo
                </p>
                <p className="text-[#64748B]">
                  Memória de cálculo transparente: soma as necessidades dos eventos, desconta estoque livre e reservas já vinculadas.
                </p>
              </div>
              {canCreate && groupedData && groupedData.items.length > 0 && (
                <button
                  type="button"
                  onClick={handleCreateOrderFromGrouped}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0099E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Gerar Pedido com Itens Faltantes
                </button>
              )}
            </div>

            {!groupedData || groupedData.items.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                O estoque livre atual atende todas as requisições abertas e os níveis mínimos configurados.
              </p>
            ) : (
              <div className="space-y-2">
                {groupedData.items.map((row) => (
                  <div key={row.supplyItemId} className="rounded-xl border border-[#E2E8F0] p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#0B1E38]">
                        {row.supplyCode ? `${row.supplyCode} · ` : ''}
                        {row.supplyName}
                      </span>
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          variant={row.suggestedPurchaseUnits > 0 ? 'warning' : 'success'}
                          label={
                            row.suggestedPurchaseUnits > 0
                              ? `Comprar ${row.suggestedPurchaseUnits} ${row.purchaseUnit}`
                              : 'Estoque suficiente'
                          }
                        />
                        {row.estimatedPurchaseCostCents > 0 && (
                          <span className="font-bold tabular-nums text-[#0B1E38]">
                            {formatBRL(row.estimatedPurchaseCostCents)}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 text-[#64748B]">{row.memoryText}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {/* Modal Novo Pedido */}
      {orderModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveOrder}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1E38]">Novo Pedido de Compra</h3>
              <button
                type="button"
                onClick={() => setOrderModalOpen(false)}
                className="p-1 text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="Fornecedor Cadastrado">
                <select
                  value={supplierId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSupplierId(id);
                    const found = suppliers.find((s) => s.id === id);
                    if (found) setSupplierName(found.tradeName || found.companyName);
                  }}
                  className={inputCls}
                >
                  <option value="">Outro / informar nome</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.tradeName || s.companyName}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Nome do Fornecedor" required>
                <input
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  className={inputCls}
                />
              </FormField>
              <FormField label="Classificação">
                <select
                  value={classification}
                  onChange={(e) => setClassification(e.target.value as PurchaseClassification)}
                  className={inputCls}
                >
                  {PURCHASE_CLASSIFICATIONS.map((c) => (
                    <option key={c} value={c}>
                      {PURCHASE_CLASSIFICATION_LABELS[c]}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Data do Pedido" required>
                <input
                  type="date"
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                  className={inputCls}
                />
              </FormField>
              <FormField label="Previsão Entrega">
                <input
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  className={inputCls}
                />
              </FormField>
              <FormField label="Número NF-e (opcional)">
                <input
                  value={nfeNumber}
                  onChange={(e) => setNfeNumber(e.target.value)}
                  className={inputCls}
                />
              </FormField>
            </div>

            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0B1E38]">Itens do Pedido</span>
                <button
                  type="button"
                  onClick={() => {
                    const first = overview?.positions[0];
                    setOrderItems((prev) => [
                      ...prev,
                      {
                        supplyItemId: first?.supplyItemId ?? '',
                        itemName: first?.name ?? 'Novo item',
                        classification,
                        purchaseUnit: first?.purchaseUnit ?? 'un',
                        conversionFactor: first?.conversionFactor ?? 1,
                        quantityOrdered: '1',
                        unitCostReais: first ? (first.purchaseCostCents / 100).toFixed(2) : '0.00',
                        storageLocation:
                          (first?.storageLocation as StockLocation) || 'despensa_seca',
                      },
                    ]);
                  }}
                  className="text-xs font-semibold text-[#0099E5] hover:underline"
                >
                  + Adicionar item
                </button>
              </div>
              {orderItems.map((it, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-[#E2E8F0] p-2.5 sm:grid-cols-12"
                >
                  <select
                    value={it.supplyItemId}
                    onChange={(e) => {
                      const id = e.target.value;
                      const found = overview?.positions.find((p) => p.supplyItemId === id);
                      setOrderItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? {
                                ...row,
                                supplyItemId: id,
                                itemName: found ? found.name : row.itemName,
                                purchaseUnit: found ? found.purchaseUnit : row.purchaseUnit,
                                conversionFactor: found
                                  ? found.conversionFactor
                                  : row.conversionFactor,
                                unitCostReais: found
                                  ? (found.purchaseCostCents / 100).toFixed(2)
                                  : row.unitCostReais,
                                storageLocation:
                                  (found?.storageLocation as StockLocation) || row.storageLocation,
                              }
                            : row,
                        ),
                      );
                    }}
                    className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs sm:col-span-4"
                  >
                    <option value="">Item avulso / Patrimônio</option>
                    {overview?.positions.map((p) => (
                      <option key={p.supplyItemId} value={p.supplyItemId}>
                        {p.name} ({p.purchaseUnit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={it.itemName}
                    onChange={(e) =>
                      setOrderItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, itemName: e.target.value } : row)),
                      )
                    }
                    className="h-9 rounded-lg border border-[#CBD5E1] px-2 text-xs sm:col-span-3"
                  />
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={it.quantityOrdered}
                    onChange={(e) =>
                      setOrderItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, quantityOrdered: e.target.value } : row,
                        ),
                      )
                    }
                    className="h-9 rounded-lg border border-[#CBD5E1] px-2 text-right text-xs tabular-nums sm:col-span-2"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={it.unitCostReais}
                    onChange={(e) =>
                      setOrderItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, unitCostReais: e.target.value } : row,
                        ),
                      )
                    }
                    className="h-9 rounded-lg border border-[#CBD5E1] px-2 text-right text-xs tabular-nums sm:col-span-2"
                  />
                  <button
                    type="button"
                    onClick={() => setOrderItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="flex h-9 items-center justify-center text-[#64748B] hover:text-[#EF4444]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOrderModalOpen(false)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingOrder || orderItems.length === 0}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8]"
              >
                {savingOrder ? 'Salvando...' : 'Salvar Pedido'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Importar XML NF-e */}
      {xmlModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleParseNfeXml}
            className="w-full max-w-xl rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl"
          >
            <div className="mb-3 flex items-center justify-between border-b border-[#E2E8F0] pb-2">
              <h3 className="text-base font-bold text-[#0B1E38]">Importar XML de NF-e</h3>
              <button type="button" onClick={() => setXmlModalOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-2 text-xs text-[#64748B]">
              Selecione um arquivo .xml da NF-e ou cole o conteúdo abaixo. O sistema valida contra XXE, identifica fornecedor/EAN e preenche o pedido automaticamente.
            </p>
            <input
              type="file"
              accept=".xml,text/xml,application/xml"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                file.text().then((txt) => setXmlContent(txt));
              }}
              className="mb-2 block w-full text-xs text-[#0B1E38]"
            />
            <textarea
              rows={6}
              value={xmlContent}
              onChange={(e) => setXmlContent(e.target.value)}
              placeholder="<nfeProc>...</nfeProc>"
              className="w-full rounded-lg border border-[#CBD5E1] p-2.5 font-mono text-xs text-[#0B1E38]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setXmlModalOpen(false)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={parsingXml || xmlContent.trim().length < 20}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8]"
              >
                {parsingXml ? 'Processando...' : 'Ler NF-e e Preencher'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Recebimento Parcial / Total */}
      {receiveOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmReceive}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38]">
                  Receber Pedido {receiveOrder.code} — {receiveOrder.supplierName}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Informe a quantidade recebida agora (recebimento parcial ou total), lote, validade e geração financeira.
                </p>
              </div>
              <button type="button" onClick={() => setReceiveOrder(null)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="Data Recebimento" required>
                <input
                  type="date"
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                  className={inputCls}
                />
              </FormField>
              <FormField label="Parcelas (Contas a Pagar)">
                <input
                  type="number"
                  min="1"
                  max="24"
                  value={installmentsCount}
                  onChange={(e) => setInstallmentsCount(e.target.value)}
                  className={inputCls}
                />
              </FormField>
              <FormField label="1º Vencimento">
                <input
                  type="date"
                  value={firstDueDate}
                  onChange={(e) => setFirstDueDate(e.target.value)}
                  className={inputCls}
                />
              </FormField>
            </div>

            <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#0B1E38]">
              <input
                type="checkbox"
                checked={generatePayable}
                onChange={(e) => setGeneratePayable(e.target.checked)}
                className="h-4 w-4 accent-[#0099E5]"
              />
              Gerar conta a pagar automaticamente no Financeiro pelo valor recebido
            </label>

            {generatePayable && expenseAccounts.length > 0 && (
              <div className="mt-2">
                <FormField label="Categoria do Plano de Contas (opcional — automático pela classificação)">
                  <select
                    value={chartAccountId}
                    onChange={(e) => setChartAccountId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Automática pela classificação do pedido</option>
                    {expenseAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.code} · {acc.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
            )}

            <div className="mt-3 space-y-2.5">
              {receiveOrder.items.map((it) => {
                const line = receiveLines[it.id]!;
                const pending = Math.max(0, it.quantityOrdered - it.quantityReceived);
                return (
                  <div key={it.id} className="rounded-lg border border-[#E2E8F0] p-3 text-xs">
                    <p className="font-bold text-[#0B1E38]">
                      {it.itemName} (Pendente: {pending} {it.purchaseUnit})
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <FormField label={`Qtd. recebida (${it.purchaseUnit})`}>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          max={String(pending)}
                          value={line.qtyReceived}
                          onChange={(e) =>
                            setReceiveLines((prev) => ({
                              ...prev,
                              [it.id]: { ...line, qtyReceived: e.target.value },
                            }))
                          }
                          className={inputCls}
                        />
                      </FormField>
                      <FormField label="Lote">
                        <input
                          value={line.lotNumber}
                          onChange={(e) =>
                            setReceiveLines((prev) => ({
                              ...prev,
                              [it.id]: { ...line, lotNumber: e.target.value },
                            }))
                          }
                          className={inputCls}
                        />
                      </FormField>
                      <FormField label="Validade">
                        <input
                          type="date"
                          value={line.expiryDate}
                          onChange={(e) =>
                            setReceiveLines((prev) => ({
                              ...prev,
                              [it.id]: { ...line, expiryDate: e.target.value },
                            }))
                          }
                          className={inputCls}
                        />
                      </FormField>
                      <FormField label="Local">
                        <select
                          value={line.storageLocation}
                          onChange={(e) =>
                            setReceiveLines((prev) => ({
                              ...prev,
                              [it.id]: { ...line, storageLocation: e.target.value as StockLocation },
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

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReceiveOrder(null)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingReceive}
                className="min-h-[38px] rounded-lg bg-[#10B981] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#059669]"
              >
                {savingReceive ? 'Confirmando...' : 'Confirmar Recebimento'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

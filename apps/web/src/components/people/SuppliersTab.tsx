import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CLIENT_TYPES,
  SUPPLIER_CATEGORIES,
  formatCpfOrCnpj,
  isValidCNPJ,
  isValidCPF,
  onlyDigits,
  type ClientPersonType,
} from '@zinc/shared';
import {
  FileSpreadsheet,
  Package,
  Paperclip,
  Plus,
  Search,
  Star,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError, lookupCep } from '../../lib/api';
import { AttachmentManager } from '../attachments/AttachmentManager';
import { SpreadsheetImportModal } from '../import/SpreadsheetImportModal';
import {
  ConfirmDialog,
  DataTable,
  FormField,
  InlineHelp,
  MoneyInput,
  SectionCard,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
  useToast,
  type DataTableColumn,
} from '../ui';

interface SupplierItemInput {
  name: string;
  unit: string;
  referencePriceCents: number;
}

interface SupplierRecord {
  id: string;
  personType: ClientPersonType;
  companyName: string;
  tradeName: string;
  document: string;
  stateRegistration: string;
  contactName: string;
  email: string;
  phone: string;
  whatsapp: string;
  zipCode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  categories: string[];
  paymentTerms: string;
  rating: number;
  suppliedItems: SupplierItemInput[];
  notes: string;
  active: boolean;
  attachmentsCount: number;
  createdAt: string;
}

const EMPTY_ITEM = (): SupplierItemInput => ({
  name: '',
  unit: 'kg',
  referencePriceCents: 0,
});

export function SuppliersTab() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('purchases:create');
  const canEdit = hasPermission('purchases:edit');
  const canDelete = hasPermission('purchases:delete');

  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [importOpen, setImportOpen] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [selected, setSelected] = useState<SupplierRecord | null>(null);
  const [detailTab, setDetailTab] = useState('dados');

  // Form fields
  const [personType, setPersonType] = useState<ClientPersonType>('PJ');
  const [companyName, setCompanyName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [document, setDocument] = useState('');
  const [stateRegistration, setStateRegistration] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [zipCode, setZipCode] = useState('');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [stateUf, setStateUf] = useState('');
  const [categories, setCategories] = useState<string[]>(['Hortifrúti']);
  const [paymentTerms, setPaymentTerms] = useState('28 dias no boleto');
  const [rating, setRating] = useState(5);
  const [suppliedItems, setSuppliedItems] = useState<SupplierItemInput[]>([EMPTY_ITEM()]);
  const [notes, setNotes] = useState('');
  const [activeFlag, setActiveFlag] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SupplierRecord | null>(null);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<SupplierRecord[]>('/api/v1/suppliers');
      setSuppliers(data);
      setSelected((prev) => (prev ? data.find((s) => s.id === prev.id) ?? null : null));
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao carregar fornecedores.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    apiFetch<SupplierRecord[]>('/api/v1/suppliers')
      .then((data) => {
        if (active) setSuppliers(data);
      })
      .catch((err) => {
        if (active) {
          showToast({
            title: err instanceof ApiClientError ? err.message : 'Erro ao carregar fornecedores.',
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

  const populateForm = (supplier: SupplierRecord | null) => {
    setSelected(supplier);
    if (!supplier) {
      setPersonType('PJ');
      setCompanyName('');
      setTradeName('');
      setDocument('');
      setStateRegistration('');
      setContactName('');
      setEmail('');
      setPhone('');
      setWhatsapp('');
      setZipCode('');
      setStreet('');
      setNumber('');
      setComplement('');
      setNeighborhood('');
      setCity('');
      setStateUf('');
      setCategories(['Hortifrúti']);
      setPaymentTerms('28 dias no boleto');
      setRating(5);
      setSuppliedItems([EMPTY_ITEM()]);
      setNotes('');
      setActiveFlag(true);
      setDetailTab('dados');
      return;
    }
    setPersonType(supplier.personType);
    setCompanyName(supplier.companyName);
    setTradeName(supplier.tradeName);
    setDocument(supplier.document ? formatCpfOrCnpj(supplier.document) : '');
    setStateRegistration(supplier.stateRegistration);
    setContactName(supplier.contactName);
    setEmail(supplier.email);
    setPhone(supplier.phone);
    setWhatsapp(supplier.whatsapp);
    setZipCode(supplier.zipCode);
    setStreet(supplier.street);
    setNumber(supplier.number);
    setComplement(supplier.complement);
    setNeighborhood(supplier.neighborhood);
    setCity(supplier.city);
    setStateUf(supplier.state);
    setCategories(supplier.categories.length > 0 ? supplier.categories : ['Outros']);
    setPaymentTerms(supplier.paymentTerms);
    setRating(supplier.rating);
    setSuppliedItems(
      supplier.suppliedItems.length > 0
        ? supplier.suppliedItems.map((i) => ({
            name: i.name,
            unit: i.unit || 'un',
            referencePriceCents: i.referencePriceCents ?? 0,
          }))
        : [EMPTY_ITEM()],
    );
    setNotes(supplier.notes);
    setActiveFlag(supplier.active);
  };

  const openNew = () => {
    populateForm(null);
    setEditorOpen(true);
  };

  const openEdit = (supplier: SupplierRecord, tab = 'dados') => {
    populateForm(supplier);
    setDetailTab(tab);
    setEditorOpen(true);
  };

  const docError = useMemo(() => {
    const digits = onlyDigits(document);
    if (!digits) return '';
    if (personType === 'PF' && !isValidCPF(digits)) return 'CPF inválido.';
    if (personType === 'PJ' && !isValidCNPJ(digits)) return 'CNPJ inválido.';
    return '';
  }, [personType, document]);

  const handleCepLookup = async () => {
    const digits = onlyDigits(zipCode);
    if (digits.length !== 8) {
      showToast({ title: 'Informe um CEP com 8 dígitos.', tone: 'warning' });
      return;
    }
    setCepLoading(true);
    try {
      const res = await lookupCep(digits);
      if (!res) {
        showToast({ title: 'CEP não localizado. Preencha manualmente.', tone: 'info' });
        return;
      }
      setStreet(res.street || street);
      setNeighborhood(res.neighborhood || neighborhood);
      setCity(res.city || city);
      setStateUf(res.state || stateUf);
    } finally {
      setCepLoading(false);
    }
  };

  const toggleCategory = (cat: string) => {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (docError) {
      showToast({ title: docError, tone: 'error' });
      return;
    }
    if (categories.length === 0) {
      showToast({
        title: 'Selecione ao menos uma categoria para o fornecedor.',
        tone: 'error',
      });
      return;
    }

    const cleanedItems = suppliedItems
      .map((i) => ({ ...i, name: i.name.trim() }))
      .filter((i) => i.name.length > 0);

    setSaving(true);
    try {
      const payload = {
        personType,
        companyName,
        tradeName,
        document: onlyDigits(document),
        stateRegistration,
        contactName,
        email,
        phone,
        whatsapp,
        zipCode: onlyDigits(zipCode),
        street,
        number,
        complement,
        neighborhood,
        city,
        state: stateUf.toUpperCase().slice(0, 2),
        categories,
        paymentTerms,
        rating,
        suppliedItems: cleanedItems,
        notes,
        active: activeFlag,
      };

      let saved: SupplierRecord;
      if (selected) {
        saved = await apiFetch(`/api/v1/suppliers/${selected.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Fornecedor atualizado com sucesso.', tone: 'success' });
      } else {
        saved = await apiFetch('/api/v1/suppliers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Fornecedor cadastrado com sucesso.', tone: 'success' });
      }
      await loadSuppliers();
      populateForm(saved);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar fornecedor.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/v1/suppliers/${deleteTarget.id}`, { method: 'DELETE' });
      showToast({ title: 'Fornecedor inativado.', tone: 'success' });
      if (selected?.id === deleteTarget.id) {
        setEditorOpen(false);
        setSelected(null);
      }
      await loadSuppliers();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao inativar fornecedor.',
        tone: 'error',
      });
    } finally {
      setDeleteTarget(null);
    }
  };

  const stats = useMemo(() => {
    const activeCount = suppliers.filter((s) => s.active).length;
    const avgRating =
      suppliers.length > 0
        ? (suppliers.reduce((sum, s) => sum + s.rating, 0) / suppliers.length).toFixed(1)
        : '5,0';
    const itemsTotal = suppliers.reduce((sum, s) => sum + s.suppliedItems.length, 0);
    return { activeCount, avgRating: avgRating.replace('.', ','), itemsTotal };
  }, [suppliers]);

  const columns: DataTableColumn<SupplierRecord>[] = [
    {
      key: 'companyName',
      header: 'Fornecedor / Parceiro',
      sortable: true,
      sortValue: (s) => s.companyName.toLowerCase(),
      csvValue: (s) => s.companyName,
      render: (s) => (
        <div className="min-w-[180px]">
          <button
            type="button"
            onClick={() => openEdit(s, 'dados')}
            className="text-left font-semibold text-[#0B1E38] hover:text-[#0099E5] dark:text-slate-100 dark:hover:text-[#00D2FF]"
          >
            {s.tradeName || s.companyName}
          </button>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {s.companyName}
            {s.document ? ` · ${formatCpfOrCnpj(s.document)}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'categories',
      header: 'Categorias e Insumos',
      csvValue: (s) => s.categories.join(', '),
      render: (s) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800 dark:text-slate-200">
            {s.categories.join(', ')}
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            {s.suppliedItems.length > 0
              ? s.suppliedItems
                  .slice(0, 3)
                  .map((i) => i.name)
                  .join(', ') + (s.suppliedItems.length > 3 ? '...' : '')
              : 'Sem insumos vinculados'}
          </p>
        </div>
      ),
    },
    {
      key: 'paymentTerms',
      header: 'Pagamento e Contato',
      csvValue: (s) => `${s.paymentTerms} · ${s.whatsapp || s.phone}`,
      render: (s) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800 dark:text-slate-200">{s.paymentTerms}</p>
          <p className="text-slate-500 dark:text-slate-400">
            {s.contactName ? `${s.contactName} · ` : ''}
            {s.whatsapp || s.phone || s.email || 'Sem contato'}
          </p>
        </div>
      ),
    },
    {
      key: 'rating',
      header: 'Avaliação',
      align: 'center',
      sortable: true,
      sortValue: (s) => s.rating,
      csvValue: (s) => `${s.rating}/5`,
      render: (s) => (
        <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-[#F59E0B]">
          <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
          <span>{s.rating}/5</span>
        </span>
      ),
    },
    {
      key: 'active',
      header: 'Status',
      sortable: true,
      sortValue: (s) => (s.active ? 1 : 0),
      csvValue: (s) => (s.active ? 'Ativo' : 'Inativo'),
      render: (s) => (
        <StatusBadge
          label={s.active ? 'Ativo' : 'Inativo'}
          variant={s.active ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (s) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => openEdit(s, 'anexos')}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            title="Documentos e anexos"
          >
            <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{s.attachmentsCount}</span>
          </button>
          <button
            type="button"
            onClick={() => openEdit(s, 'dados')}
            className="min-h-[32px] rounded-lg bg-[#0099E5]/10 px-3 py-1 text-xs font-semibold text-[#0099E5] hover:bg-[#0099E5]/20 dark:text-[#00D2FF]"
          >
            Abrir
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <InlineHelp text="Cadastro completo de fornecedores do ZiNC Buffet (hortifrúti, açougue, bebidas, descartáveis, doces terceirizados e parceiros)." />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          label="Fornecedores ativos"
          value={String(stats.activeCount)}
          helper={`De ${suppliers.length} cadastrado(s)`}
          icon={Store}
        />
        <StatCard
          label="Avaliação média"
          value={`${stats.avgRating} / 5`}
          helper="Qualidade de entrega e prazo"
          icon={Star}
          tone="success"
        />
        <StatCard
          label="Insumos mapeados"
          value={String(stats.itemsTotal)}
          helper="Itens vinculados aos fornecedores"
          icon={Package}
          tone="primary"
        />
      </div>

      <SectionCard
        title="Fornecedores e Parceiros"
        description="Gerencie dados fiscais, categorias, condições de pagamento, nota de avaliação e catálogo de insumos fornecidos."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(canCreate || canEdit) && (
              <>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                  <span>Importar CSV / Excel</span>
                </button>
                <button
                  type="button"
                  onClick={openNew}
                  className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#007AB8]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Novo fornecedor</span>
                </button>
              </>
            )}
          </div>
        }
      >
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full rounded-[10px]" />
            <Skeleton className="h-64 w-full rounded-[10px]" />
          </div>
        ) : (
          <DataTable
            rows={suppliers}
            columns={columns}
            rowKey={(s) => s.id}
            searchPlaceholder="Buscar fornecedor, CNPJ/CPF, contato ou insumo..."
            searchPredicate={(s, q) => {
              const digits = onlyDigits(q);
              return (
                s.companyName.toLowerCase().includes(q) ||
                s.tradeName.toLowerCase().includes(q) ||
                s.contactName.toLowerCase().includes(q) ||
                s.categories.some((c) => c.toLowerCase().includes(q)) ||
                s.suppliedItems.some((i) => i.name.toLowerCase().includes(q)) ||
                (digits.length > 0 && s.document.includes(digits))
              );
            }}
            filterLabel="Categoria"
            filterOptions={SUPPLIER_CATEGORIES.slice(0, 6).map((cat) => ({
              value: cat,
              label: cat,
            }))}
            filterPredicate={(s, cat) => s.categories.includes(cat)}
            csvFilename="fornecedores-zinc-buffet.csv"
            emptyTitle="Nenhum fornecedor cadastrado"
            emptyDescription="Cadastre seus fornecedores de hortifrúti, açougue, bebidas, descartáveis e doces."
            emptyActionLabel={canCreate || canEdit ? 'Cadastrar fornecedor' : undefined}
            onEmptyAction={canCreate || canEdit ? openNew : undefined}
          />
        )}
      </SectionCard>

      {editorOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B1E38]/65 p-3 sm:p-6 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={selected ? selected.companyName : 'Novo fornecedor'}
        >
          <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                  {selected ? selected.tradeName || selected.companyName : 'Novo Fornecedor'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Dados fiscais, condições de pagamento, avaliação e insumos fornecidos ao ZiNC Buffet.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selected && canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selected)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-[#EF4444] hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Inativar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  aria-label="Fechar janela"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F4F7FA] hover:text-[#0B1E38] dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <Tabs
                activeId={detailTab}
                onChange={setDetailTab}
                items={[
                  {
                    id: 'dados',
                    label: 'Dados, Categorias e Insumos',
                    content: (
                      <form onSubmit={handleSave} className="space-y-5">
                        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                          <FormField label="Tipo" htmlFor="sup-type">
                            <div className="grid grid-cols-2 gap-2">
                              {CLIENT_TYPES.map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => setPersonType(t)}
                                  className={`min-h-[38px] rounded-lg border px-3 text-sm font-semibold ${
                                    personType === t
                                      ? 'border-[#0099E5] bg-[#0099E5]/10 text-[#0B1E38] dark:bg-sky-950/50 dark:text-[#00D2FF]'
                                      : 'border-[#CBD5E1] bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                                  }`}
                                >
                                  {t}
                                </button>
                              ))}
                            </div>
                          </FormField>

                          <FormField label="Avaliação (1 a 5)" htmlFor="sup-rating">
                            <div className="flex min-h-[38px] items-center gap-2 rounded-lg border border-[#CBD5E1] px-3 dark:border-slate-700">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() => setRating(star)}
                                  aria-label={`Nota ${star}`}
                                  className="p-0.5"
                                >
                                  <Star
                                    className={`h-4 w-4 ${
                                      star <= rating
                                        ? 'fill-[#F59E0B] text-[#F59E0B]'
                                        : 'text-slate-300 dark:text-slate-700'
                                    }`}
                                  />
                                </button>
                              ))}
                              <span className="ml-auto text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                                {rating}/5
                              </span>
                            </div>
                          </FormField>

                          <FormField label="Status" htmlFor="sup-active">
                            <select
                              id="sup-active"
                              value={activeFlag ? 'true' : 'false'}
                              onChange={(e) => setActiveFlag(e.target.value === 'true')}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              <option value="true">Ativo</option>
                              <option value="false">Inativo</option>
                            </select>
                          </FormField>
                        </div>

                        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                          <FormField
                            label={personType === 'PJ' ? 'Razão social *' : 'Nome completo *'}
                            htmlFor="sup-name"
                          >
                            <input
                              id="sup-name"
                              required
                              type="text"
                              value={companyName}
                              onChange={(e) => setCompanyName(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="Nome fantasia" htmlFor="sup-trade">
                            <input
                              id="sup-trade"
                              type="text"
                              value={tradeName}
                              onChange={(e) => setTradeName(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField
                            label={personType === 'PJ' ? 'CNPJ' : 'CPF'}
                            htmlFor="sup-doc"
                            error={docError}
                          >
                            <input
                              id="sup-doc"
                              type="text"
                              value={document}
                              onChange={(e) => setDocument(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 font-mono text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="Inscrição Estadual / RG" htmlFor="sup-ie">
                            <input
                              id="sup-ie"
                              type="text"
                              value={stateRegistration}
                              onChange={(e) => setStateRegistration(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="Pessoa de contato / Vendedor" htmlFor="sup-contact">
                            <input
                              id="sup-contact"
                              type="text"
                              value={contactName}
                              onChange={(e) => setContactName(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="Condições de pagamento" htmlFor="sup-payterms">
                            <input
                              id="sup-payterms"
                              type="text"
                              value={paymentTerms}
                              onChange={(e) => setPaymentTerms(e.target.value)}
                              placeholder="Ex.: 28 dias boleto, Pix na entrega..."
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="Telefone" htmlFor="sup-phone">
                            <input
                              id="sup-phone"
                              type="text"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="WhatsApp" htmlFor="sup-whatsapp">
                            <input
                              id="sup-whatsapp"
                              type="text"
                              value={whatsapp}
                              onChange={(e) => setWhatsapp(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="E-mail" htmlFor="sup-email">
                            <input
                              id="sup-email"
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>
                        </div>

                        {/* Categorias */}
                        <div className="space-y-2">
                          <label className="block text-sm font-semibold text-[#0B1E38] dark:text-slate-200">
                            Categorias atendidas *
                          </label>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {SUPPLIER_CATEGORIES.map((cat) => {
                              const checked = categories.includes(cat);
                              return (
                                <label
                                  key={cat}
                                  className={`flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                                    checked
                                      ? 'border-[#0099E5] bg-[#0099E5]/10 text-[#0B1E38] dark:bg-sky-950/40 dark:text-[#00D2FF]'
                                      : 'border-[#E2E8F0] bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleCategory(cat)}
                                    className="h-4 w-4 accent-[#0099E5]"
                                  />
                                  <span>{cat}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        {/* Endereço */}
                        <div className="grid grid-cols-1 gap-3 rounded-[10px] border border-[#E2E8F0] p-4 sm:grid-cols-12 dark:border-slate-800">
                          <div className="sm:col-span-12">
                            <p className="text-xs font-bold text-[#0B1E38] dark:text-slate-300">
                              Endereço
                            </p>
                          </div>
                          <div className="sm:col-span-3 flex gap-1.5">
                            <input
                              type="text"
                              value={zipCode}
                              onChange={(e) => setZipCode(e.target.value)}
                              placeholder="CEP"
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={handleCepLookup}
                              disabled={cepLoading}
                              className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              title="Buscar CEP"
                            >
                              <Search className="h-4 w-4" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={street}
                            onChange={(e) => setStreet(e.target.value)}
                            placeholder="Rua / Avenida"
                            className="sm:col-span-6 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          <input
                            type="text"
                            value={number}
                            onChange={(e) => setNumber(e.target.value)}
                            placeholder="Nº"
                            className="sm:col-span-3 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          <input
                            type="text"
                            value={complement}
                            onChange={(e) => setComplement(e.target.value)}
                            placeholder="Complemento"
                            className="sm:col-span-3 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          <input
                            type="text"
                            value={neighborhood}
                            onChange={(e) => setNeighborhood(e.target.value)}
                            placeholder="Bairro"
                            className="sm:col-span-4 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          <input
                            type="text"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="Cidade"
                            className="sm:col-span-3 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          <input
                            type="text"
                            maxLength={2}
                            value={stateUf}
                            onChange={(e) => setStateUf(e.target.value.toUpperCase())}
                            placeholder="UF"
                            className="sm:col-span-2 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm uppercase text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </div>

                        {/* Insumos fornecidos */}
                        <div className="space-y-3 rounded-[10px] border border-[#E2E8F0] p-4 dark:border-slate-800">
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                              Insumos e serviços fornecidos
                            </h4>
                            <button
                              type="button"
                              onClick={() =>
                                setSuppliedItems((prev) => [...prev, EMPTY_ITEM()])
                              }
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <Plus className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                              <span>Adicionar insumo</span>
                            </button>
                          </div>

                          <div className="space-y-2">
                            {suppliedItems.map((item, idx) => (
                              <div
                                key={idx}
                                className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center"
                              >
                                <input
                                  type="text"
                                  value={item.name}
                                  onChange={(e) =>
                                    setSuppliedItems((prev) =>
                                      prev.map((it, i) =>
                                        i === idx ? { ...it, name: e.target.value } : it,
                                      ),
                                    )
                                  }
                                  placeholder="Ex.: Filé mignon limpo, Refrigerante 2L, Guardanapo..."
                                  className="sm:col-span-6 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                />
                                <input
                                  type="text"
                                  value={item.unit}
                                  onChange={(e) =>
                                    setSuppliedItems((prev) =>
                                      prev.map((it, i) =>
                                        i === idx ? { ...it, unit: e.target.value } : it,
                                      ),
                                    )
                                  }
                                  placeholder="Unidade (kg, cx, un)"
                                  className="sm:col-span-2 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                />
                                <div className="sm:col-span-3">
                                  <MoneyInput
                                    valueCents={item.referencePriceCents}
                                    onChangeCents={(cents) =>
                                      setSuppliedItems((prev) =>
                                        prev.map((it, i) =>
                                          i === idx
                                            ? { ...it, referencePriceCents: cents }
                                            : it,
                                        ),
                                      )
                                    }
                                    ariaLabel="Preço de referência"
                                  />
                                </div>
                                <div className="sm:col-span-1 flex justify-end">
                                  {suppliedItems.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSuppliedItems((prev) =>
                                          prev.filter((_, i) => i !== idx),
                                        )
                                      }
                                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#EF4444]"
                                      title="Remover insumo"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <FormField label="Observações" htmlFor="sup-notes">
                          <textarea
                            id="sup-notes"
                            rows={2}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Dias de entrega, pedido mínimo, chave Pix para pagamento..."
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        {(selected ? canEdit : canCreate) && (
                          <div className="flex justify-end border-t border-[#E2E8F0] pt-4 dark:border-slate-800">
                            <button
                              type="submit"
                              disabled={saving}
                              className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white shadow-xs hover:bg-[#007AB8] disabled:opacity-60"
                            >
                              {saving
                                ? 'Salvando...'
                                : selected
                                  ? 'Salvar alterações do fornecedor'
                                  : 'Cadastrar fornecedor'}
                            </button>
                          </div>
                        )}
                      </form>
                    ),
                  },
                  ...(selected
                    ? [
                        {
                          id: 'anexos',
                          label: `Documentos e Anexos (${selected.attachmentsCount})`,
                          content: (
                            <AttachmentManager
                              entityType="Supplier"
                              entityId={selected.id}
                              canCreate={canEdit || canCreate}
                              canDelete={canEdit || canDelete}
                              onChanged={() => {
                                apiFetch<SupplierRecord[]>('/api/v1/suppliers')
                                  .then((list) => setSuppliers(list))
                                  .catch(() => {});
                              }}
                            />
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </div>
          </div>
        </div>
      )}

      <SpreadsheetImportModal
        open={importOpen}
        kind="suppliers"
        onClose={() => setImportOpen(false)}
        onImported={loadSuppliers}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Inativar fornecedor?"
        description={`O fornecedor "${deleteTarget?.companyName}" será inativado logicamente mantendo o histórico.`}
        confirmLabel="Inativar fornecedor"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import {
  PIX_KEY_TYPES,
  TAX_REGIMES,
  formatCNPJ,
  formatCPF,
  isValidCNPJ,
  isValidCPF,
  onlyDigits,
} from '@zinc/shared';
import { AlertTriangle, Building2, Mail, Save, Search } from 'lucide-react';
import {
  FormField,
  ImageCropperField,
  InlineHelp,
  SectionCard,
  Skeleton,
  useToast,
} from '../ui';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, lookupCep } from '../../lib/api';

interface CompanyRecord {
  id: string;
  tradeName: string;
  legalName: string;
  cnpj: string;
  stateRegistration: string;
  municipalRegistration: string;
  taxRegime: (typeof TAX_REGIMES)[number];
  cnae: string;
  zipCode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  instagram: string;
  logoDataUrl: string;
  legalResponsibleName: string;
  legalResponsibleCpf: string;
  legalResponsibleRole: string;
  openingHours: string;
  pixKeyType: (typeof PIX_KEY_TYPES)[number];
  pixKey: string;
  pixReceiverName: string;
  pixCity: string;
  bankName: string;
  bankBranch: string;
  bankAccount: string;
  bankAccountType: string;
  defaultReceiptText: string;
  defaultContractText: string;
}

interface RecoverySettings {
  emailRecoveryEnabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpFrom: string;
  appPublicUrl: string;
}

export function CompanySettingsTab() {
  const { user, refreshAuth } = usePermissions();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [initialFiscal, setInitialFiscal] = useState({
    cnpj: '',
    legalName: '',
    taxRegime: '',
  });
  const [confirmSensitiveChanges, setConfirmSensitiveChanges] = useState(false);
  const [form, setForm] = useState<CompanyRecord | null>(null);
  const [recovery, setRecovery] = useState<RecoverySettings>({
    emailRecoveryEnabled: false,
    smtpHost: '',
    smtpPort: 587,
    smtpFrom: '',
    appPublicUrl: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<CompanyRecord>('/api/v1/company'),
      apiFetch<{ recovery: RecoverySettings }>('/api/v1/admin/settings').catch(() => null),
    ])
      .then(([company, settings]) => {
        if (!active) return;
        setForm({
          ...company,
          cnpj: formatCNPJ(company.cnpj),
          legalResponsibleCpf: formatCPF(company.legalResponsibleCpf),
        });
        setInitialFiscal({
          cnpj: onlyDigits(company.cnpj),
          legalName: company.legalName,
          taxRegime: company.taxRegime,
        });
        if (settings?.recovery) {
          setRecovery(settings.recovery);
        }
      })
      .catch((err) => {
        showToast({ title: err instanceof Error ? err.message : 'Erro ao carregar empresa.', tone: 'error' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  if (loading || !form) {
    return (
      <SectionCard>
        <div className="space-y-4">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </SectionCard>
    );
  }

  const sensitiveChanged =
    onlyDigits(form.cnpj) !== initialFiscal.cnpj ||
    form.legalName.trim() !== initialFiscal.legalName ||
    form.taxRegime !== initialFiscal.taxRegime;

  const updateField = <K extends keyof CompanyRecord>(key: K, val: CompanyRecord[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const handleLookupCep = async () => {
    setCepLoading(true);
    const result = await lookupCep(form.zipCode);
    setCepLoading(false);
    if (!result) {
      showToast({ title: 'Sem resposta do ViaCEP. Preencha o endereço manualmente.', tone: 'info' });
      return;
    }
    setForm((prev) =>
      prev
        ? {
            ...prev,
            street: result.street,
            neighborhood: result.neighborhood,
            city: result.city,
            state: result.state,
          }
        : prev,
    );
    showToast({ title: 'Endereço preenchido pelo CEP!', tone: 'success' });
  };

  const handleSaveCompany = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidCNPJ(form.cnpj)) {
      showToast({ title: 'CNPJ inválido. Confira os 14 dígitos.', tone: 'error' });
      return;
    }
    if (!isValidCPF(form.legalResponsibleCpf)) {
      showToast({ title: 'CPF do responsável legal inválido.', tone: 'error' });
      return;
    }
    if (sensitiveChanged && !user?.isOwner) {
      showToast({ title: 'Somente o Dono pode alterar CNPJ, razão social ou regime tributário.', tone: 'error' });
      return;
    }
    if (sensitiveChanged && !confirmSensitiveChanges) {
      showToast({ title: 'Marque a confirmação do Dono para salvar a alteração fiscal sensível.', tone: 'error' });
      return;
    }

    setSaving(true);
    try {
      const updated = await apiFetch<CompanyRecord>('/api/v1/company', {
        method: 'PUT',
        body: JSON.stringify({
          ...form,
          confirmSensitiveChanges,
        }),
      });
      setForm({
        ...updated,
        cnpj: formatCNPJ(updated.cnpj),
        legalResponsibleCpf: formatCPF(updated.legalResponsibleCpf),
      });
      setInitialFiscal({
        cnpj: onlyDigits(updated.cnpj),
        legalName: updated.legalName,
        taxRegime: updated.taxRegime,
      });
      setConfirmSensitiveChanges(false);
      await refreshAuth();
      showToast({ title: 'Dados do ZiNC Buffet salvos e registrados na auditoria!', tone: 'success' });
    } catch (err) {
      showToast({ title: err instanceof Error ? err.message : 'Erro ao salvar empresa.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await apiFetch('/api/v1/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(recovery),
      });
      showToast({ title: 'Configurações de recuperação salvas!', tone: 'success' });
    } catch (err) {
      showToast({ title: err instanceof Error ? err.message : 'Erro ao salvar configurações.', tone: 'error' });
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      <InlineHelp text="Este cadastro representa exclusivamente o ZiNC Buffet. Os dados preenchidos aqui alimentam contratos, propostas em PDF, recibos e cobranças Pix." />

      <form onSubmit={handleSaveCompany} className="space-y-6">
        <SectionCard
          title="Identificação fiscal e logotipo"
          description="Dados oficiais e identidade visual da empresa única desta instalação."
        >
          <div className="space-y-6">
            <ImageCropperField
              label="Logotipo oficial do ZiNC Buffet"
              helperText="Utilizado no topo do sistema, contratos e propostas comerciais."
              value={form.logoDataUrl}
              onChange={(url: string) => updateField('logoDataUrl', url)}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField label="Nome fantasia" htmlFor="emp-trade" required>
                <input
                  id="emp-trade"
                  type="text"
                  required
                  value={form.tradeName}
                  onChange={(e) => updateField('tradeName', e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>

              <FormField label="Razão social" htmlFor="emp-legal" required>
                <input
                  id="emp-legal"
                  type="text"
                  required
                  value={form.legalName}
                  onChange={(e) => updateField('legalName', e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>

              <FormField label="CNPJ" htmlFor="emp-cnpj" required>
                <input
                  id="emp-cnpj"
                  type="text"
                  required
                  value={form.cnpj}
                  onChange={(e) => updateField('cnpj', e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-mono dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>

              <FormField label="Regime tributário" htmlFor="emp-tax">
                <select
                  id="emp-tax"
                  value={form.taxRegime}
                  onChange={(e) =>
                    updateField('taxRegime', e.target.value as (typeof TAX_REGIMES)[number])
                  }
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                >
                  {TAX_REGIMES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Inscrição Estadual" htmlFor="emp-ie">
                <input
                  id="emp-ie"
                  type="text"
                  value={form.stateRegistration}
                  onChange={(e) => updateField('stateRegistration', e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>

              <FormField label="Inscrição Municipal" htmlFor="emp-im">
                <input
                  id="emp-im"
                  type="text"
                  value={form.municipalRegistration}
                  onChange={(e) => updateField('municipalRegistration', e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>

              <FormField label="CNAE (opcional)" htmlFor="emp-cnae">
                <input
                  id="emp-cnae"
                  type="text"
                  value={form.cnae}
                  onChange={(e) => updateField('cnae', e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>

              <FormField label="Horário de funcionamento" htmlFor="emp-hours">
                <input
                  id="emp-hours"
                  type="text"
                  value={form.openingHours}
                  onChange={(e) => updateField('openingHours', e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>
            </div>

            {sensitiveChanged && (
              <div className="rounded-2xl border border-amber-400 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/50 space-y-2">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-bold">
                    Alteração sensível detectada (CNPJ, razão social ou regime tributário)
                  </span>
                </div>
                {user?.isOwner ? (
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-amber-950 dark:text-amber-100">
                    <input
                      type="checkbox"
                      checked={confirmSensitiveChanges}
                      onChange={(e) => setConfirmSensitiveChanges(e.target.checked)}
                      className="h-4 w-4 accent-amber-600"
                    />
                    <span>
                      Confirmo como Dono a alteração destes dados fiscais e estou ciente do registro na auditoria.
                    </span>
                  </label>
                ) : (
                  <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                    Apenas a conta do Dono pode confirmar alterações de CNPJ, razão social ou regime tributário.
                  </p>
                )}
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="Endereço e canais de contato"
          description="Busca automática de CEP quando conectado ou preenchimento manual completo offline."
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="CEP" htmlFor="emp-cep">
              <div className="flex gap-2">
                <input
                  id="emp-cep"
                  type="text"
                  value={form.zipCode}
                  onChange={(e) => updateField('zipCode', e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-mono dark:border-stone-700 dark:bg-stone-950"
                />
                <button
                  type="button"
                  onClick={handleLookupCep}
                  disabled={cepLoading}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-stone-300 bg-stone-50 px-3 text-xs font-semibold hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900"
                >
                  <Search className="h-4 w-4 text-amber-600" />
                  <span>{cepLoading ? '...' : 'CEP'}</span>
                </button>
              </div>
            </FormField>

            <FormField label="Rua / Avenida" htmlFor="emp-street">
              <input
                id="emp-street"
                type="text"
                value={form.street}
                onChange={(e) => updateField('street', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Número" htmlFor="emp-number">
              <input
                id="emp-number"
                type="text"
                value={form.number}
                onChange={(e) => updateField('number', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Complemento" htmlFor="emp-comp">
              <input
                id="emp-comp"
                type="text"
                value={form.complement}
                onChange={(e) => updateField('complement', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Bairro" htmlFor="emp-neigh">
              <input
                id="emp-neigh"
                type="text"
                value={form.neighborhood}
                onChange={(e) => updateField('neighborhood', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Cidade" htmlFor="emp-city">
              <input
                id="emp-city"
                type="text"
                value={form.city}
                onChange={(e) => updateField('city', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="UF" htmlFor="emp-state">
              <input
                id="emp-state"
                type="text"
                maxLength={2}
                value={form.state}
                onChange={(e) => updateField('state', e.target.value.toUpperCase())}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm uppercase dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Telefone" htmlFor="emp-phone">
              <input
                id="emp-phone"
                type="text"
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="WhatsApp" htmlFor="emp-whats">
              <input
                id="emp-whats"
                type="text"
                value={form.whatsapp}
                onChange={(e) => updateField('whatsapp', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="E-mail" htmlFor="emp-email">
              <input
                id="emp-email"
                type="email"
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Site" htmlFor="emp-site">
              <input
                id="emp-site"
                type="text"
                value={form.website}
                onChange={(e) => updateField('website', e.target.value)}
                placeholder="https://..."
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Instagram" htmlFor="emp-insta">
              <input
                id="emp-insta"
                type="text"
                value={form.instagram}
                onChange={(e) => updateField('instagram', e.target.value)}
                placeholder="@zincbuffet"
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>
          </div>
        </SectionCard>

        <SectionCard
          title="Responsável legal, Pix padrão e dados bancários"
          description="Utilizados na assinatura de contratos e na geração de cobranças Pix."
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="Responsável legal" htmlFor="emp-resp-name" required>
              <input
                id="emp-resp-name"
                type="text"
                required
                value={form.legalResponsibleName}
                onChange={(e) => updateField('legalResponsibleName', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="CPF do responsável" htmlFor="emp-resp-cpf" required>
              <input
                id="emp-resp-cpf"
                type="text"
                required
                value={form.legalResponsibleCpf}
                onChange={(e) => updateField('legalResponsibleCpf', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-mono dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Cargo do responsável" htmlFor="emp-resp-role">
              <input
                id="emp-resp-role"
                type="text"
                value={form.legalResponsibleRole}
                onChange={(e) => updateField('legalResponsibleRole', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Tipo de chave Pix" htmlFor="emp-pix-type">
              <select
                id="emp-pix-type"
                value={form.pixKeyType}
                onChange={(e) =>
                  updateField('pixKeyType', e.target.value as (typeof PIX_KEY_TYPES)[number])
                }
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              >
                <option value="cnpj">CNPJ</option>
                <option value="cpf">CPF</option>
                <option value="email">E-mail</option>
                <option value="phone">Telefone</option>
                <option value="random">Chave aleatória</option>
              </select>
            </FormField>

            <FormField label="Chave Pix padrão" htmlFor="emp-pix-key">
              <input
                id="emp-pix-key"
                type="text"
                value={form.pixKey}
                onChange={(e) => updateField('pixKey', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Nome do recebedor Pix" htmlFor="emp-pix-rec">
              <input
                id="emp-pix-rec"
                type="text"
                value={form.pixReceiverName}
                onChange={(e) => updateField('pixReceiverName', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Cidade Pix" htmlFor="emp-pix-city">
              <input
                id="emp-pix-city"
                type="text"
                value={form.pixCity}
                onChange={(e) => updateField('pixCity', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Banco (opcional)" htmlFor="emp-bank-name">
              <input
                id="emp-bank-name"
                type="text"
                value={form.bankName}
                onChange={(e) => updateField('bankName', e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Agência e Conta (opcional)" htmlFor="emp-bank-acc">
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="emp-bank-acc"
                  type="text"
                  placeholder="Agência"
                  value={form.bankBranch}
                  onChange={(e) => updateField('bankBranch', e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
                <input
                  type="text"
                  placeholder="Conta"
                  aria-label="Número da conta bancária"
                  value={form.bankAccount}
                  onChange={(e) => updateField('bankAccount', e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </div>
            </FormField>
          </div>
        </SectionCard>

        <SectionCard
          title="Textos padrão de recibos e contratos de eventos"
          description="Observações padrão sugeridas ao gerar novos documentos do Buffet."
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <FormField label="Texto padrão de recibos" htmlFor="emp-rec-txt">
              <textarea
                id="emp-rec-txt"
                rows={4}
                value={form.defaultReceiptText}
                onChange={(e) => updateField('defaultReceiptText', e.target.value)}
                placeholder="Ex.: Recebemos referente a sinal/parcela de prestação de serviços de buffet..."
                className="w-full rounded-xl border border-stone-300 bg-white p-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>

            <FormField label="Texto padrão de rodapé de contratos" htmlFor="emp-cont-txt">
              <textarea
                id="emp-cont-txt"
                rows={4}
                value={form.defaultContractText}
                onChange={(e) => updateField('defaultContractText', e.target.value)}
                placeholder="Ex.: Observações gerais sobre horários do salão, confirmação de convidados e foro..."
                className="w-full rounded-xl border border-stone-300 bg-white p-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
              />
            </FormField>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-semibold text-stone-950 shadow-xs hover:bg-amber-400 disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Salvando dados...' : 'Salvar dados da empresa'}</span>
            </button>
          </div>
        </SectionCard>
      </form>

      {/* Configuração opcional de recuperação de senha por e-mail */}
      <SectionCard
        title="Recuperação de senha por e-mail (opcional)"
        description="Quando desativado (modo offline), toda recuperação é feita com validação do Dono por código de uso único."
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-stone-800 dark:text-stone-200">
            <input
              type="checkbox"
              checked={recovery.emailRecoveryEnabled}
              onChange={(e) =>
                setRecovery((prev) => ({ ...prev, emailRecoveryEnabled: e.target.checked }))
              }
              className="h-4 w-4 accent-amber-500"
            />
            <span>Habilitar fluxo de recuperação por link de e-mail (quando SMTP estiver ativo)</span>
          </label>

          {recovery.emailRecoveryEnabled && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label="Servidor SMTP" htmlFor="smtp-host">
                <input
                  id="smtp-host"
                  type="text"
                  value={recovery.smtpHost}
                  onChange={(e) =>
                    setRecovery((prev) => ({ ...prev, smtpHost: e.target.value }))
                  }
                  placeholder="smtp.seudominio.com.br"
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>
              <FormField label="E-mail remetente" htmlFor="smtp-from">
                <input
                  id="smtp-from"
                  type="email"
                  value={recovery.smtpFrom}
                  onChange={(e) =>
                    setRecovery((prev) => ({ ...prev, smtpFrom: e.target.value }))
                  }
                  placeholder="nao-responda@zincbuffet.com.br"
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>
              <FormField label="URL pública (opcional)" htmlFor="smtp-url">
                <input
                  id="smtp-url"
                  type="text"
                  value={recovery.appPublicUrl}
                  onChange={(e) =>
                    setRecovery((prev) => ({ ...prev, appPublicUrl: e.target.value }))
                  }
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <span className="inline-flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              Modo atual:{' '}
              <strong>
                {recovery.emailRecoveryEnabled ? 'Link por e-mail habilitado' : 'Offline via Dono'}
              </strong>
            </span>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
            >
              <Mail className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>{savingSettings ? 'Salvando...' : 'Salvar parâmetros'}</span>
            </button>
          </div>
        </form>
      </SectionCard>
    </div>
  );
}

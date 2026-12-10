import { useState, type FormEvent } from 'react';
import {
  PIX_KEY_TYPES,
  TAX_REGIMES,
  formatCNPJ,
  formatCPF,
  isValidCNPJ,
  isValidCPF,
} from '@zinc/shared';
import { Building2, CheckCircle2, Search, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import {
  FormField,
  ImageCropperField,
  InlineHelp,
  SectionCard,
  Stepper,
  useToast,
} from '../components/ui';
import { usePermissions, type AuthUser, type CompanySummary } from '../context/PermissionsContext';
import { apiFetch, lookupCep } from '../lib/api';

interface InitialSetupResponse {
  company: CompanySummary;
  user: AuthUser;
}

export function FirstSetupWizardPage() {
  const { setAuthenticatedSession } = usePermissions();
  const { showToast } = useToast();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Passo 1: Conta do Dono
  const [ownerName, setOwnerName] = useState('');
  const [ownerCpf, setOwnerCpf] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerPasswordConfirm, setOwnerPasswordConfirm] = useState('');

  // Passo 2: Dados do ZiNC Buffet
  const [tradeName, setTradeName] = useState('ZiNC Buffet');
  const [legalName, setLegalName] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [stateRegistration, setStateRegistration] = useState('');
  const [municipalRegistration, setMunicipalRegistration] = useState('');
  const [taxRegime, setTaxRegime] = useState<(typeof TAX_REGIMES)[number]>('Simples Nacional');
  const [cnae, setCnae] = useState('5620-1/02');
  const [zipCode, setZipCode] = useState('');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [companyEmail, setCompanyEmail] = useState('');
  const [openingHours, setOpeningHours] = useState('Terça a Domingo, 09h às 23h');
  const [legalResponsibleName, setLegalResponsibleName] = useState('');
  const [legalResponsibleCpf, setLegalResponsibleCpf] = useState('');
  const [legalResponsibleRole, setLegalResponsibleRole] = useState('Proprietário');
  const [pixKeyType, setPixKeyType] = useState<(typeof PIX_KEY_TYPES)[number]>('cnpj');
  const [pixKey, setPixKey] = useState('');
  const [pixCity, setPixCity] = useState('');
  const [logoDataUrl, setLogoDataUrl] = useState('');

  const isDevOrPreview =
    import.meta.env.DEV ||
    (typeof window !== 'undefined' &&
      !window.zincDesktop &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname.endsWith('.run.app')));

  const handleFillTestData = () => {
    setOwnerName('Maria Clara Silva (Teste)');
    setOwnerCpf('529.982.247-25');
    setOwnerEmail('dono@zincbuffet.local');
    setOwnerPhone('(11) 98765-4321');
    setOwnerPassword('ZincBuffet@2026');
    setOwnerPasswordConfirm('ZincBuffet@2026');

    setTradeName('ZiNC Buffet');
    setLegalName('ZiNC Buffet Eventos e Gastronomia Ltda');
    setCnpj('11.222.333/0001-81');
    setStateRegistration('110.042.490.114');
    setMunicipalRegistration('4589120-3');
    setTaxRegime('Simples Nacional');
    setCnae('5620-1/02');
    setZipCode('01310-100');
    setStreet('Avenida Paulista');
    setNumber('1578');
    setComplement('Espaço Jardins');
    setNeighborhood('Bela Vista');
    setCity('São Paulo');
    setState('SP');
    setPhone('(11) 3456-7890');
    setWhatsapp('(11) 98765-4321');
    setCompanyEmail('contato@zincbuffet.local');
    setOpeningHours('Terça a Domingo, 09h às 23h');
    setLegalResponsibleName('Maria Clara Silva');
    setLegalResponsibleCpf('529.982.247-25');
    setLegalResponsibleRole('Proprietária');
    setPixKeyType('cnpj');
    setPixKey('11.222.333/0001-81');
    setPixCity('São Paulo');

    setErrorMsg(null);
    showToast({
      title: 'Dados de teste preenchidos! Avance até o passo 3 para concluir.',
      tone: 'success',
    });
  };

  const handleLookupCep = async () => {
    setCepLoading(true);
    const result = await lookupCep(zipCode);
    setCepLoading(false);
    if (!result) {
      showToast({
        title: 'Não foi possível consultar o CEP online. Preencha o endereço manualmente.',
        tone: 'info',
      });
      return;
    }
    setStreet(result.street);
    setNeighborhood(result.neighborhood);
    setCity(result.city);
    setState(result.state);
    if (!pixCity) setPixCity(result.city);
    showToast({ title: 'Endereço preenchido pelo CEP!', tone: 'success' });
  };

  const validateStep1 = (): boolean => {
    if (ownerName.trim().length < 2) {
      setErrorMsg('Informe o nome completo do Dono.');
      return false;
    }
    if (!isValidCPF(ownerCpf)) {
      setErrorMsg('Informe um CPF válido para o Dono.');
      return false;
    }
    if (!ownerEmail.includes('@')) {
      setErrorMsg('Informe um e-mail válido para acesso.');
      return false;
    }
    if (ownerPassword.length < 8) {
      setErrorMsg('A senha deve ter pelo menos 8 caracteres.');
      return false;
    }
    if (ownerPassword !== ownerPasswordConfirm) {
      setErrorMsg('A confirmação de senha não confere.');
      return false;
    }
    setErrorMsg(null);
    if (!legalResponsibleName) setLegalResponsibleName(ownerName);
    if (!legalResponsibleCpf) setLegalResponsibleCpf(ownerCpf);
    return true;
  };

  const validateStep2 = (): boolean => {
    if (tradeName.trim().length < 2 || legalName.trim().length < 2) {
      setErrorMsg('Informe o nome fantasia e a razão social do ZiNC Buffet.');
      return false;
    }
    if (!isValidCNPJ(cnpj)) {
      setErrorMsg('Informe um CNPJ válido.');
      return false;
    }
    if (!legalResponsibleName.trim() || !isValidCPF(legalResponsibleCpf)) {
      setErrorMsg('Informe o nome e um CPF válido do responsável legal.');
      return false;
    }
    setErrorMsg(null);
    return true;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateStep1() || !validateStep2()) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const response = await apiFetch<InitialSetupResponse>('/api/v1/setup/initial', {
        method: 'POST',
        body: JSON.stringify({
          owner: {
            name: ownerName.trim(),
            cpf: ownerCpf,
            email: ownerEmail.trim().toLowerCase(),
            phone: ownerPhone.trim(),
            password: ownerPassword,
          },
          company: {
            tradeName: tradeName.trim(),
            legalName: legalName.trim(),
            cnpj,
            stateRegistration: stateRegistration.trim(),
            municipalRegistration: municipalRegistration.trim(),
            taxRegime,
            cnae: cnae.trim(),
            zipCode,
            street: street.trim(),
            number: number.trim(),
            complement: complement.trim(),
            neighborhood: neighborhood.trim(),
            city: city.trim(),
            state: state.trim().toUpperCase(),
            phone: phone.trim(),
            whatsapp: whatsapp.trim(),
            email: companyEmail.trim(),
            openingHours: openingHours.trim(),
            logoDataUrl,
            legalResponsibleName: legalResponsibleName.trim(),
            legalResponsibleCpf,
            legalResponsibleRole: legalResponsibleRole.trim() || 'Proprietário',
            pixKeyType,
            pixKey: pixKey.trim(),
            pixReceiverName: tradeName.trim() || 'ZiNC Buffet',
            pixCity: pixCity.trim() || city.trim(),
          },
        }),
      });

      showToast({ title: 'ZiNC Buffet configurado com sucesso! Bem-vindo(a)!', tone: 'success' });
      setAuthenticatedSession(response.user, response.company);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível concluir a configuração inicial.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 px-4 py-8 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/5 p-6 dark:border-amber-900/60">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-xl font-extrabold text-stone-950 shadow-sm">
              Z
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Assistente de Primeira Configuração
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-stone-950 dark:text-stone-50">
                Bem-vindo ao ZiNC Buffet ERP
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isDevOrPreview && (
              <button
                type="button"
                onClick={handleFillTestData}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-stone-950 shadow-xs hover:bg-amber-400 whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Preencher dados de teste (1 clique)</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/80 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:bg-stone-900 dark:text-stone-300">
              <ShieldCheck className="h-4 w-4 text-amber-600" aria-hidden="true" />
              Instalação exclusiva da empresa
            </span>
          </div>
        </header>

        <SectionCard>
          <Stepper
            steps={[
              { id: 'owner', title: 'Conta do Dono', subtitle: 'Acesso principal e senha' },
              { id: 'company', title: 'Dados do ZiNC Buffet', subtitle: 'CNPJ, endereço, Pix e logo' },
              { id: 'review', title: 'Revisão e confirmação', subtitle: 'Conferência final' },
            ]}
            currentIndex={step}
          />
        </SectionCard>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {step === 0 && (
            <SectionCard
              title="1. Conta do Dono (Proprietário)"
              description="Esta conta terá acesso total ao sistema, aprovação de alterações fiscais e gestão de usuários."
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Nome completo" htmlFor="owner-name" required>
                  <input
                    id="owner-name"
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Ex.: Maria Clara Silva"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                  />
                </FormField>

                <FormField label="CPF do Dono" htmlFor="owner-cpf" required>
                  <input
                    id="owner-cpf"
                    type="text"
                    value={ownerCpf}
                    onChange={(e) => setOwnerCpf(e.target.value)}
                    placeholder="000.000.000-00"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-mono dark:border-stone-700 dark:bg-stone-950"
                  />
                </FormField>

                <FormField label="E-mail de login" htmlFor="owner-email" required>
                  <input
                    id="owner-email"
                    type="email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="dono@zincbuffet.com.br"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                  />
                </FormField>

                <FormField label="Telefone / WhatsApp" htmlFor="owner-phone">
                  <input
                    id="owner-phone"
                    type="text"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                  />
                </FormField>

                <FormField
                  label="Senha (mínimo 8 caracteres)"
                  htmlFor="owner-pass"
                  required
                >
                  <input
                    id="owner-pass"
                    type="password"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Crie uma senha forte"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                  />
                </FormField>

                <FormField
                  label="Confirmar senha"
                  htmlFor="owner-pass-confirm"
                  required
                >
                  <input
                    id="owner-pass-confirm"
                    type="password"
                    value={ownerPasswordConfirm}
                    onChange={(e) => setOwnerPasswordConfirm(e.target.value)}
                    placeholder="Repita a senha"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                  />
                </FormField>
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (validateStep1()) setStep(1);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-stone-950 shadow-xs hover:bg-amber-400"
                >
                  <span>Avançar para Dados do Buffet</span>
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </SectionCard>
          )}

          {step === 1 && (
            <SectionCard
              title="2. Cadastro completo do ZiNC Buffet"
              description="Estes dados aparecem nas propostas comerciais, contratos de eventos, recibos e cobranças Pix."
            >
              <div className="space-y-6">
                <ImageCropperField
                  label="Logotipo do ZiNC Buffet (opcional)"
                  helperText="Você pode enviar agora ou depois em Administração > Dados da Empresa."
                  value={logoDataUrl}
                  onChange={setLogoDataUrl}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <FormField label="Nome fantasia" htmlFor="comp-trade" required>
                    <input
                      id="comp-trade"
                      type="text"
                      value={tradeName}
                      onChange={(e) => setTradeName(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                    />
                  </FormField>

                  <FormField label="Razão social" htmlFor="comp-legal" required>
                    <input
                      id="comp-legal"
                      type="text"
                      value={legalName}
                      onChange={(e) => setLegalName(e.target.value)}
                      placeholder="ZiNC Buffet Eventos Ltda"
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                    />
                  </FormField>

                  <FormField label="CNPJ" htmlFor="comp-cnpj" required>
                    <input
                      id="comp-cnpj"
                      type="text"
                      value={cnpj}
                      onChange={(e) => setCnpj(e.target.value)}
                      placeholder="00.000.000/0001-00"
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-mono dark:border-stone-700 dark:bg-stone-950"
                    />
                  </FormField>

                  <FormField label="Regime tributário" htmlFor="comp-tax">
                    <select
                      id="comp-tax"
                      value={taxRegime}
                      onChange={(e) =>
                        setTaxRegime(e.target.value as (typeof TAX_REGIMES)[number])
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

                  <FormField label="Inscrição Estadual" htmlFor="comp-ie">
                    <input
                      id="comp-ie"
                      type="text"
                      value={stateRegistration}
                      onChange={(e) => setStateRegistration(e.target.value)}
                      placeholder="Opcional / Isento"
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                    />
                  </FormField>

                  <FormField label="Inscrição Municipal" htmlFor="comp-im">
                    <input
                      id="comp-im"
                      type="text"
                      value={municipalRegistration}
                      onChange={(e) => setMunicipalRegistration(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                    />
                  </FormField>

                  <FormField label="CNAE principal (opcional)" htmlFor="comp-cnae">
                    <input
                      id="comp-cnae"
                      type="text"
                      value={cnae}
                      onChange={(e) => setCnae(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                    />
                  </FormField>

                  <FormField label="Telefone comercial" htmlFor="comp-phone">
                    <input
                      id="comp-phone"
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                    />
                  </FormField>

                  <FormField label="WhatsApp do Buffet" htmlFor="comp-whatsapp">
                    <input
                      id="comp-whatsapp"
                      type="text"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                    />
                  </FormField>
                </div>

                <div className="border-t border-stone-200 pt-5 dark:border-stone-800 space-y-4">
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Endereço (com busca de CEP ou preenchimento manual offline)
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <FormField label="CEP" htmlFor="comp-cep">
                      <div className="flex gap-2">
                        <input
                          id="comp-cep"
                          type="text"
                          value={zipCode}
                          onChange={(e) => setZipCode(e.target.value)}
                          placeholder="00000-000"
                          className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-mono dark:border-stone-700 dark:bg-stone-950"
                        />
                        <button
                          type="button"
                          onClick={handleLookupCep}
                          disabled={cepLoading}
                          title="Buscar CEP online"
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-stone-300 bg-stone-50 px-3 text-xs font-semibold hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900"
                        >
                          <Search className="h-4 w-4 text-amber-600" />
                          <span>{cepLoading ? '...' : 'CEP'}</span>
                        </button>
                      </div>
                    </FormField>

                    <FormField label="Rua / Avenida" htmlFor="comp-street">
                      <input
                        id="comp-street"
                        type="text"
                        value={street}
                        onChange={(e) => setStreet(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>

                    <FormField label="Número" htmlFor="comp-num">
                      <input
                        id="comp-num"
                        type="text"
                        value={number}
                        onChange={(e) => setNumber(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>

                    <FormField label="Complemento" htmlFor="comp-comp">
                      <input
                        id="comp-comp"
                        type="text"
                        value={complement}
                        onChange={(e) => setComplement(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>

                    <FormField label="Bairro" htmlFor="comp-neigh">
                      <input
                        id="comp-neigh"
                        type="text"
                        value={neighborhood}
                        onChange={(e) => setNeighborhood(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>

                    <FormField label="Cidade" htmlFor="comp-city">
                      <input
                        id="comp-city"
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>

                    <FormField label="UF" htmlFor="comp-state">
                      <input
                        id="comp-state"
                        type="text"
                        maxLength={2}
                        value={state}
                        onChange={(e) => setState(e.target.value.toUpperCase())}
                        placeholder="SP"
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm uppercase dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>

                    <FormField label="E-mail do Buffet" htmlFor="comp-email">
                      <input
                        id="comp-email"
                        type="email"
                        value={companyEmail}
                        onChange={(e) => setCompanyEmail(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>
                  </div>
                </div>

                <div className="border-t border-stone-200 pt-5 dark:border-stone-800 space-y-4">
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Responsável legal e Chave Pix padrão
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <FormField label="Nome do responsável legal" htmlFor="resp-name" required>
                      <input
                        id="resp-name"
                        type="text"
                        value={legalResponsibleName}
                        onChange={(e) => setLegalResponsibleName(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>

                    <FormField label="CPF do responsável" htmlFor="resp-cpf" required>
                      <input
                        id="resp-cpf"
                        type="text"
                        value={legalResponsibleCpf}
                        onChange={(e) => setLegalResponsibleCpf(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-mono dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>

                    <FormField label="Cargo" htmlFor="resp-role">
                      <input
                        id="resp-role"
                        type="text"
                        value={legalResponsibleRole}
                        onChange={(e) => setLegalResponsibleRole(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>

                    <FormField label="Tipo de chave Pix" htmlFor="pix-type">
                      <select
                        id="pix-type"
                        value={pixKeyType}
                        onChange={(e) =>
                          setPixKeyType(e.target.value as (typeof PIX_KEY_TYPES)[number])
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

                    <FormField label="Chave Pix padrão" htmlFor="pix-key">
                      <input
                        id="pix-key"
                        type="text"
                        value={pixKey}
                        onChange={(e) => setPixKey(e.target.value)}
                        placeholder="Informe a chave Pix para recebimentos"
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>

                    <FormField label="Horário de atendimento" htmlFor="comp-hours">
                      <input
                        id="comp-hours"
                        type="text"
                        value={openingHours}
                        onChange={(e) => setOpeningHours(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                      />
                    </FormField>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (validateStep2()) setStep(2);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-stone-950 shadow-xs hover:bg-amber-400"
                >
                  <span>Revisar e confirmar</span>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </SectionCard>
          )}

          {step === 2 && (
            <SectionCard
              title="3. Revisão final e ativação do ZiNC Buffet"
              description="Confira os dados abaixo. Você poderá editar os detalhes da empresa a qualquer momento na área de Administração."
            >
              <div className="space-y-6">
                <InlineHelp text="Ao confirmar, a conta do Dono e o cadastro único do ZiNC Buffet serão gravados com segurança no banco SQLite local." />

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 dark:border-stone-800 dark:bg-stone-950 space-y-2">
                    <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                      <UserCheck className="h-4 w-4" aria-hidden="true" />
                      <span className="text-sm font-bold">Conta do Dono</span>
                    </div>
                    <p className="text-sm font-semibold">{ownerName}</p>
                    <p className="text-xs text-stone-600 dark:text-stone-400">
                      CPF: <span className="font-mono">{formatCPF(ownerCpf)}</span>
                    </p>
                    <p className="text-xs text-stone-600 dark:text-stone-400">
                      E-mail de login: {ownerEmail}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 dark:border-stone-800 dark:bg-stone-950 space-y-2">
                    <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                      <span className="text-sm font-bold">ZiNC Buffet</span>
                    </div>
                    <p className="text-sm font-semibold">
                      {tradeName} — {legalName}
                    </p>
                    <p className="text-xs text-stone-600 dark:text-stone-400">
                      CNPJ: <span className="font-mono">{formatCNPJ(cnpj)}</span> · {taxRegime}
                    </p>
                    <p className="text-xs text-stone-600 dark:text-stone-400">
                      Responsável: {legalResponsibleName} ({formatCPF(legalResponsibleCpf)})
                    </p>
                    {pixKey && (
                      <p className="text-xs text-stone-600 dark:text-stone-400">
                        Pix ({pixKeyType.toUpperCase()}): {pixKey}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    disabled={submitting}
                    className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
                  >
                    Voltar e ajustar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-semibold text-stone-950 shadow-sm hover:bg-amber-400 disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {submitting ? 'Salvando e entrando...' : 'Concluir e entrar no ZiNC Buffet'}
                    </span>
                  </button>
                </div>
              </div>
            </SectionCard>
          )}
        </form>
      </div>
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import { formatCPF, isValidCPF } from '@zinc/shared';
import { KeyRound, Save, User } from 'lucide-react';
import {
  FormField,
  ImageCropperField,
  InlineHelp,
  PageHeader,
  SectionCard,
  StatusBadge,
  useToast,
} from '../components/ui';
import { usePermissions } from '../context/PermissionsContext';
import { apiFetch } from '../lib/api';

interface ProfileResponse {
  id: string;
  name: string;
  cpf: string;
  email: string;
  phone: string;
  photoDataUrl: string;
  isOwner: boolean;
  roleName: string;
}

export function MyProfilePage() {
  const { user, refreshAuth } = usePermissions();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name ?? '');
  const [cpf, setCpf] = useState(user?.cpf ? formatCPF(user.cpf) : '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [photoDataUrl, setPhotoDataUrl] = useState(user?.photoDataUrl ?? '');
  const [roleName, setRoleName] = useState(user?.role.name ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<ProfileResponse>('/api/v1/profile')
      .then((data) => {
        if (!active) return;
        setName(data.name);
        setCpf(data.cpf ? formatCPF(data.cpf) : '');
        setEmail(data.email);
        setPhone(data.phone);
        setPhotoDataUrl(data.photoDataUrl);
        setRoleName(data.roleName);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (cpf.trim() && !isValidCPF(cpf)) {
      showToast({ title: 'CPF inválido.', tone: 'error' });
      return;
    }

    setSavingProfile(true);
    try {
      await apiFetch('/api/v1/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          cpf: cpf.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          photoDataUrl,
        }),
      });
      await refreshAuth();
      showToast({ title: 'Seus dados pessoais foram atualizados!', tone: 'success' });
    } catch (err) {
      showToast({
        title: err instanceof Error ? err.message : 'Erro ao atualizar perfil.',
        tone: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast({ title: 'A nova senha deve ter pelo menos 8 caracteres.', tone: 'error' });
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast({ title: 'A confirmação de senha não confere.', tone: 'error' });
      return;
    }

    setSavingPassword(true);
    try {
      await apiFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast({ title: 'Senha alterada com sucesso!', tone: 'success' });
    } catch (err) {
      showToast({
        title: err instanceof Error ? err.message : 'Não foi possível alterar a senha.',
        tone: 'error',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Início', to: '/' }, { label: 'Meu perfil' }]}
        title="Meu perfil"
        subtitle="Atualize seus dados pessoais, foto de exibição e senha de acesso ao ZiNC Buffet."
        actions={
          <StatusBadge
            label={user?.isOwner ? 'Dono' : roleName || 'Usuário'}
            variant="info"
          />
        }
      />

      <InlineHelp text="Por segurança, perfis e permissões de acesso só podem ser alterados pelo Dono ou Administrador na área de Administração." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <SectionCard
            title="Dados pessoais e foto"
            description="Somente você edita suas informações pessoais aqui."
          >
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <ImageCropperField
                label="Foto do perfil"
                helperText="A foto aparece no seu menu de usuário."
                shape="circle"
                value={photoDataUrl}
                onChange={setPhotoDataUrl}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Nome completo" htmlFor="prof-name" required>
                  <input
                    id="prof-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                  />
                </FormField>

                <FormField label="CPF" htmlFor="prof-cpf">
                  <input
                    id="prof-cpf"
                    type="text"
                    value={cpf}
                    onChange={(e) => setCpf(e.target.value)}
                    placeholder="000.000.000-00"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-mono dark:border-stone-700 dark:bg-stone-950"
                  />
                </FormField>

                <FormField label="E-mail de acesso" htmlFor="prof-email" required>
                  <input
                    id="prof-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                  />
                </FormField>

                <FormField label="Telefone / WhatsApp" htmlFor="prof-phone">
                  <input
                    id="prof-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                  />
                </FormField>
              </div>

              <div className="flex items-center justify-between border-t border-stone-200 pt-4 dark:border-stone-800">
                <span className="inline-flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  Perfil atribuído: <strong className="text-stone-800 dark:text-stone-200">{roleName}</strong>
                </span>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-5 py-2 text-sm font-semibold text-stone-950 hover:bg-amber-400 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>{savingProfile ? 'Salvando...' : 'Salvar perfil'}</span>
                </button>
              </div>
            </form>
          </SectionCard>
        </div>

        <div className="lg:col-span-5">
          <SectionCard
            title="Alterar minha senha"
            description="Use pelo menos 8 caracteres para manter sua conta protegida."
          >
            <form onSubmit={handleChangePassword} className="space-y-4">
              <FormField label="Senha atual" htmlFor="pass-current" required>
                <input
                  id="pass-current"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>

              <FormField label="Nova senha" htmlFor="pass-new" required>
                <input
                  id="pass-new"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>

              <FormField label="Confirmar nova senha" htmlFor="pass-confirm" required>
                <input
                  id="pass-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </FormField>

              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-stone-50 px-4 py-2 text-sm font-semibold text-stone-900 hover:bg-stone-100 disabled:opacity-60 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100 dark:hover:bg-stone-800"
              >
                <KeyRound className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <span>{savingPassword ? 'Alterando...' : 'Atualizar senha'}</span>
              </button>
            </form>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

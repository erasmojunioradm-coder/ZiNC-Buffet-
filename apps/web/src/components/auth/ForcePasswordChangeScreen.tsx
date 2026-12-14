import { useState, type FormEvent } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { FormField, InlineHelp, useToast } from '../ui';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch } from '../../lib/api';

export function ForcePasswordChangeScreen() {
  const { user, refreshAuth, logout } = usePermissions();
  const { showToast } = useToast();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setErrorMsg('A nova senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('A confirmação não confere com a nova senha.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      await apiFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: '', newPassword }),
      });
      showToast({ title: 'Senha pessoal definida com sucesso!', tone: 'success' });
      await refreshAuth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao alterar senha.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#F4F7FA] text-[#0B1E38] dark:bg-slate-950 dark:text-slate-100">
      <div className="flex flex-1 items-center justify-center overflow-y-auto px-4 py-6">
        <div className="w-full max-w-md space-y-5 rounded-[12px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0099E5]/12 text-[#0099E5] dark:bg-[#0099E5]/20 dark:text-[#00D2FF]">
              <KeyRound className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#0B1E38] dark:text-slate-50">
                Defina sua nova senha
              </h1>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Olá, {user?.name}. Você entrou com uma senha provisória.
              </p>
            </div>
          </div>

          <InlineHelp text="Por segurança, crie uma senha pessoal definitiva antes de continuar usando o ZiNC Buffet." />

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField label="Nova senha (mín. 8 caracteres)" htmlFor="force-new-pass" required>
              <input
                id="force-new-pass"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="Confirmar nova senha" htmlFor="force-confirm-pass" required>
              <input
                id="force-confirm-pass"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <LogOut className="h-4 w-4" />
                <span>Sair</span>
              </button>
              <button
                type="submit"
                disabled={loading}
                className="min-h-[38px] flex-1 rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
              >
                {loading ? 'Salvando...' : 'Salvar e acessar'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

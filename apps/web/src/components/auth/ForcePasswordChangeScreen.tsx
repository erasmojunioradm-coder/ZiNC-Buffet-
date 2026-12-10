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
    <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4 py-10 dark:bg-stone-950">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-stone-800 dark:bg-stone-900 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-stone-950 dark:text-stone-50">
              Defina sua nova senha
            </h1>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Olá, {user?.name}. Você entrou com uma senha provisória.
            </p>
          </div>
        </div>

        <InlineHelp text="Por segurança, crie uma senha pessoal definitiva antes de continuar usando o ZiNC Buffet." />

        {errorMsg && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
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
              className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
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
              className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
            />
          </FormField>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-200"
            >
              <LogOut className="h-4 w-4" />
              <span>Sair</span>
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 min-h-[44px] rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-stone-950 hover:bg-amber-400 disabled:opacity-60"
            >
              {loading ? 'Salvando...' : 'Salvar e acessar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

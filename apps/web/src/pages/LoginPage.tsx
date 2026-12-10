import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Mail, ShieldAlert, ArrowLeft } from 'lucide-react';
import { FormField, InlineHelp, useToast } from '../components/ui';
import { usePermissions, type AuthUser } from '../context/PermissionsContext';
import { apiFetch } from '../lib/api';

type LoginMode = 'signin' | 'forgot';

export function LoginPage() {
  const { companySummary, setAuthenticatedSession } = usePermissions();
  const { showToast } = useToast();

  const [mode, setMode] = useState<LoginMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Recuperação de senha
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await apiFetch<{ user: AuthUser }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthenticatedSession(response.user);
      showToast({ title: `Bem-vindo(a), ${response.user.name}!`, tone: 'success' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotNotice = async () => {
    if (!resetEmail.includes('@')) {
      setErrorMsg('Informe seu e-mail cadastrado primeiro.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail }),
      });
      setResetFeedback(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao consultar recuperação.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteTokenReset = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: resetEmail,
          token: resetToken,
          newPassword: resetNewPassword,
        }),
      });
      showToast({ title: res.message, tone: 'success' });
      setEmail(resetEmail);
      setPassword('');
      setResetToken('');
      setResetNewPassword('');
      setResetFeedback(null);
      setMode('signin');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Código de recuperação inválido ou expirado.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4 py-10 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          {companySummary?.logoDataUrl ? (
            <img
              src={companySummary.logoDataUrl}
              alt={companySummary.tradeName}
              className="h-16 w-16 rounded-2xl border border-stone-200 object-cover shadow-sm dark:border-stone-800"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-2xl font-extrabold text-stone-950 shadow-sm">
              Z
            </div>
          )}
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-stone-950 dark:text-stone-50">
            {companySummary?.tradeName || 'ZiNC Buffet'}
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            {mode === 'signin'
              ? 'Entre com sua conta de acesso do Buffet'
              : 'Recuperação de acesso com segurança'}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-stone-800 dark:bg-stone-900">
          {errorMsg && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
            >
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === 'signin' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <FormField label="E-mail" htmlFor="login-email" required>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu.email@zincbuffet.com.br"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white pl-10 pr-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                  />
                </div>
              </FormField>

              <FormField label="Senha" htmlFor="login-password" required>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Digite sua senha"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white pl-10 pr-11 text-sm dark:border-stone-700 dark:bg-stone-950"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Ver senha'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </FormField>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setResetEmail(email);
                    setMode('forgot');
                  }}
                  className="text-xs font-semibold text-amber-700 hover:text-orange-600 dark:text-amber-400"
                >
                  Esqueci minha senha
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="min-h-[44px] w-full rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-stone-950 shadow-xs hover:bg-amber-400 disabled:opacity-60"
              >
                {loading ? 'Entrando...' : 'Entrar no ZiNC Buffet'}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <InlineHelp text="Como o ZiNC Buffet pode funcionar offline, a redefinição de senha funciona com segurança: o Dono ou Administrador valida sua identidade e gera um código temporário de uso único (ou senha provisória). Se o envio por e-mail estiver configurado, você também pode solicitar instruções." />

              {resetFeedback && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                  {resetFeedback}
                </div>
              )}

              <form onSubmit={handleCompleteTokenReset} className="space-y-4">
                <FormField label="Seu e-mail de acesso" htmlFor="reset-email" required>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="seu.email@zincbuffet.com.br"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                  />
                </FormField>

                <button
                  type="button"
                  onClick={handleForgotNotice}
                  disabled={loading}
                  className="min-h-[40px] w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200"
                >
                  Verificar orientação / solicitar por e-mail
                </button>

                <div className="border-t border-stone-200 pt-4 dark:border-stone-800 space-y-3">
                  <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Já recebeu um código de uso único do Dono?
                  </p>

                  <FormField label="Código de uso único" htmlFor="reset-token" required>
                    <div className="relative">
                      <KeyRound
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                        aria-hidden="true"
                      />
                      <input
                        id="reset-token"
                        type="text"
                        required
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value.toUpperCase())}
                        placeholder="Ex.: ABCD-2345"
                        className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white pl-10 pr-3.5 text-sm font-mono uppercase dark:border-stone-700 dark:bg-stone-950"
                      />
                    </div>
                  </FormField>

                  <FormField label="Nova senha (mín. 8 caracteres)" htmlFor="reset-new-pass" required>
                    <input
                      id="reset-new-pass"
                      type="password"
                      required
                      minLength={8}
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="Digite a nova senha"
                      className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm dark:border-stone-700 dark:bg-stone-950"
                    />
                  </FormField>

                  <button
                    type="submit"
                    disabled={loading}
                    className="min-h-[44px] w-full rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-stone-950 shadow-xs hover:bg-amber-400 disabled:opacity-60"
                  >
                    {loading ? 'Validando código...' : 'Redefinir senha'}
                  </button>
                </div>
              </form>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('signin');
                }}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Voltar para o login</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

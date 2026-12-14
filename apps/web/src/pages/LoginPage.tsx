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
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#F4F7FA] text-[#0B1E38] dark:bg-slate-950 dark:text-slate-100">
      <div className="flex flex-1 items-center justify-center overflow-y-auto px-4 py-6">
        <div className="w-full max-w-md space-y-5">
          <div className="flex flex-col items-center text-center">
            {companySummary?.logoDataUrl ? (
              <img
                src={companySummary.logoDataUrl}
                alt={companySummary.tradeName}
                className="h-14 w-14 rounded-[12px] border border-[#E2E8F0] object-cover shadow-xs dark:border-slate-800"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#0B1E38] text-xl font-extrabold text-[#00D2FF] shadow-xs">
                Z
              </div>
            )}
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#0B1E38] dark:text-slate-50">
              {companySummary?.tradeName || 'ZiNC Buffet'}
            </h1>
            <p className="mt-1 text-sm text-[#64748B] dark:text-slate-400">
              {mode === 'signin'
                ? 'Entre com sua conta de acesso do Buffet'
                : 'Recuperação de acesso com segurança'}
            </p>
          </div>

          <div className="rounded-[12px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-slate-800 dark:bg-slate-900">
            {errorMsg && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {mode === 'signin' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <FormField label="E-mail" htmlFor="login-email" required>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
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
                      className="min-h-[40px] w-full rounded-lg border border-[#CBD5E1] bg-white pl-10 pr-3.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </FormField>

                <FormField label="Senha" htmlFor="login-password" required>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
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
                      className="min-h-[40px] w-full rounded-lg border border-[#CBD5E1] bg-white pl-10 pr-11 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Ver senha'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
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
                    className="text-xs font-semibold text-[#0099E5] hover:text-[#007AB8] dark:text-[#00D2FF]"
                  >
                    Esqueci minha senha
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[40px] w-full rounded-lg bg-[#0099E5] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#007AB8] disabled:opacity-60"
                >
                  {loading ? 'Entrando...' : 'Entrar no ZiNC Buffet'}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <InlineHelp text="Como o ZiNC Buffet pode funcionar offline, a redefinição de senha funciona com segurança: o Dono ou Administrador valida sua identidade e gera um código temporário de uso único (ou senha provisória). Se o envio por e-mail estiver configurado, você também pode solicitar instruções." />

                {resetFeedback && (
                  <div className="rounded-lg border border-[#0099E5]/30 bg-[#0099E5]/8 p-3 text-xs leading-relaxed text-[#0B1E38] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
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
                      className="min-h-[40px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </FormField>

                  <button
                    type="button"
                    onClick={handleForgotNotice}
                    disabled={loading}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    Verificar orientação / solicitar por e-mail
                  </button>

                  <div className="space-y-3 border-t border-[#E2E8F0] pt-4 dark:border-slate-800">
                    <p className="text-xs font-semibold text-[#0B1E38] dark:text-slate-300">
                      Já recebeu um código de uso único do Dono?
                    </p>

                    <FormField label="Código de uso único" htmlFor="reset-token" required>
                      <div className="relative">
                        <KeyRound
                          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                          aria-hidden="true"
                        />
                        <input
                          id="reset-token"
                          type="text"
                          required
                          value={resetToken}
                          onChange={(e) => setResetToken(e.target.value.toUpperCase())}
                          placeholder="Ex.: ABCD-2345"
                          className="min-h-[40px] w-full rounded-lg border border-[#CBD5E1] bg-white pl-10 pr-3.5 text-sm font-mono uppercase text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
                        className="min-h-[40px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </FormField>

                    <button
                      type="submit"
                      disabled={loading}
                      className="min-h-[40px] w-full rounded-lg bg-[#0099E5] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#007AB8] disabled:opacity-60"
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
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0B1E38] dark:text-slate-400 dark:hover:text-slate-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Voltar para o login</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

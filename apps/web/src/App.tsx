import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ForcePasswordChangeScreen } from './components/auth/ForcePasswordChangeScreen';
import { DiagnosticAlertBar } from './components/diagnostics/DiagnosticAlertBar';
import { ErrorBoundary } from './components/diagnostics/ErrorBoundary';
import { ErrorFallbackScreen } from './components/diagnostics/ErrorFallbackScreen';
import { AppLayout } from './components/layout/AppLayout';
import { Skeleton } from './components/ui';
import { usePermissions } from './context/PermissionsContext';
import { setDesktopServerUrl } from './lib/api';
import {
  installGlobalErrorCapture,
  setCachedDesktopRuntime,
  trackNavigation,
} from './lib/diagnostics';
import { FirstSetupWizardPage } from './pages/FirstSetupWizardPage';
import { HubPage } from './pages/HubPage';
import { LoginPage } from './pages/LoginPage';
import { MyProfilePage } from './pages/MyProfilePage';

export function App() {
  const {
    loading,
    connectionError,
    hasCompanyConfigured,
    user,
    companySummary,
    hasPermission,
    refreshAuth,
  } = usePermissions();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    installGlobalErrorCapture();
    if (window.zincDesktop) {
      window.zincDesktop
        .getRuntimeInfo()
        .then((info) => {
          setDesktopServerUrl(info.serverUrl);
          setCachedDesktopRuntime(info);
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    trackNavigation(`${location.pathname}${location.search}`);
  }, [location.pathname, location.search]);

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center overflow-hidden bg-[#F4F7FA] p-6 dark:bg-slate-950">
        <div className="w-full max-w-sm space-y-3 rounded-[12px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-slate-800 dark:bg-slate-900">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  if (connectionError) {
    return (
      <>
        <ErrorFallbackScreen
          issue={{
            id: 'conn-boot',
            isConnectionError: true,
            title: 'Servidor inacessível',
            message: connectionError.message,
            code: connectionError.code,
            status: connectionError.status,
            method: connectionError.method,
            path: connectionError.path,
            route: `${location.pathname}${location.search}`,
            screen: 'Inicialização do ZiNC Buffet',
            userAction: 'Conectar ao servidor',
            timestampIso: new Date().toISOString(),
          }}
          canViewDiagnostics={false}
          activeCompanyName={companySummary?.tradeName}
          onRetry={() => void refreshAuth()}
        />
        <DiagnosticAlertBar />
      </>
    );
  }

  if (!hasCompanyConfigured) {
    return (
      <>
        <ErrorBoundary scope="route" resetKey="first-setup">
          <FirstSetupWizardPage />
        </ErrorBoundary>
        <DiagnosticAlertBar />
      </>
    );
  }

  if (!user) {
    return (
      <>
        <ErrorBoundary scope="route" resetKey="login">
          <LoginPage />
        </ErrorBoundary>
        <DiagnosticAlertBar />
      </>
    );
  }

  if (user.mustChangePassword) {
    return (
      <>
        <ErrorBoundary scope="route" resetKey="force-password">
          <ForcePasswordChangeScreen />
        </ErrorBoundary>
        <DiagnosticAlertBar />
      </>
    );
  }

  return (
    <>
      <AppLayout hasCompanyConfigured={hasCompanyConfigured}>
        <ErrorBoundary
          scope="route"
          resetKey={`${location.pathname}${location.search}`}
          canViewDiagnostics={hasPermission('diagnostics:view')}
          activeCompanyName={companySummary?.tradeName}
          onGoHome={() => navigate('/')}
        >
          <Routes>
            {/* 8 seções principais do menu lateral */}
            <Route path="/" element={<HubPage hubId="inicio" defaultTab="hoje" />} />
            <Route path="/eventos" element={<HubPage hubId="eventos" defaultTab="agenda" />} />
            <Route path="/clientes" element={<HubPage hubId="clientes" defaultTab="clientes" />} />
            <Route path="/cardapios" element={<HubPage hubId="cardapios" defaultTab="cardapios" />} />
            <Route path="/operacao" element={<HubPage hubId="operacao" defaultTab="cozinha" />} />
            <Route path="/financeiro" element={<HubPage hubId="financeiro" defaultTab="contas" />} />
            <Route path="/relatorios" element={<HubPage hubId="relatorios" defaultTab="painel" />} />
            <Route
              path="/administracao"
              element={<HubPage hubId="administracao" defaultTab="empresa" />}
            />
            <Route path="/perfil" element={<MyProfilePage />} />

            {/* Atalhos diretos compatíveis com links anteriores */}
            <Route path="/ajuda/funcoes" element={<Navigate to="/?aba=onde-fica" replace />} />
            <Route
              path="/design-system"
              element={<Navigate to="/administracao?aba=design-system" replace />}
            />
            <Route path="/eventos/agenda" element={<Navigate to="/eventos?aba=agenda" replace />} />
            <Route path="/crm" element={<Navigate to="/eventos?aba=crm" replace />} />
            <Route path="/propostas" element={<Navigate to="/clientes?aba=propostas" replace />} />
            <Route path="/contratos" element={<Navigate to="/clientes?aba=contratos" replace />} />
            <Route path="/estoque" element={<Navigate to="/cardapios?aba=estoque" replace />} />
            <Route path="/compras" element={<Navigate to="/cardapios?aba=compras" replace />} />
            <Route path="/producao" element={<Navigate to="/operacao?aba=cozinha" replace />} />
            <Route path="/equipe" element={<Navigate to="/operacao?aba=equipe" replace />} />
            <Route path="/logistica" element={<Navigate to="/operacao?aba=logistica" replace />} />
            <Route path="/fechamento" element={<Navigate to="/financeiro?aba=fechamento" replace />} />
            <Route
              path="/pagamentos/terminais"
              element={<Navigate to="/financeiro?aba=pagamentos" replace />}
            />
            <Route path="/admin/empresa" element={<Navigate to="/administracao?aba=empresa" replace />} />
            <Route
              path="/admin/usuarios"
              element={<Navigate to="/administracao?aba=usuarios" replace />}
            />
            <Route
              path="/admin/diagnostico"
              element={<Navigate to="/administracao?aba=diagnostico" replace />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ErrorBoundary>
      </AppLayout>
      <DiagnosticAlertBar />
    </>
  );
}

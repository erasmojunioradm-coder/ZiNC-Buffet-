import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiClientError, apiFetch } from '../lib/api';

export type ProfilePreviewId =
  | 'dono'
  | 'comercial'
  | 'financeiro'
  | 'chef'
  | 'estoquista'
  | 'salao';

export interface ProfileDefinition {
  id: ProfilePreviewId;
  label: string;
  description: string;
}

export const BUFFET_PROFILES: Record<ProfilePreviewId, ProfileDefinition> = {
  dono: {
    id: 'dono',
    label: 'Dono (Acesso total)',
    description: 'Acesso completo a todos os módulos, aprovações e administração do ZiNC Buffet.',
  },
  comercial: {
    id: 'comercial',
    label: 'Comercial / Consultor de Eventos',
    description: 'Agenda de festas, CRM, clientes, propostas comerciais e contratos.',
  },
  financeiro: {
    id: 'financeiro',
    label: 'Financeiro',
    description: 'Contas a pagar/receber, maquininhas e Pix, fechamento de festas e relatórios.',
  },
  chef: {
    id: 'chef',
    label: 'Chef / Cozinha',
    description: 'Cardápios, fichas técnicas, produção do dia, insumos e lista de compras agrupada.',
  },
  estoquista: {
    id: 'estoquista',
    label: 'Estoquista e Compras',
    description: 'Insumos, validades, inventário físico e compras de fornecedores.',
  },
  salao: {
    id: 'salao',
    label: 'Líder de Salão / Logística',
    description: 'Agenda de festas, produção, escala de equipe e execução do Dia D.',
  },
};

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  cpf: string;
  phone: string;
  photoDataUrl: string;
  isOwner: boolean;
  mustChangePassword: boolean;
  role: {
    id: string;
    slug: string;
    name: string;
    isAdmin: boolean;
  };
  permissions: string[];
}

export interface CompanySummary {
  id: string;
  tradeName: string;
  legalName: string;
  cnpj: string;
  city: string;
  state: string;
  logoDataUrl: string;
}

interface SetupStatusResponse {
  hasCompanyConfigured: boolean;
  hasOwnerUser: boolean;
  companyTradeName: string;
}

interface AuthMeResponse {
  authenticated: boolean;
  user: AuthUser | null;
  company: CompanySummary | null;
}

interface PermissionsContextValue {
  loading: boolean;
  connectionError: ApiClientError | null;
  hasCompanyConfigured: boolean;
  user: AuthUser | null;
  companySummary: CompanySummary | null;
  hasPermission: (permission: string) => boolean;
  refreshAuth: () => Promise<void>;
  setAuthenticatedSession: (user: AuthUser, company?: CompanySummary | null) => void;
  logout: () => Promise<void>;
}

const PermissionsContext = createContext<PermissionsContextValue | null>(null);

export function PermissionsProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState<ApiClientError | null>(null);
  const [hasCompanyConfigured, setHasCompanyConfigured] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [companySummary, setCompanySummary] = useState<CompanySummary | null>(null);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const [setup, me] = await Promise.all([
        apiFetch<SetupStatusResponse>('/api/v1/setup/status', undefined, {
          silentDiagnostics: true,
        }),
        apiFetch<AuthMeResponse>('/api/v1/auth/me', undefined, {
          silentDiagnostics: true,
        }),
      ]);
      setConnectionError(null);
      setHasCompanyConfigured(setup.hasCompanyConfigured && setup.hasOwnerUser);
      setUser(me.authenticated ? me.user : null);
      setCompanySummary(me.company);
    } catch (err) {
      if (err instanceof ApiClientError && err.isConnectionError) {
        setConnectionError(err);
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<SetupStatusResponse>('/api/v1/setup/status', undefined, {
        silentDiagnostics: true,
      }),
      apiFetch<AuthMeResponse>('/api/v1/auth/me', undefined, {
        silentDiagnostics: true,
      }),
    ])
      .then(([setup, me]) => {
        if (!active) return;
        setConnectionError(null);
        setHasCompanyConfigured(setup.hasCompanyConfigured && setup.hasOwnerUser);
        setUser(me.authenticated ? me.user : null);
        setCompanySummary(me.company);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiClientError && err.isConnectionError) {
          setConnectionError(err);
        } else {
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const setAuthenticatedSession = useCallback(
    (nextUser: AuthUser, nextCompany?: CompanySummary | null) => {
      setConnectionError(null);
      setHasCompanyConfigured(true);
      setUser(nextUser);
      if (nextCompany !== undefined) {
        setCompanySummary(nextCompany);
      }
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo<PermissionsContextValue>(() => {
    return {
      loading,
      connectionError,
      hasCompanyConfigured,
      user,
      companySummary,
      hasPermission: (permission: string) => {
        if (!user) return false;
        if (user.isOwner) return true;
        return user.permissions.includes(permission);
      },
      refreshAuth,
      setAuthenticatedSession,
      logout,
    };
  }, [
    loading,
    connectionError,
    hasCompanyConfigured,
    user,
    companySummary,
    refreshAuth,
    setAuthenticatedSession,
    logout,
  ]);

  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
}

export function usePermissions(): PermissionsContextValue {
  const ctx = useContext(PermissionsContext);
  if (!ctx) {
    throw new Error('usePermissions deve ser usado dentro de PermissionsProvider.');
  }
  return ctx;
}

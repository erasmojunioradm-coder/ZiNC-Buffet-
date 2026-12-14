import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  formatCPF,
  formatDateTimeBR,
  groupPermissionsByModule,
  isValidCPF,
} from '@zinc/shared';
import {
  Check,
  Copy,
  History,
  KeyRound,
  Plus,
  RefreshCw,
  Shield,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  DataTable,
  FormField,
  InlineHelp,
  SectionCard,
  Skeleton,
  StatusBadge,
  Tabs,
  useToast,
  type DataTableColumn,
} from '../ui';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch } from '../../lib/api';

interface RoleRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  isSystem: boolean;
  isAdmin: boolean;
  userCount: number;
  permissions: string[];
}

interface EmployeeRecord {
  id: string;
  fullName: string;
  cpf: string;
  email: string;
  phone: string;
  jobTitle: string;
  notes: string;
  active: boolean;
  user: { id: string; email: string; active: boolean } | null;
}

interface UserRecord {
  id: string;
  name: string;
  cpf: string;
  email: string;
  phone: string;
  isOwner: boolean;
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  roleId: string;
  roleName: string;
  roleSlug: string;
  employeeId: string | null;
  employee: { id: string; fullName: string; jobTitle: string } | null;
  permissionOverrides: Array<{ code: string; granted: boolean }>;
  effectivePermissions: string[];
}

interface AuditRecord {
  id: string;
  actorName: string;
  actorEmail: string;
  action: string;
  entityType: string;
  summary: string;
  beforeJson: string | null;
  afterJson: string | null;
  createdAt: string;
}

const MODULE_GROUPS = groupPermissionsByModule();

export function UsersAndRolesTab() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const [subTab, setSubTab] = useState('users');
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRecord[]>([]);
  const [auditFilter, setAuditFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal/drawer state — Usuário
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [userFormOpen, setUserFormOpen] = useState(false);
  const [userName, setUserName] = useState('');
  const [userCpf, setUserCpf] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRoleId, setUserRoleId] = useState('');
  const [userEmployeeId, setUserEmployeeId] = useState<string>('');
  const [userActive, setUserActive] = useState(true);
  const [userMustChange, setUserMustChange] = useState(true);
  const [userOverrides, setUserOverrides] = useState<Record<string, 'inherit' | 'allow' | 'deny'>>({});
  const [savingUser, setSavingUser] = useState(false);

  // Modal Reset de Senha pelo Dono
  const [resetTarget, setResetTarget] = useState<UserRecord | null>(null);
  const [resetResult, setResetResult] = useState<{
    mode: 'token' | 'provisional_password';
    secret: string;
    expiresAt?: string;
  } | null>(null);
  const [resetLoading, setResetLoading] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Modal Funcionário
  const [empFormOpen, setEmpFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeRecord | null>(null);
  const [empName, setEmpName] = useState('');
  const [empCpf, setEmpCpf] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empJobTitle, setEmpJobTitle] = useState('');
  const [empNotes, setEmpNotes] = useState('');
  const [savingEmp, setSavingEmp] = useState(false);

  // Modal Perfil (Role)
  const [roleFormOpen, setRoleFormOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleRecord | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [roleIsAdmin, setRoleIsAdmin] = useState(false);
  const [rolePerms, setRolePerms] = useState<Set<string>>(new Set());
  const [savingRole, setSavingRole] = useState(false);

  const canAudit = hasPermission('admin:audit');
  const canManageRoles = hasPermission('admin:roles');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rolesData, employeesData, usersData, auditData] = await Promise.all([
        apiFetch<RoleRecord[]>('/api/v1/admin/roles'),
        apiFetch<EmployeeRecord[]>('/api/v1/admin/employees'),
        apiFetch<UserRecord[]>('/api/v1/admin/users'),
        canAudit
          ? apiFetch<AuditRecord[]>('/api/v1/admin/audit?limit=100').catch(() => [])
          : Promise.resolve([]),
      ]);
      setRoles(rolesData);
      setEmployees(employeesData);
      setUsers(usersData);
      setAuditLogs(auditData);
    } catch (err) {
      showToast({ title: err instanceof Error ? err.message : 'Erro ao carregar dados.', tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [canAudit, showToast]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<RoleRecord[]>('/api/v1/admin/roles'),
      apiFetch<EmployeeRecord[]>('/api/v1/admin/employees'),
      apiFetch<UserRecord[]>('/api/v1/admin/users'),
      canAudit
        ? apiFetch<AuditRecord[]>('/api/v1/admin/audit?limit=100').catch(() => [])
        : Promise.resolve([]),
    ])
      .then(([rolesData, employeesData, usersData, auditData]) => {
        if (!active) return;
        setRoles(rolesData);
        setEmployees(employeesData);
        setUsers(usersData);
        setAuditLogs(auditData);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title: err instanceof Error ? err.message : 'Erro ao carregar dados.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canAudit, showToast]);

  // --- Handlers de Usuário ---
  const openNewUser = () => {
    const defaultRole = roles.find((r) => r.slug === 'comercial') ?? roles[0];
    setEditingUser(null);
    setUserName('');
    setUserCpf('');
    setUserEmail('');
    setUserPhone('');
    setUserPassword('');
    setUserRoleId(defaultRole?.id ?? '');
    setUserEmployeeId('');
    setUserActive(true);
    setUserMustChange(true);
    setUserOverrides({});
    setUserFormOpen(true);
  };

  const openEditUser = (u: UserRecord) => {
    setEditingUser(u);
    setUserName(u.name);
    setUserCpf(u.cpf ? formatCPF(u.cpf) : '');
    setUserEmail(u.email);
    setUserPhone(u.phone);
    setUserPassword('');
    setUserRoleId(u.roleId);
    setUserEmployeeId(u.employeeId ?? '');
    setUserActive(u.active);
    setUserMustChange(u.mustChangePassword);
    const map: Record<string, 'inherit' | 'allow' | 'deny'> = {};
    for (const ov of u.permissionOverrides) {
      map[ov.code] = ov.granted ? 'allow' : 'deny';
    }
    setUserOverrides(map);
    setUserFormOpen(true);
  };

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    if (userCpf.trim() && !isValidCPF(userCpf)) {
      showToast({ title: 'CPF inválido.', tone: 'error' });
      return;
    }

    const permissionOverrides = Object.entries(userOverrides)
      .filter(([, mode]) => mode !== 'inherit')
      .map(([code, mode]) => ({ code, granted: mode === 'allow' }));

    setSavingUser(true);
    try {
      if (editingUser) {
        await apiFetch(`/api/v1/admin/users/${editingUser.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: userName.trim(),
            cpf: userCpf.trim(),
            email: userEmail.trim().toLowerCase(),
            phone: userPhone.trim(),
            roleId: userRoleId,
            employeeId: userEmployeeId || null,
            active: userActive,
            permissionOverrides,
          }),
        });
        showToast({ title: 'Conta de usuário atualizada!', tone: 'success' });
      } else {
        if (userPassword.length < 8) {
          showToast({ title: 'Informe uma senha inicial de pelo menos 8 caracteres.', tone: 'error' });
          setSavingUser(false);
          return;
        }
        await apiFetch('/api/v1/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            name: userName.trim(),
            cpf: userCpf.trim(),
            email: userEmail.trim().toLowerCase(),
            phone: userPhone.trim(),
            password: userPassword,
            roleId: userRoleId,
            employeeId: userEmployeeId || null,
            active: userActive,
            mustChangePassword: userMustChange,
            permissionOverrides,
          }),
        });
        showToast({ title: 'Conta de usuário criada com sucesso!', tone: 'success' });
      }
      setUserFormOpen(false);
      await loadAll();
    } catch (err) {
      showToast({ title: err instanceof Error ? err.message : 'Erro ao salvar usuário.', tone: 'error' });
    } finally {
      setSavingUser(false);
    }
  };

  const handleIssuePasswordReset = async (mode: 'token' | 'provisional_password') => {
    if (!resetTarget) return;
    setResetLoading(true);
    setCopiedSecret(false);
    try {
      const res = await apiFetch<{
        mode: 'token' | 'provisional_password';
        token?: string;
        provisionalPassword?: string;
        expiresAt?: string;
      }>(`/api/v1/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      setResetResult({
        mode: res.mode,
        secret: res.token ?? res.provisionalPassword ?? '',
        expiresAt: res.expiresAt,
      });
      showToast({ title: 'Redefinição registrada na auditoria!', tone: 'success' });
      await loadAll();
    } catch (err) {
      showToast({ title: err instanceof Error ? err.message : 'Erro ao redefinir senha.', tone: 'error' });
    } finally {
      setResetLoading(false);
    }
  };

  // --- Handlers de Funcionário ---
  const openNewEmployee = () => {
    setEditingEmployee(null);
    setEmpName('');
    setEmpCpf('');
    setEmpEmail('');
    setEmpPhone('');
    setEmpJobTitle('');
    setEmpNotes('');
    setEmpFormOpen(true);
  };

  const openEditEmployee = (emp: EmployeeRecord) => {
    setEditingEmployee(emp);
    setEmpName(emp.fullName);
    setEmpCpf(emp.cpf ? formatCPF(emp.cpf) : '');
    setEmpEmail(emp.email);
    setEmpPhone(emp.phone);
    setEmpJobTitle(emp.jobTitle);
    setEmpNotes(emp.notes);
    setEmpFormOpen(true);
  };

  const handleSaveEmployee = async (e: FormEvent) => {
    e.preventDefault();
    if (empCpf.trim() && !isValidCPF(empCpf)) {
      showToast({ title: 'CPF do funcionário inválido.', tone: 'error' });
      return;
    }

    setSavingEmp(true);
    try {
      const payload = {
        fullName: empName.trim(),
        cpf: empCpf.trim(),
        email: empEmail.trim().toLowerCase(),
        phone: empPhone.trim(),
        jobTitle: empJobTitle.trim(),
        notes: empNotes.trim(),
        active: true,
      };
      if (editingEmployee) {
        await apiFetch(`/api/v1/admin/employees/${editingEmployee.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Funcionário atualizado!', tone: 'success' });
      } else {
        await apiFetch('/api/v1/admin/employees', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Funcionário cadastrado (sem acesso automático de login).', tone: 'success' });
      }
      setEmpFormOpen(false);
      await loadAll();
    } catch (err) {
      showToast({ title: err instanceof Error ? err.message : 'Erro ao salvar funcionário.', tone: 'error' });
    } finally {
      setSavingEmp(false);
    }
  };

  // --- Handlers de Perfil (Role) ---
  const openNewRole = () => {
    setEditingRole(null);
    setRoleName('');
    setRoleDesc('');
    setRoleIsAdmin(false);
    setRolePerms(new Set(['home:view', 'help:view']));
    setRoleFormOpen(true);
  };

  const openEditRole = (role: RoleRecord) => {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDesc(role.description);
    setRoleIsAdmin(role.isAdmin);
    setRolePerms(new Set(role.permissions));
    setRoleFormOpen(true);
  };

  const handleSaveRole = async (e: FormEvent) => {
    e.preventDefault();
    setSavingRole(true);
    try {
      const payload = {
        name: roleName.trim(),
        description: roleDesc.trim(),
        isAdmin: roleIsAdmin,
        permissions: Array.from(rolePerms),
      };
      if (editingRole) {
        await apiFetch(`/api/v1/admin/roles/${editingRole.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Matriz de permissões do perfil atualizada!', tone: 'success' });
      } else {
        await apiFetch('/api/v1/admin/roles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Novo perfil criado!', tone: 'success' });
      }
      setRoleFormOpen(false);
      await loadAll();
    } catch (err) {
      showToast({ title: err instanceof Error ? err.message : 'Erro ao salvar perfil.', tone: 'error' });
    } finally {
      setSavingRole(false);
    }
  };

  const userColumns: DataTableColumn<UserRecord>[] = useMemo(
    () => [
      {
        key: 'name',
        header: 'Usuário',
        sortable: true,
        sortValue: (r) => r.name,
        csvValue: (r) => `${r.name} (${r.email})`,
        render: (r) => (
          <div>
            <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
              {r.name}{' '}
              {r.isOwner && (
                <span className="text-xs font-semibold text-[#0099E5] dark:text-[#00D2FF]">
                  (Dono)
                </span>
              )}
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400">{r.email}</p>
          </div>
        ),
      },
      {
        key: 'role',
        header: 'Perfil',
        sortable: true,
        sortValue: (r) => r.roleName,
        csvValue: (r) => r.roleName,
        render: (r) => (
          <div>
            <span className="text-sm font-medium text-[#0B1E38] dark:text-slate-100">
              {r.roleName}
            </span>
            {r.permissionOverrides.length > 0 && (
              <p className="text-[11px] font-medium text-[#0099E5] dark:text-[#00D2FF]">
                +{r.permissionOverrides.length} ajuste(s) individuais
              </p>
            )}
          </div>
        ),
      },
      {
        key: 'employee',
        header: 'Vínculo de Funcionário',
        csvValue: (r) => r.employee?.fullName ?? 'Sem vínculo',
        render: (r) =>
          r.employee ? (
            <span className="text-xs text-slate-700 dark:text-slate-300">
              {r.employee.fullName} ({r.employee.jobTitle})
            </span>
          ) : (
            <span className="text-xs text-slate-400">Conta independente</span>
          ),
      },
      {
        key: 'status',
        header: 'Situação',
        sortValue: (r) => (r.active ? 'Ativo' : 'Inativo'),
        render: (r) => (
          <StatusBadge
            label={r.mustChangePassword ? 'Senha provisória' : r.active ? 'Ativo' : 'Inativo'}
            variant={r.mustChangePassword ? 'warning' : r.active ? 'success' : 'neutral'}
          />
        ),
      },
      {
        key: 'actions',
        header: 'Ações',
        render: (r) => (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openEditUser(r)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Editar / Permissões
            </button>
            <button
              type="button"
              onClick={() => {
                setResetTarget(r);
                setResetResult(null);
                setCopiedSecret(false);
              }}
              className="rounded-lg border border-[#0099E5]/30 bg-[#0099E5]/10 px-2.5 py-1 text-xs font-semibold text-[#007AB8] hover:bg-[#0099E5]/20 dark:border-[#0099E5]/40 dark:bg-[#0099E5]/15 dark:text-[#00D2FF]"
            >
              Redefinir senha
            </button>
          </div>
        ),
      },
    ],
    [],
  );

  const employeeColumns: DataTableColumn<EmployeeRecord>[] = useMemo(
    () => [
      {
        key: 'fullName',
        header: 'Funcionário',
        sortable: true,
        sortValue: (r) => r.fullName,
        csvValue: (r) => r.fullName,
        render: (r) => (
          <div>
            <p className="font-semibold text-[#0B1E38] dark:text-slate-100">{r.fullName}</p>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              {r.cpf ? formatCPF(r.cpf) : 'CPF não informado'}
            </p>
          </div>
        ),
      },
      {
        key: 'jobTitle',
        header: 'Função no Buffet',
        sortable: true,
        sortValue: (r) => r.jobTitle,
        csvValue: (r) => r.jobTitle,
        render: (r) => r.jobTitle,
      },
      {
        key: 'loginStatus',
        header: 'Acesso ao Sistema',
        csvValue: (r) => (r.user ? r.user.email : 'Sem login'),
        render: (r) =>
          r.user ? (
            <StatusBadge label={`Conta: ${r.user.email}`} variant="success" />
          ) : (
            <StatusBadge label="Sem login automático" variant="neutral" />
          ),
      },
      {
        key: 'actions',
        header: 'Ações',
        render: (r) => (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openEditEmployee(r)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Editar
            </button>
            {!r.user && (
              <button
                type="button"
                onClick={() => {
                  const defaultRole = roles.find((rl) => rl.slug === 'comercial') ?? roles[0];
                  setEditingUser(null);
                  setUserName(r.fullName);
                  setUserCpf(r.cpf ? formatCPF(r.cpf) : '');
                  setUserEmail(r.email);
                  setUserPhone(r.phone);
                  setUserPassword('');
                  setUserRoleId(defaultRole?.id ?? '');
                  setUserEmployeeId(r.id);
                  setUserActive(true);
                  setUserMustChange(true);
                  setUserOverrides({});
                  setSubTab('users');
                  setUserFormOpen(true);
                }}
                className="rounded-lg border border-[#0099E5]/30 bg-[#0099E5]/10 px-2.5 py-1 text-xs font-semibold text-[#007AB8] hover:bg-[#0099E5]/20 dark:border-[#0099E5]/40 dark:bg-[#0099E5]/15 dark:text-[#00D2FF]"
              >
                Criar conta de acesso
              </button>
            )}
          </div>
        ),
      },
    ],
    [roles],
  );

  const selectedRoleForUser = roles.find((r) => r.id === userRoleId);

  return (
    <div className="space-y-4">
      <InlineHelp text="Cadastrar um funcionário não cria acesso ao sistema automaticamente. O Dono decide quem recebe conta de login e quais módulos e ações cada pessoa pode acessar." />

      <Tabs
        activeId={subTab}
        onChange={setSubTab}
        items={[
          {
            id: 'users',
            label: 'Contas de Usuário',
            count: users.length,
            content: (
              <div className="space-y-4">
                <SectionCard
                  title="Usuários com acesso ao ZiNC Buffet"
                  description="Defina perfil, permissões individuais por módulo/ação e realize redefinições seguras de senha."
                  actions={
                    <button
                      type="button"
                      onClick={openNewUser}
                      className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>Nova conta de acesso</span>
                    </button>
                  }
                >
                  {loading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-10 w-full" />
                      <Skeleton className="h-12 w-full" />
                    </div>
                  ) : (
                    <DataTable
                      rows={users}
                      columns={userColumns}
                      rowKey={(r) => r.id}
                      searchPlaceholder="Buscar usuário por nome ou e-mail..."
                      searchPredicate={(r, q) =>
                        r.name.toLowerCase().includes(q) ||
                        r.email.toLowerCase().includes(q) ||
                        r.roleName.toLowerCase().includes(q)
                      }
                      emptyTitle="Nenhum usuário cadastrado"
                      emptyDescription="Crie uma conta de acesso para sua equipe."
                    />
                  )}
                </SectionCard>

                {/* Modal Criar / Editar Usuário */}
                {userFormOpen && (
                  <SectionCard
                    title={editingUser ? `Editar conta — ${editingUser.name}` : 'Nova conta de usuário'}
                    description="Escolha o perfil base e personalize permissões individuais se necessário."
                  >
                    <form onSubmit={handleSaveUser} className="space-y-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <FormField label="Nome completo" htmlFor="u-name" required>
                          <input
                            id="u-name"
                            type="text"
                            required
                            value={userName}
                            onChange={(e) => setUserName(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <FormField label="E-mail de login" htmlFor="u-email" required>
                          <input
                            id="u-email"
                            type="email"
                            required
                            value={userEmail}
                            onChange={(e) => setUserEmail(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <FormField label="CPF" htmlFor="u-cpf">
                          <input
                            id="u-cpf"
                            type="text"
                            value={userCpf}
                            onChange={(e) => setUserCpf(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 font-mono text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <FormField label="Telefone" htmlFor="u-phone">
                          <input
                            id="u-phone"
                            type="text"
                            value={userPhone}
                            onChange={(e) => setUserPhone(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <FormField label="Perfil de acesso" htmlFor="u-role" required>
                          <select
                            id="u-role"
                            value={userRoleId}
                            disabled={editingUser?.isOwner}
                            onChange={(e) => setUserRoleId(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          >
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        </FormField>

                        <FormField label="Vincular a funcionário (opcional)" htmlFor="u-emp">
                          <select
                            id="u-emp"
                            value={userEmployeeId}
                            onChange={(e) => setUserEmployeeId(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          >
                            <option value="">Sem vínculo</option>
                            {employees
                              .filter((emp) => !emp.user || emp.id === editingUser?.employeeId)
                              .map((emp) => (
                                <option key={emp.id} value={emp.id}>
                                  {emp.fullName} — {emp.jobTitle}
                                </option>
                              ))}
                          </select>
                        </FormField>

                        {!editingUser && (
                          <FormField label="Senha inicial (mín. 8)" htmlFor="u-pass" required>
                            <input
                              id="u-pass"
                              type="password"
                              required
                              minLength={8}
                              value={userPassword}
                              onChange={(e) => setUserPassword(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-6">
                        {!editingUser?.isOwner && (
                          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#0B1E38] dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={userActive}
                              onChange={(e) => setUserActive(e.target.checked)}
                              className="h-4 w-4 accent-[#0099E5]"
                            />
                            <span>Conta ativa</span>
                          </label>
                        )}
                        {!editingUser && (
                          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#0B1E38] dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={userMustChange}
                              onChange={(e) => setUserMustChange(e.target.checked)}
                              className="h-4 w-4 accent-[#0099E5]"
                            />
                            <span>Exigir troca de senha no primeiro login</span>
                          </label>
                        )}
                      </div>

                      {!editingUser?.isOwner && (
                        <div className="space-y-3 border-t border-[#E2E8F0] pt-4 dark:border-slate-800">
                          <div>
                            <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                              Permissões individuais por módulo e ação
                            </h4>
                            <p className="text-xs text-[#64748B] dark:text-slate-400">
                              Por padrão o usuário herda o perfil ({selectedRoleForUser?.name}). Altere abaixo apenas o que desejar liberar ou bloquear individualmente.
                            </p>
                          </div>

                          <div className="max-h-72 space-y-3 overflow-y-auto rounded-[10px] border border-[#E2E8F0] p-3 dark:border-slate-800">
                            {MODULE_GROUPS.map((group) => (
                              <div key={group.module} className="space-y-1.5">
                                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                  {group.moduleLabel}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {group.permissions.map((perm) => {
                                    const inherited =
                                      selectedRoleForUser?.permissions.includes(perm.code) ??
                                      false;
                                    const state = userOverrides[perm.code] ?? 'inherit';
                                    return (
                                      <button
                                        key={perm.code}
                                        type="button"
                                        onClick={() => {
                                          const next =
                                            state === 'inherit'
                                              ? inherited
                                                ? 'deny'
                                                : 'allow'
                                              : 'inherit';
                                          setUserOverrides((prev) => ({
                                            ...prev,
                                            [perm.code]: next,
                                          }));
                                        }}
                                        title={perm.description}
                                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                                          state === 'allow'
                                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                                            : state === 'deny'
                                              ? 'border-rose-500 bg-rose-50 text-rose-900 line-through dark:bg-rose-950/60 dark:text-rose-200'
                                              : inherited
                                                ? 'border-[#0099E5]/40 bg-[#0099E5]/10 text-[#0B1E38] dark:border-[#0099E5]/50 dark:bg-[#0099E5]/15 dark:text-slate-100'
                                                : 'border-[#E2E8F0] bg-[#F4F7FA] text-[#64748B] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
                                        }`}
                                      >
                                        {perm.actionLabel}
                                        {state === 'allow'
                                          ? ' (+)'
                                          : state === 'deny'
                                            ? ' (−)'
                                            : ''}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => setUserFormOpen(false)}
                          className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={savingUser}
                          className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                        >
                          {savingUser ? 'Salvando...' : 'Salvar conta'}
                        </button>
                      </div>
                    </form>
                  </SectionCard>
                )}

                {/* Modal Redefinição segura pelo Dono */}
                {resetTarget && (
                  <SectionCard
                    title={`Redefinição de senha — ${resetTarget.name}`}
                    description="Confirme presencialmente ou por canal seguro a identidade do usuário antes de emitir o código."
                  >
                    <div className="space-y-4">
                      <InlineHelp text="A senha atual nunca é exibida. Escolha gerar um código de uso único (o funcionário informa na tela 'Esqueci minha senha') ou uma senha provisória (exige troca obrigatória ao entrar)." />

                      {!resetResult ? (
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            disabled={resetLoading}
                            onClick={() => void handleIssuePasswordReset('token')}
                            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8]"
                          >
                            <KeyRound className="h-4 w-4" />
                            <span>Gerar código de uso único (30 min)</span>
                          </button>

                          <button
                            type="button"
                            disabled={resetLoading}
                            onClick={() => void handleIssuePasswordReset('provisional_password')}
                            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            <UserCheck className="h-4 w-4 text-[#0099E5]" />
                            <span>Gerar senha provisória</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setResetTarget(null)}
                            className="min-h-[38px] rounded-lg px-4 py-1.5 text-sm font-semibold text-[#64748B] hover:bg-[#F1F5F9] dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            Fechar
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3 rounded-[10px] border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/40">
                          <p className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                            {resetResult.mode === 'token'
                              ? 'Código de uso único gerado (válido por 30 minutos):'
                              : 'Senha provisória gerada (troca obrigatória no próximo acesso):'}
                          </p>
                          <div className="flex flex-wrap items-center gap-3">
                            <code className="rounded-lg border border-emerald-300 bg-white px-4 py-2 font-mono text-lg font-bold tracking-wider text-[#0B1E38] dark:border-emerald-700 dark:bg-slate-950 dark:text-slate-100">
                              {resetResult.secret}
                            </code>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(resetResult.secret);
                                setCopiedSecret(true);
                              }}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                            >
                              {copiedSecret ? (
                                <>
                                  <Check className="h-4 w-4" />
                                  <span>Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-4 w-4" />
                                  <span>Copiar</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(null);
                                setResetResult(null);
                              }}
                              className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              Concluir
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </SectionCard>
                )}
              </div>
            ),
          },
          {
            id: 'employees',
            label: 'Funcionários',
            count: employees.length,
            content: (
              <div className="space-y-4">
                <SectionCard
                  title="Cadastro de funcionários do ZiNC Buffet"
                  description="Funcionários cadastrados aqui NÃO recebem conta de acesso nem área administrativa automaticamente."
                  actions={
                    <button
                      type="button"
                      onClick={openNewEmployee}
                      className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                    >
                      <Users className="h-4 w-4" aria-hidden="true" />
                      <span>Cadastrar funcionário</span>
                    </button>
                  }
                >
                  {loading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-10 w-full" />
                      <Skeleton className="h-12 w-full" />
                    </div>
                  ) : (
                    <DataTable
                      rows={employees}
                      columns={employeeColumns}
                      rowKey={(r) => r.id}
                      searchPlaceholder="Buscar funcionário por nome ou função..."
                      searchPredicate={(r, q) =>
                        r.fullName.toLowerCase().includes(q) ||
                        r.jobTitle.toLowerCase().includes(q)
                      }
                      emptyTitle="Nenhum funcionário cadastrado"
                      emptyDescription="Cadastre cozinheiros, garçons, consultores e equipe administrativa aqui."
                    />
                  )}
                </SectionCard>

                {empFormOpen && (
                  <SectionCard
                    title={
                      editingEmployee
                        ? `Editar funcionário — ${editingEmployee.fullName}`
                        : 'Novo funcionário'
                    }
                  >
                    <form onSubmit={handleSaveEmployee} className="space-y-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <FormField label="Nome completo" htmlFor="emp-f-name" required>
                          <input
                            id="emp-f-name"
                            type="text"
                            required
                            value={empName}
                            onChange={(e) => setEmpName(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <FormField label="Função no Buffet" htmlFor="emp-f-job" required>
                          <input
                            id="emp-f-job"
                            type="text"
                            required
                            value={empJobTitle}
                            onChange={(e) => setEmpJobTitle(e.target.value)}
                            placeholder="Ex.: Chef de Cozinha, Consultora, Garçom"
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <FormField label="CPF" htmlFor="emp-f-cpf">
                          <input
                            id="emp-f-cpf"
                            type="text"
                            value={empCpf}
                            onChange={(e) => setEmpCpf(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 font-mono text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <FormField label="E-mail" htmlFor="emp-f-email">
                          <input
                            id="emp-f-email"
                            type="email"
                            value={empEmail}
                            onChange={(e) => setEmpEmail(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <FormField label="Telefone / WhatsApp" htmlFor="emp-f-phone">
                          <input
                            id="emp-f-phone"
                            type="text"
                            value={empPhone}
                            onChange={(e) => setEmpPhone(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <FormField label="Observações" htmlFor="emp-f-notes">
                          <input
                            id="emp-f-notes"
                            type="text"
                            value={empNotes}
                            onChange={(e) => setEmpNotes(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>
                      </div>

                      <div className="flex justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => setEmpFormOpen(false)}
                          className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={savingEmp}
                          className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                        >
                          {savingEmp ? 'Salvando...' : 'Salvar funcionário'}
                        </button>
                      </div>
                    </form>
                  </SectionCard>
                )}
              </div>
            ),
          },
          {
            id: 'roles',
            label: 'Perfis e Matriz',
            count: roles.length,
            content: (
              <div className="space-y-4">
                <SectionCard
                  title="Perfis de acesso e matriz de permissões"
                  description="Perfis iniciais do ZiNC Buffet editáveis pelo Dono/Administrador."
                  actions={
                    canManageRoles && (
                      <button
                        type="button"
                        onClick={openNewRole}
                        className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Novo perfil</span>
                      </button>
                    )
                  }
                >
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {roles.map((r) => (
                      <div
                        key={r.id}
                        className="flex flex-col justify-between space-y-3 rounded-[10px] border border-[#E2E8F0] bg-[#F4F7FA]/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                              <Shield className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                              {r.name}
                            </span>
                            <StatusBadge
                              label={`${r.userCount} conta(s)`}
                              variant={r.isAdmin ? 'info' : 'neutral'}
                            />
                          </div>
                          <p className="mt-1.5 text-xs text-[#64748B] dark:text-slate-400">
                            {r.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                          <span className="font-mono text-xs text-[#64748B] tabular-nums">
                            {r.permissions.length} permissões
                          </span>
                          {canManageRoles && (
                            <button
                              type="button"
                              onClick={() => openEditRole(r)}
                              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              Editar matriz
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                {roleFormOpen && (
                  <SectionCard
                    title={editingRole ? `Matriz do perfil — ${editingRole.name}` : 'Novo perfil'}
                    description="Marque exatamente o que este perfil pode Ver, Criar, Editar, Excluir, Aprovar e Exportar."
                  >
                    <form onSubmit={handleSaveRole} className="space-y-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <FormField label="Nome do perfil" htmlFor="role-name" required>
                          <input
                            id="role-name"
                            type="text"
                            required
                            value={roleName}
                            onChange={(e) => setRoleName(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <FormField label="Descrição" htmlFor="role-desc">
                          <input
                            id="role-desc"
                            type="text"
                            value={roleDesc}
                            onChange={(e) => setRoleDesc(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>
                      </div>

                      <div className="overflow-x-auto rounded-[10px] border border-[#E2E8F0] dark:border-slate-800">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="bg-[#F1F5F9] text-[#0B1E38] dark:bg-slate-900 dark:text-slate-300">
                            <tr>
                              <th className="px-4 py-2.5 font-semibold">Módulo do ZiNC Buffet</th>
                              <th className="px-4 py-2.5 font-semibold">Ações permitidas</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                            {MODULE_GROUPS.map((group) => (
                              <tr key={group.module}>
                                <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-[#0B1E38] dark:text-slate-100">
                                  {group.moduleLabel}
                                </td>
                                <td className="px-4 py-2.5">
                                  <div className="flex flex-wrap gap-3">
                                    {group.permissions.map((perm) => {
                                      const checked = rolePerms.has(perm.code);
                                      return (
                                        <label
                                          key={perm.code}
                                          className="inline-flex cursor-pointer items-center gap-1.5"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            disabled={editingRole?.slug === 'dono'}
                                            onChange={(e) => {
                                              const next = new Set(rolePerms);
                                              if (e.target.checked) next.add(perm.code);
                                              else next.delete(perm.code);
                                              setRolePerms(next);
                                            }}
                                            className="h-4 w-4 accent-[#0099E5]"
                                          />
                                          <span>{perm.actionLabel}</span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => setRoleFormOpen(false)}
                          className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={savingRole}
                          className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                        >
                          {savingRole ? 'Salvando...' : 'Salvar perfil'}
                        </button>
                      </div>
                    </form>
                  </SectionCard>
                )}
              </div>
            ),
          },
          {
            id: 'audit',
            label: 'Auditoria',
            count: auditLogs.length,
            content: (
              <SectionCard
                title="Trilha de auditoria do ZiNC Buffet"
                description="Registra logins, falhas, alterações cadastrais, mudanças de permissões e redefinições de senha com usuário e data/hora."
                actions={
                  <button
                    type="button"
                    onClick={() => void loadAll()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Atualizar</span>
                  </button>
                }
              >
                {!canAudit ? (
                  <p className="text-sm text-[#64748B]">
                    Seu perfil não possui permissão para visualizar a auditoria detalhada.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <input
                      type="search"
                      value={auditFilter}
                      onChange={(e) => setAuditFilter(e.target.value)}
                      placeholder="Filtrar auditoria por usuário, ação ou resumo..."
                      className="min-h-[38px] w-full max-w-md rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <div className="max-h-[480px] space-y-2.5 overflow-y-auto pr-1">
                      {auditLogs
                        .filter((entry) => {
                          const q = auditFilter.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            entry.summary.toLowerCase().includes(q) ||
                            entry.actorName.toLowerCase().includes(q) ||
                            entry.action.toLowerCase().includes(q)
                          );
                        })
                        .map((entry) => (
                          <div
                            key={entry.id}
                            className="space-y-1.5 rounded-[10px] border border-[#E2E8F0] bg-[#F4F7FA]/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1E38] dark:text-slate-100">
                                <History className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                                {entry.summary}
                              </span>
                              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                                {formatDateTimeBR(entry.createdAt)}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                              Por: <strong>{entry.actorName}</strong> ({entry.actorEmail || 'sistema'}) · Ação:{' '}
                              <code>{entry.action}</code> · Entidade: {entry.entityType}
                            </p>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </SectionCard>
            ),
          },
        ]}
      />
    </div>
  );
}

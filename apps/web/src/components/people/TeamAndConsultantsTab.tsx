import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  COMMISSION_STATUSES,
  COMMISSION_STATUS_LABELS,
  EMPLOYMENT_TYPES,
  EMPLOYMENT_TYPE_LABELS,
  STAFF_ROLES,
  STAFF_ROLE_LABELS,
  calculateCommissionCents,
  formatBRL,
  formatCPF,
  formatCommissionPercent,
  formatDateBR,
  isValidCPF,
  onlyDigits,
  type CommissionStatus,
  type EmploymentType,
  type StaffAvailability,
  type StaffRole,
} from '@zinc/shared';
import {
  Award,
  BadgeCheck,
  Calendar,
  CheckCircle2,
  ChefHat,
  Paperclip,
  Plus,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError } from '../../lib/api';
import { AttachmentManager } from '../attachments/AttachmentManager';
import {
  ConfirmDialog,
  DataTable,
  DatePicker,
  FormField,
  InlineHelp,
  MoneyInput,
  SectionCard,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
  useToast,
  type DataTableColumn,
} from '../ui';

interface UserOption {
  id: string;
  name: string;
  email: string;
  employeeId: string | null;
}

interface ClientSimpleOption {
  id: string;
  fullName: string;
}

interface TeamMemberRecord {
  id: string;
  fullName: string;
  cpf: string;
  email: string;
  phone: string;
  staffRole: StaffRole;
  jobTitle: string;
  employmentType: EmploymentType;
  dailyRateCents: number;
  pixKey: string;
  availability: StaffAvailability;
  documentsNotes: string;
  notes: string;
  active: boolean;
  userId: string | null;
  user: { id: string; name: string; email: string; active: boolean } | null;
  attachmentsCount: number;
}

interface ConsultantRecord {
  id: string;
  name: string;
  cpf: string;
  email: string;
  phone: string;
  commissionPercentBps: number;
  employeeId: string | null;
  employee: { id: string; fullName: string; jobTitle: string } | null;
  userId: string | null;
  user: { id: string; name: string; email: string } | null;
  notes: string;
  active: boolean;
  commissionsCount: number;
  totalPredictedCents: number;
  totalClosedCents: number;
  totalPaidCents: number;
}

interface CommissionRecord {
  id: string;
  consultantId: string;
  consultant: { id: string; name: string };
  clientId: string | null;
  client: { id: string; fullName: string } | null;
  eventTitle: string;
  eventDate: string;
  proposalCode: string;
  contractCode: string;
  baseAmountCents: number;
  commissionPercentBps: number;
  commissionAmountCents: number;
  status: CommissionStatus;
  paymentMethod: string;
  notes: string;
  closedAt: string | null;
  paidAt: string | null;
}

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function commissionStatusVariant(status: CommissionStatus) {
  if (status === 'paga') return 'success' as const;
  if (status === 'fechada') return 'info' as const;
  if (status === 'cancelada') return 'danger' as const;
  return 'warning' as const;
}

export function TeamAndConsultantsTab() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreateTeam = hasPermission('team:create') || hasPermission('admin:users');
  const canEditTeam = hasPermission('team:edit') || hasPermission('admin:users');
  const canDeleteTeam = hasPermission('team:delete') || hasPermission('admin:users');
  const canManageConsultants =
    hasPermission('consultants:create') ||
    hasPermission('consultants:edit') ||
    hasPermission('team:create');
  const canApproveCommissions =
    hasPermission('consultants:approve') ||
    hasPermission('team:approve') ||
    hasPermission('finance:approve');

  const [subTab, setSubTab] = useState('equipe');
  const [loading, setLoading] = useState(true);
  const [team, setTeam] = useState<TeamMemberRecord[]>([]);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [consultants, setConsultants] = useState<ConsultantRecord[]>([]);
  const [commissions, setCommissions] = useState<CommissionRecord[]>([]);
  const [clientOptions, setClientOptions] = useState<ClientSimpleOption[]>([]);
  const [filterDate, setFilterDate] = useState('');

  // Modal Equipe
  const [teamEditorOpen, setTeamEditorOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<TeamMemberRecord | null>(null);
  const [memberModalTab, setMemberModalTab] = useState('dados');
  const [tmName, setTmName] = useState('');
  const [tmCpf, setTmCpf] = useState('');
  const [tmEmail, setTmEmail] = useState('');
  const [tmPhone, setTmPhone] = useState('');
  const [tmRole, setTmRole] = useState<StaffRole>('garcom');
  const [tmJobTitle, setTmJobTitle] = useState('');
  const [tmEmployment, setTmEmployment] = useState<EmploymentType>('diarista_freelancer');
  const [tmDailyRateCents, setTmDailyRateCents] = useState(0);
  const [tmPixKey, setTmPixKey] = useState('');
  const [tmWeekdays, setTmWeekdays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [tmBlockedDatesText, setTmBlockedDatesText] = useState('');
  const [tmAvailableDatesText, setTmAvailableDatesText] = useState('');
  const [tmDocumentsNotes, setTmDocumentsNotes] = useState('');
  const [tmNotes, setTmNotes] = useState('');
  const [tmUserId, setTmUserId] = useState('');
  const [tmActive, setTmActive] = useState(true);
  const [savingMember, setSavingMember] = useState(false);
  const [deleteMemberTarget, setDeleteMemberTarget] = useState<TeamMemberRecord | null>(null);

  // Modal Consultor
  const [consultantModalOpen, setConsultantModalOpen] = useState(false);
  const [editingConsultant, setEditingConsultant] = useState<ConsultantRecord | null>(null);
  const [coName, setCoName] = useState('');
  const [coCpf, setCoCpf] = useState('');
  const [coEmail, setCoEmail] = useState('');
  const [coPhone, setCoPhone] = useState('');
  const [coPercentStr, setCoPercentStr] = useState('3,00');
  const [coEmployeeId, setCoEmployeeId] = useState('');
  const [coUserId, setCoUserId] = useState('');
  const [coNotes, setCoNotes] = useState('');
  const [coActive, setCoActive] = useState(true);
  const [savingConsultant, setSavingConsultant] = useState(false);

  // Modal Comissão
  const [commissionModalOpen, setCommissionModalOpen] = useState(false);
  const [editingCommission, setEditingCommission] = useState<CommissionRecord | null>(null);
  const [cmConsultantId, setCmConsultantId] = useState('');
  const [cmClientId, setCmClientId] = useState('');
  const [cmEventTitle, setCmEventTitle] = useState('');
  const [cmEventDate, setCmEventDate] = useState('');
  const [cmProposalCode, setCmProposalCode] = useState('');
  const [cmContractCode, setCmContractCode] = useState('');
  const [cmBaseCents, setCmBaseCents] = useState(0);
  const [cmPercentStr, setCmPercentStr] = useState('3,00');
  const [cmStatus, setCmStatus] = useState<CommissionStatus>('prevista');
  const [cmPaymentMethod, setCmPaymentMethod] = useState('Pix');
  const [cmNotes, setCmNotes] = useState('');
  const [savingCommission, setSavingCommission] = useState(false);

  const loadAll = useCallback(async (dateFilter?: string) => {
    setLoading(true);
    try {
      const teamUrl = dateFilter ? `/api/v1/team?date=${encodeURIComponent(dateFilter)}` : '/api/v1/team';
      const [teamData, usersData, consultantsData, commissionsData, clientsData] =
        await Promise.all([
          apiFetch<TeamMemberRecord[]>(teamUrl),
          apiFetch<UserOption[]>('/api/v1/team/user-options').catch(() => []),
          apiFetch<ConsultantRecord[]>('/api/v1/consultants').catch(() => []),
          apiFetch<CommissionRecord[]>('/api/v1/commissions').catch(() => []),
          apiFetch<ClientSimpleOption[]>('/api/v1/clients').catch(() => []),
        ]);
      setTeam(teamData);
      setUserOptions(usersData);
      setConsultants(consultantsData);
      setCommissions(commissionsData);
      setClientOptions(clientsData);
      setSelectedMember((prev) => (prev ? teamData.find((m) => m.id === prev.id) ?? null : null));
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Erro ao carregar equipe e consultores.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    const teamUrl = filterDate ? `/api/v1/team?date=${encodeURIComponent(filterDate)}` : '/api/v1/team';
    Promise.all([
      apiFetch<TeamMemberRecord[]>(teamUrl),
      apiFetch<UserOption[]>('/api/v1/team/user-options').catch(() => []),
      apiFetch<ConsultantRecord[]>('/api/v1/consultants').catch(() => []),
      apiFetch<CommissionRecord[]>('/api/v1/commissions').catch(() => []),
      apiFetch<ClientSimpleOption[]>('/api/v1/clients').catch(() => []),
    ])
      .then(([teamData, usersData, consultantsData, commissionsData, clientsData]) => {
        if (!active) return;
        setTeam(teamData);
        setUserOptions(usersData);
        setConsultants(consultantsData);
        setCommissions(commissionsData);
        setClientOptions(clientsData);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof ApiClientError ? err.message : 'Erro ao carregar dados da equipe.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filterDate, showToast]);

  const openTeamEditor = (member: TeamMemberRecord | null, tab = 'dados') => {
    setSelectedMember(member);
    setMemberModalTab(tab);
    if (!member) {
      setTmName('');
      setTmCpf('');
      setTmEmail('');
      setTmPhone('');
      setTmRole('garcom');
      setTmJobTitle('');
      setTmEmployment('diarista_freelancer');
      setTmDailyRateCents(18000);
      setTmPixKey('');
      setTmWeekdays([0, 1, 2, 3, 4, 5, 6]);
      setTmBlockedDatesText('');
      setTmAvailableDatesText('');
      setTmDocumentsNotes('');
      setTmNotes('');
      setTmUserId('');
      setTmActive(true);
    } else {
      setTmName(member.fullName);
      setTmCpf(member.cpf ? formatCPF(member.cpf) : '');
      setTmEmail(member.email);
      setTmPhone(member.phone);
      setTmRole((member.staffRole as StaffRole) || 'garcom');
      setTmJobTitle(member.jobTitle);
      setTmEmployment((member.employmentType as EmploymentType) || 'diarista_freelancer');
      setTmDailyRateCents(member.dailyRateCents);
      setTmPixKey(member.pixKey);
      setTmWeekdays(member.availability.weekdays);
      setTmBlockedDatesText(member.availability.blockedDates.join(', '));
      setTmAvailableDatesText(member.availability.availableDates.join(', '));
      setTmDocumentsNotes(member.documentsNotes);
      setTmNotes(member.notes);
      setTmUserId(member.userId ?? '');
      setTmActive(member.active);
    }
    setTeamEditorOpen(true);
  };

  const toggleWeekday = (dayIdx: number) => {
    setTmWeekdays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort(),
    );
  };

  const handleSaveTeamMember = async (e: FormEvent) => {
    e.preventDefault();
    const cpfDigits = onlyDigits(tmCpf);
    if (cpfDigits && !isValidCPF(cpfDigits)) {
      showToast({ title: 'CPF inválido.', tone: 'error' });
      return;
    }

    const parseDatesList = (raw: string) =>
      raw
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));

    setSavingMember(true);
    try {
      const payload = {
        fullName: tmName,
        cpf: cpfDigits,
        email: tmEmail,
        phone: tmPhone,
        staffRole: tmRole,
        jobTitle: tmJobTitle.trim() || STAFF_ROLE_LABELS[tmRole],
        employmentType: tmEmployment,
        dailyRateCents: tmDailyRateCents,
        pixKey: tmPixKey,
        availability: {
          weekdays: tmWeekdays,
          blockedDates: parseDatesList(tmBlockedDatesText),
          availableDates: parseDatesList(tmAvailableDatesText),
        },
        documentsNotes: tmDocumentsNotes,
        notes: tmNotes,
        userId: tmUserId ? tmUserId : null,
        active: tmActive,
      };

      let saved: TeamMemberRecord;
      if (selectedMember) {
        saved = await apiFetch(`/api/v1/team/${selectedMember.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Cadastro do profissional atualizado.', tone: 'success' });
      } else {
        saved = await apiFetch('/api/v1/team', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({
          title: 'Profissional adicionado à equipe sem criar acesso automático.',
          tone: 'success',
        });
      }
      await loadAll(filterDate);
      setSelectedMember(saved);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar profissional.',
        tone: 'error',
      });
    } finally {
      setSavingMember(false);
    }
  };

  const handleDeleteMember = async () => {
    if (!deleteMemberTarget) return;
    try {
      await apiFetch(`/api/v1/team/${deleteMemberTarget.id}`, { method: 'DELETE' });
      showToast({ title: 'Profissional removido da equipe.', tone: 'success' });
      if (selectedMember?.id === deleteMemberTarget.id) {
        setTeamEditorOpen(false);
        setSelectedMember(null);
      }
      await loadAll(filterDate);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao remover profissional.',
        tone: 'error',
      });
    } finally {
      setDeleteMemberTarget(null);
    }
  };

  // Consultores
  const parsePercentToBps = (raw: string): number => {
    const num = Number(raw.replace(',', '.').replace(/[^\d.]/g, ''));
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.min(5000, Math.round(num * 100));
  };

  const openConsultantModal = (consultant: ConsultantRecord | null) => {
    setEditingConsultant(consultant);
    if (!consultant) {
      setCoName('');
      setCoCpf('');
      setCoEmail('');
      setCoPhone('');
      setCoPercentStr('3,00');
      setCoEmployeeId('');
      setCoUserId('');
      setCoNotes('');
      setCoActive(true);
    } else {
      setCoName(consultant.name);
      setCoCpf(consultant.cpf ? formatCPF(consultant.cpf) : '');
      setCoEmail(consultant.email);
      setCoPhone(consultant.phone);
      setCoPercentStr((consultant.commissionPercentBps / 100).toFixed(2).replace('.', ','));
      setCoEmployeeId(consultant.employeeId ?? '');
      setCoUserId(consultant.userId ?? '');
      setCoNotes(consultant.notes);
      setCoActive(consultant.active);
    }
    setConsultantModalOpen(true);
  };

  const handleSaveConsultant = async (e: FormEvent) => {
    e.preventDefault();
    const cpfDigits = onlyDigits(coCpf);
    if (cpfDigits && !isValidCPF(cpfDigits)) {
      showToast({ title: 'CPF do consultor inválido.', tone: 'error' });
      return;
    }

    setSavingConsultant(true);
    try {
      const payload = {
        name: coName,
        cpf: cpfDigits,
        email: coEmail,
        phone: coPhone,
        commissionPercentBps: parsePercentToBps(coPercentStr),
        employeeId: coEmployeeId || null,
        userId: coUserId || null,
        notes: coNotes,
        active: coActive,
      };
      if (editingConsultant) {
        await apiFetch(`/api/v1/consultants/${editingConsultant.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Consultor atualizado com sucesso.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/consultants', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Consultor comercial cadastrado.', tone: 'success' });
      }
      setConsultantModalOpen(false);
      await loadAll(filterDate);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar consultor.',
        tone: 'error',
      });
    } finally {
      setSavingConsultant(false);
    }
  };

  // Comissões
  const openCommissionModal = (com: CommissionRecord | null, defaultConsultantId?: string) => {
    setEditingCommission(com);
    if (!com) {
      const targetConsultant =
        consultants.find((c) => c.id === defaultConsultantId) ?? consultants[0];
      setCmConsultantId(targetConsultant?.id ?? '');
      setCmClientId('');
      setCmEventTitle('');
      setCmEventDate('');
      setCmProposalCode('');
      setCmContractCode('');
      setCmBaseCents(0);
      setCmPercentStr(
        ((targetConsultant?.commissionPercentBps ?? 300) / 100).toFixed(2).replace('.', ','),
      );
      setCmStatus('prevista');
      setCmPaymentMethod('Pix');
      setCmNotes('');
    } else {
      setCmConsultantId(com.consultantId);
      setCmClientId(com.clientId ?? '');
      setCmEventTitle(com.eventTitle);
      setCmEventDate(com.eventDate);
      setCmProposalCode(com.proposalCode);
      setCmContractCode(com.contractCode);
      setCmBaseCents(com.baseAmountCents);
      setCmPercentStr((com.commissionPercentBps / 100).toFixed(2).replace('.', ','));
      setCmStatus(com.status);
      setCmPaymentMethod(com.paymentMethod || 'Pix');
      setCmNotes(com.notes);
    }
    setCommissionModalOpen(true);
  };

  const previewCommissionCents = useMemo(
    () => calculateCommissionCents(cmBaseCents, parsePercentToBps(cmPercentStr)),
    [cmBaseCents, cmPercentStr],
  );

  const handleSaveCommission = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCommission(true);
    try {
      const payload = {
        consultantId: cmConsultantId,
        clientId: cmClientId || null,
        eventTitle: cmEventTitle,
        eventDate: cmEventDate,
        proposalCode: cmProposalCode,
        contractCode: cmContractCode,
        baseAmountCents: cmBaseCents,
        commissionPercentBps: parsePercentToBps(cmPercentStr),
        status: cmStatus,
        paymentMethod: cmPaymentMethod,
        notes: cmNotes,
      };
      if (editingCommission) {
        await apiFetch(`/api/v1/commissions/${editingCommission.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Comissão atualizada.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/commissions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Comissão lançada.', tone: 'success' });
      }
      setCommissionModalOpen(false);
      await loadAll(filterDate);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar comissão.',
        tone: 'error',
      });
    } finally {
      setSavingCommission(false);
    }
  };

  const handleBatchCloseCommissions = async (
    consultant: ConsultantRecord,
    targetStatus: 'fechada' | 'paga',
  ) => {
    try {
      const res = await apiFetch<{ updatedCount: number; totalAmountCents: number }>(
        `/api/v1/consultants/${consultant.id}/close-commissions`,
        {
          method: 'POST',
          body: JSON.stringify({ targetStatus, paymentMethod: 'Pix' }),
        },
      );
      if (res.updatedCount === 0) {
        showToast({
          title: 'Não há comissões elegíveis para esta ação.',
          tone: 'info',
        });
        return;
      }
      showToast({
        title: `${res.updatedCount} comissão(ões) atualizada(s) (${formatBRL(res.totalAmountCents)}).`,
        tone: 'success',
      });
      await loadAll(filterDate);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao fechar comissões.',
        tone: 'error',
      });
    }
  };

  // KPIs
  const teamStats = useMemo(() => {
    const activeMembers = team.filter((m) => m.active);
    const freelancers = activeMembers.filter((m) => m.employmentType === 'diarista_freelancer');
    const avgDaily =
      activeMembers.length > 0
        ? Math.round(
            activeMembers.reduce((sum, m) => sum + m.dailyRateCents, 0) / activeMembers.length,
          )
        : 0;
    return {
      total: activeMembers.length,
      freelancers: freelancers.length,
      avgDaily,
    };
  }, [team]);

  const commissionStats = useMemo(() => {
    let predicted = 0;
    let closed = 0;
    let paid = 0;
    for (const c of commissions) {
      if (c.status === 'prevista') predicted += c.commissionAmountCents;
      else if (c.status === 'fechada') closed += c.commissionAmountCents;
      else if (c.status === 'paga') paid += c.commissionAmountCents;
    }
    return { predicted, closed, paid };
  }, [commissions]);

  const teamColumns: DataTableColumn<TeamMemberRecord>[] = [
    {
      key: 'fullName',
      header: 'Profissional',
      sortable: true,
      sortValue: (m) => m.fullName.toLowerCase(),
      csvValue: (m) => m.fullName,
      render: (m) => (
        <div>
          <button
            type="button"
            onClick={() => openTeamEditor(m, 'dados')}
            className="text-left font-semibold text-[#0B1E38] hover:text-[#0099E5] dark:text-slate-100 dark:hover:text-[#00D2FF]"
          >
            {m.fullName}
          </button>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {m.phone || m.email || 'Sem contato'}
            {m.user ? ` · Acesso vinculado (${m.user.email})` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Função e Vínculo',
      sortable: true,
      sortValue: (m) => m.jobTitle,
      csvValue: (m) =>
        `${m.jobTitle} (${EMPLOYMENT_TYPE_LABELS[m.employmentType] || m.employmentType})`,
      render: (m) => (
        <div className="text-xs">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-200">{m.jobTitle}</p>
          <p className="text-[#64748B] dark:text-slate-400">
            {EMPLOYMENT_TYPE_LABELS[m.employmentType] || m.employmentType}
          </p>
        </div>
      ),
    },
    {
      key: 'dailyRateCents',
      header: 'Diária / Cachê',
      align: 'right',
      sortable: true,
      sortValue: (m) => m.dailyRateCents,
      csvValue: (m) => formatBRL(m.dailyRateCents),
      render: (m) => (
        <span className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
          {formatBRL(m.dailyRateCents)}
        </span>
      ),
    },
    {
      key: 'availability',
      header: 'Disponibilidade semanal',
      csvValue: (m) =>
        m.availability.weekdays.map((d) => WEEKDAY_LABELS[d]).join(', '),
      render: (m) => (
        <div className="text-xs text-[#64748B] dark:text-slate-400">
          <p>
            {m.availability.weekdays.length === 7
              ? 'Todos os dias'
              : m.availability.weekdays.map((d) => WEEKDAY_LABELS[d]).join(', ') || 'Sob consulta'}
          </p>
          {m.availability.blockedDates.length > 0 && (
            <p className="text-[#D97706] dark:text-amber-400">
              {m.availability.blockedDates.length} bloqueio(s)
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'active',
      header: 'Status',
      render: (m) => (
        <StatusBadge
          label={m.active ? 'Ativo' : 'Inativo'}
          variant={m.active ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (m) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => openTeamEditor(m, 'anexos')}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            title="Documentos"
          >
            <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{m.attachmentsCount}</span>
          </button>
          <button
            type="button"
            onClick={() => openTeamEditor(m, 'dados')}
            className="min-h-[34px] rounded-lg bg-[#0099E5]/12 px-3 py-1 text-xs font-semibold text-[#007AB8] hover:bg-[#0099E5]/20 dark:bg-[#0099E5]/20 dark:text-[#00D2FF]"
          >
            Editar
          </button>
        </div>
      ),
    },
  ];

  const commissionColumns: DataTableColumn<CommissionRecord>[] = [
    {
      key: 'consultant',
      header: 'Consultor / Evento',
      sortable: true,
      sortValue: (c) => c.consultant.name.toLowerCase(),
      csvValue: (c) => `${c.consultant.name} — ${c.eventTitle}`,
      render: (c) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">{c.eventTitle}</p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Consultor: {c.consultant.name}
            {c.client ? ` · Cliente: ${c.client.fullName}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'codes',
      header: 'Proposta / Contrato / Data',
      csvValue: (c) => `${c.proposalCode} ${c.contractCode} ${c.eventDate}`,
      render: (c) => (
        <div className="text-xs">
          <p className="font-mono">
            {c.proposalCode || '-'} / {c.contractCode || '-'}
          </p>
          <p className="text-[#64748B]">
            {c.eventDate ? formatDateBR(c.eventDate) : 'Data a definir'}
          </p>
        </div>
      ),
    },
    {
      key: 'baseAmountCents',
      header: 'Valor base',
      align: 'right',
      sortable: true,
      sortValue: (c) => c.baseAmountCents,
      csvValue: (c) => formatBRL(c.baseAmountCents),
      render: (c) => <span className="tabular-nums">{formatBRL(c.baseAmountCents)}</span>,
    },
    {
      key: 'commissionAmountCents',
      header: 'Comissão',
      align: 'right',
      sortable: true,
      sortValue: (c) => c.commissionAmountCents,
      csvValue: (c) =>
        `${formatBRL(c.commissionAmountCents)} (${formatCommissionPercent(c.commissionPercentBps)})`,
      render: (c) => (
        <div className="text-right tabular-nums">
          <p className="font-bold text-[#0B1E38] dark:text-slate-100">
            {formatBRL(c.commissionAmountCents)}
          </p>
          <p className="text-xs text-[#64748B]">
            {formatCommissionPercent(c.commissionPercentBps)}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Situação',
      sortable: true,
      sortValue: (c) => c.status,
      csvValue: (c) => COMMISSION_STATUS_LABELS[c.status],
      render: (c) => (
        <StatusBadge
          label={COMMISSION_STATUS_LABELS[c.status]}
          variant={commissionStatusVariant(c.status)}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (c) => (
        <button
          type="button"
          onClick={() => openCommissionModal(c)}
          className="min-h-[34px] rounded-lg bg-[#0099E5]/12 px-3 py-1 text-xs font-semibold text-[#007AB8] hover:bg-[#0099E5]/20 dark:bg-[#0099E5]/20 dark:text-[#00D2FF]"
        >
          Gerenciar
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <InlineHelp text="Cadastre toda a equipe operacional do ZiNC Buffet (garçons, copeiros, cozinheiros, churrasqueiros, bartenders, recepção, recreação, motoristas e limpeza) e os consultores comerciais com suas comissões. As escalas automáticas por festa entram na Etapa 12." />

      <Tabs
        activeId={subTab}
        onChange={setSubTab}
        items={[
          {
            id: 'equipe',
            label: `Equipe e Freelancers (${team.length})`,
            content: (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <StatCard
                    label="Profissionais ativos"
                    value={String(teamStats.total)}
                    helper="Integrado ao cadastro de funcionários"
                    icon={ChefHat}
                  />
                  <StatCard
                    label="Diaristas e freelancers"
                    value={String(teamStats.freelancers)}
                    helper="Equipe flexível por evento"
                    icon={Users}
                    tone="primary"
                  />
                  <StatCard
                    label="Diária / cachê médio"
                    value={formatBRL(teamStats.avgDaily)}
                    helper="Valor médio de referência"
                    icon={Wallet}
                    tone="success"
                  />
                </div>

                <SectionCard
                  title="Equipe e Freelancers de Eventos"
                  description="Função no Buffet, vínculo (CLT, MEI, diarista/freelancer), valor da diária, disponibilidade por data e documentos."
                  actions={
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                        <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                          Disponíveis em:
                        </span>
                        <div className="w-40">
                          <DatePicker
                            value={filterDate}
                            onChange={setFilterDate}
                            ariaLabel="Filtrar disponibilidade por data"
                          />
                        </div>
                        {filterDate && (
                          <button
                            type="button"
                            onClick={() => setFilterDate('')}
                            className="text-xs font-semibold text-[#0099E5] hover:underline dark:text-[#00D2FF]"
                          >
                            Limpar
                          </button>
                        )}
                      </div>

                      {canCreateTeam && (
                        <button
                          type="button"
                          onClick={() => openTeamEditor(null, 'dados')}
                          className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#007AB8]"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>Novo profissional</span>
                        </button>
                      )}
                    </div>
                  }
                >
                  {loading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-12 w-full rounded-lg" />
                      <Skeleton className="h-56 w-full rounded-lg" />
                    </div>
                  ) : (
                    <DataTable
                      rows={team}
                      columns={teamColumns}
                      rowKey={(m) => m.id}
                      searchPlaceholder="Buscar profissional por nome, função, CPF ou telefone..."
                      searchPredicate={(m, q) => {
                        const digits = onlyDigits(q);
                        return (
                          m.fullName.toLowerCase().includes(q) ||
                          m.jobTitle.toLowerCase().includes(q) ||
                          m.phone.toLowerCase().includes(q) ||
                          (digits.length > 0 && m.cpf.includes(digits))
                        );
                      }}
                      filterLabel="Vínculo"
                      filterOptions={EMPLOYMENT_TYPES.map((t) => ({
                        value: t,
                        label: EMPLOYMENT_TYPE_LABELS[t],
                      }))}
                      filterPredicate={(m, val) => m.employmentType === val}
                      csvFilename="equipe-freelancers-zinc-buffet.csv"
                      emptyTitle="Nenhum profissional encontrado"
                      emptyDescription="Cadastre garçons, cozinheiros, copeiros, bartenders e freelancers do ZiNC Buffet."
                      emptyActionLabel={canCreateTeam ? 'Cadastrar profissional' : undefined}
                      onEmptyAction={canCreateTeam ? () => openTeamEditor(null, 'dados') : undefined}
                    />
                  )}
                </SectionCard>
              </div>
            ),
          },
          {
            id: 'consultores',
            label: `Consultores e Comissões (${consultants.length})`,
            content: (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <StatCard
                    label="Comissões previstas"
                    value={formatBRL(commissionStats.predicted)}
                    helper="Aguardando fechamento"
                    icon={Award}
                    tone="warning"
                  />
                  <StatCard
                    label="Fechadas para pagamento"
                    value={formatBRL(commissionStats.closed)}
                    helper="Prontas para acerto financeiro"
                    icon={BadgeCheck}
                    tone="primary"
                  />
                  <StatCard
                    label="Comissões pagas"
                    value={formatBRL(commissionStats.paid)}
                    helper="Total quitado aos consultores"
                    icon={CheckCircle2}
                    tone="success"
                  />
                </div>

                <SectionCard
                  title="Consultores Comerciais"
                  description="Defina o percentual de comissão padrão por proposta fechada e contrato de evento e realize o fechamento."
                  actions={
                    canManageConsultants && (
                      <button
                        type="button"
                        onClick={() => openConsultantModal(null)}
                        className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Novo consultor</span>
                      </button>
                    )
                  }
                >
                  {consultants.length === 0 ? (
                    <p className="text-sm text-[#64748B] dark:text-slate-400">
                      Nenhum consultor comercial cadastrado ainda.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {consultants.map((co) => (
                        <div
                          key={co.id}
                          className="flex flex-col justify-between gap-3 rounded-[10px] border border-[#E2E8F0] bg-[#F4F7FA]/60 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                        >
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h4 className="font-bold text-[#0B1E38] dark:text-slate-100">
                                  {co.name}
                                </h4>
                                <p className="text-xs text-[#64748B]">
                                  Comissão padrão: {formatCommissionPercent(co.commissionPercentBps)}
                                </p>
                              </div>
                              <StatusBadge
                                label={co.active ? 'Ativo' : 'Inativo'}
                                variant={co.active ? 'success' : 'neutral'}
                              />
                            </div>
                            <div className="grid grid-cols-3 gap-2 pt-2 text-xs tabular-nums">
                              <div>
                                <p className="text-[#64748B]">Prevista</p>
                                <p className="font-semibold text-[#D97706] dark:text-amber-300">
                                  {formatBRL(co.totalPredictedCents)}
                                </p>
                              </div>
                              <div>
                                <p className="text-[#64748B]">Fechada</p>
                                <p className="font-semibold text-[#007AB8] dark:text-[#00D2FF]">
                                  {formatBRL(co.totalClosedCents)}
                                </p>
                              </div>
                              <div>
                                <p className="text-[#64748B]">Paga</p>
                                <p className="font-semibold text-[#059669] dark:text-emerald-300">
                                  {formatBRL(co.totalPaidCents)}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                            {canManageConsultants && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openCommissionModal(null, co.id)}
                                  className="min-h-[34px] rounded-lg bg-[#0099E5] px-3 py-1 text-xs font-semibold text-white hover:bg-[#007AB8]"
                                >
                                  + Lançar comissão
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openConsultantModal(co)}
                                  className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                >
                                  Editar
                                </button>
                              </>
                            )}
                            {canApproveCommissions && co.totalPredictedCents > 0 && (
                              <button
                                type="button"
                                onClick={() => handleBatchCloseCommissions(co, 'fechada')}
                                className="min-h-[34px] rounded-lg border border-[#0099E5]/30 bg-[#0099E5]/10 px-3 py-1 text-xs font-semibold text-[#007AB8] hover:bg-[#0099E5]/20 dark:border-[#0099E5]/40 dark:bg-[#0099E5]/15 dark:text-[#00D2FF]"
                              >
                                Fechar previstas
                              </button>
                            )}
                            {canApproveCommissions && co.totalClosedCents > 0 && (
                              <button
                                type="button"
                                onClick={() => handleBatchCloseCommissions(co, 'paga')}
                                className="min-h-[34px] rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                              >
                                Pagar fechadas
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>

                <SectionCard
                  title="Comissões por Proposta / Contrato de Evento"
                  description="Histórico de comissões previstas, fechadas e pagas por consultor comercial."
                  actions={
                    canManageConsultants &&
                    consultants.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openCommissionModal(null)}
                        className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <Plus className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                        <span>Lançar comissão</span>
                      </button>
                    )
                  }
                >
                  <DataTable
                    rows={commissions}
                    columns={commissionColumns}
                    rowKey={(c) => c.id}
                    searchPlaceholder="Buscar por consultor, festa, proposta ou contrato..."
                    searchPredicate={(c, q) =>
                      c.eventTitle.toLowerCase().includes(q) ||
                      c.consultant.name.toLowerCase().includes(q) ||
                      c.proposalCode.toLowerCase().includes(q) ||
                      c.contractCode.toLowerCase().includes(q)
                    }
                    filterLabel="Situação"
                    filterOptions={COMMISSION_STATUSES.map((s) => ({
                      value: s,
                      label: COMMISSION_STATUS_LABELS[s],
                    }))}
                    filterPredicate={(c, val) => c.status === val}
                    csvFilename="comissoes-consultores-zinc-buffet.csv"
                    emptyTitle="Nenhuma comissão lançada"
                    emptyDescription="Cadastre um consultor comercial e lance comissões por proposta fechada ou contrato."
                  />
                </SectionCard>
              </div>
            ),
          },
        ]}
      />

      {/* Modal Equipe / Freelancer */}
      {teamEditorOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={selectedMember ? selectedMember.fullName : 'Novo profissional'}
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                  {selectedMember ? selectedMember.fullName : 'Novo Profissional / Freelancer'}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Integrado à tabela de funcionários — o vínculo a login é opcional e nunca cria acesso automaticamente.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selectedMember && canDeleteTeam && (
                  <button
                    type="button"
                    onClick={() => setDeleteMemberTarget(selectedMember)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Inativar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTeamEditorOpen(false)}
                  aria-label="Fechar"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F1F5F9] hover:text-[#0B1E38] dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <Tabs
                activeId={memberModalTab}
                onChange={setMemberModalTab}
                items={[
                  {
                    id: 'dados',
                    label: 'Dados, Cachê e Disponibilidade',
                    content: (
                      <form onSubmit={handleSaveTeamMember} className="space-y-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <FormField label="Nome completo *" htmlFor="tm-name">
                            <input
                              id="tm-name"
                              required
                              type="text"
                              value={tmName}
                              onChange={(e) => setTmName(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="Função no Buffet *" htmlFor="tm-role">
                            <select
                              id="tm-role"
                              value={tmRole}
                              onChange={(e) => {
                                const next = e.target.value as StaffRole;
                                setTmRole(next);
                                setTmJobTitle(STAFF_ROLE_LABELS[next]);
                              }}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              {STAFF_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {STAFF_ROLE_LABELS[r]}
                                </option>
                              ))}
                            </select>
                          </FormField>

                          <FormField label="Vínculo *" htmlFor="tm-emp">
                            <select
                              id="tm-emp"
                              value={tmEmployment}
                              onChange={(e) => setTmEmployment(e.target.value as EmploymentType)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              {EMPLOYMENT_TYPES.map((t) => (
                                <option key={t} value={t}>
                                  {EMPLOYMENT_TYPE_LABELS[t]}
                                </option>
                              ))}
                            </select>
                          </FormField>

                          <FormField label="Valor da diária / cachê" htmlFor="tm-rate">
                            <MoneyInput
                              id="tm-rate"
                              valueCents={tmDailyRateCents}
                              onChangeCents={setTmDailyRateCents}
                            />
                          </FormField>

                          <FormField label="CPF" htmlFor="tm-cpf">
                            <input
                              id="tm-cpf"
                              type="text"
                              value={tmCpf}
                              onChange={(e) => setTmCpf(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 font-mono text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="Telefone / WhatsApp" htmlFor="tm-phone">
                            <input
                              id="tm-phone"
                              type="text"
                              value={tmPhone}
                              onChange={(e) => setTmPhone(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="E-mail" htmlFor="tm-email">
                            <input
                              id="tm-email"
                              type="email"
                              value={tmEmail}
                              onChange={(e) => setTmEmail(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="Chave Pix (para diárias)" htmlFor="tm-pix">
                            <input
                              id="tm-pix"
                              type="text"
                              value={tmPixKey}
                              onChange={(e) => setTmPixKey(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="Cargo / Título exibido" htmlFor="tm-jobtitle">
                            <input
                              id="tm-jobtitle"
                              type="text"
                              value={tmJobTitle}
                              onChange={(e) => setTmJobTitle(e.target.value)}
                              placeholder={STAFF_ROLE_LABELS[tmRole]}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>
                        </div>

                        {/* Disponibilidade por dia da semana e datas */}
                        <div className="space-y-3 rounded-[10px] border border-[#E2E8F0] p-3.5 dark:border-slate-800">
                          <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                            Disponibilidade semanal e datas específicas
                          </h4>
                          <div className="flex flex-wrap gap-2">
                            {WEEKDAY_LABELS.map((label, idx) => {
                              const activeDay = tmWeekdays.includes(idx);
                              return (
                                <button
                                  key={label}
                                  type="button"
                                  onClick={() => toggleWeekday(idx)}
                                  className={`min-h-[36px] rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                                    activeDay
                                      ? 'border-[#0099E5] bg-[#0099E5]/10 text-[#007AB8] dark:bg-[#0099E5]/20 dark:text-[#00D2FF]'
                                      : 'border-[#CBD5E1] bg-white text-[#64748B] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400'
                                  }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <FormField
                              label="Datas indisponíveis / folgas (AAAA-MM-DD, vírgula)"
                              htmlFor="tm-blocked"
                            >
                              <input
                                id="tm-blocked"
                                type="text"
                                value={tmBlockedDatesText}
                                onChange={(e) => setTmBlockedDatesText(e.target.value)}
                                placeholder="2026-12-24, 2026-12-31"
                                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </FormField>
                            <FormField
                              label="Datas extras disponíveis (AAAA-MM-DD, vírgula)"
                              htmlFor="tm-avail"
                            >
                              <input
                                id="tm-avail"
                                type="text"
                                value={tmAvailableDatesText}
                                onChange={(e) => setTmAvailableDatesText(e.target.value)}
                                placeholder="2026-12-20"
                                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </FormField>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <FormField
                            label="Vínculo opcional a usuário de login"
                            htmlFor="tm-userid"
                          >
                            <div className="flex items-center gap-2">
                              <UserCheck className="h-4 w-4 shrink-0 text-slate-400" />
                              <select
                                id="tm-userid"
                                value={tmUserId}
                                onChange={(e) => setTmUserId(e.target.value)}
                                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              >
                                <option value="">Sem conta de login vinculada</option>
                                {userOptions
                                  .filter(
                                    (u) => !u.employeeId || u.employeeId === selectedMember?.id,
                                  )
                                  .map((u) => (
                                    <option key={u.id} value={u.id}>
                                      {u.name} ({u.email})
                                    </option>
                                  ))}
                              </select>
                            </div>
                          </FormField>

                          <FormField label="Status" htmlFor="tm-active">
                            <select
                              id="tm-active"
                              value={tmActive ? 'true' : 'false'}
                              onChange={(e) => setTmActive(e.target.value === 'true')}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              <option value="true">Ativo</option>
                              <option value="false">Inativo</option>
                            </select>
                          </FormField>

                          <FormField
                            label="Documentos e certidões (CNH, ASO, MEI)"
                            htmlFor="tm-docs"
                          >
                            <input
                              id="tm-docs"
                              type="text"
                              value={tmDocumentsNotes}
                              onChange={(e) => setTmDocumentsNotes(e.target.value)}
                              placeholder="Ex.: CNH B válida até 2028; certificado manipulação de alimentos"
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField label="Observações" htmlFor="tm-notes">
                            <input
                              id="tm-notes"
                              type="text"
                              value={tmNotes}
                              onChange={(e) => setTmNotes(e.target.value)}
                              placeholder="Tamanho do uniforme, preferências..."
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>
                        </div>

                        {(selectedMember ? canEditTeam : canCreateTeam) && (
                          <div className="flex justify-end border-t border-[#E2E8F0] pt-4 dark:border-slate-800">
                            <button
                              type="submit"
                              disabled={savingMember}
                              className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                            >
                              {savingMember
                                ? 'Salvando...'
                                : selectedMember
                                  ? 'Salvar alterações'
                                  : 'Cadastrar profissional'}
                            </button>
                          </div>
                        )}
                      </form>
                    ),
                  },
                  ...(selectedMember
                    ? [
                        {
                          id: 'anexos',
                          label: `Documentos e Anexos (${selectedMember.attachmentsCount})`,
                          content: (
                            <AttachmentManager
                              entityType="Employee"
                              entityId={selectedMember.id}
                              canCreate={canEditTeam || canCreateTeam}
                              canDelete={canEditTeam || canDeleteTeam}
                              onChanged={() => {
                                loadAll(filterDate).catch(() => {});
                              }}
                            />
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Consultor Comercial */}
      {consultantModalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Consultor Comercial"
        >
          <div className="w-full max-w-xl rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-slate-800">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                {editingConsultant ? 'Editar Consultor Comercial' : 'Novo Consultor Comercial'}
              </h3>
              <button
                type="button"
                onClick={() => setConsultantModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F1F5F9] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveConsultant} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Nome do consultor *" htmlFor="co-name">
                  <input
                    id="co-name"
                    required
                    type="text"
                    value={coName}
                    onChange={(e) => setCoName(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Comissão padrão (%)" htmlFor="co-pct">
                  <input
                    id="co-pct"
                    required
                    type="text"
                    value={coPercentStr}
                    onChange={(e) => setCoPercentStr(e.target.value)}
                    placeholder="3,50"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="CPF" htmlFor="co-cpf">
                  <input
                    id="co-cpf"
                    type="text"
                    value={coCpf}
                    onChange={(e) => setCoCpf(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 font-mono text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Telefone / WhatsApp" htmlFor="co-phone">
                  <input
                    id="co-phone"
                    type="text"
                    value={coPhone}
                    onChange={(e) => setCoPhone(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="E-mail" htmlFor="co-email">
                  <input
                    id="co-email"
                    type="email"
                    value={coEmail}
                    onChange={(e) => setCoEmail(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Usuário vinculado (opcional)" htmlFor="co-user">
                  <select
                    id="co-user"
                    value={coUserId}
                    onChange={(e) => setCoUserId(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Sem vínculo</option>
                    {userOptions.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
              <FormField label="Observações" htmlFor="co-notes">
                <input
                  id="co-notes"
                  type="text"
                  value={coNotes}
                  onChange={(e) => setCoNotes(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConsultantModalOpen(false)}
                  className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingConsultant}
                  className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                >
                  {savingConsultant ? 'Salvando...' : 'Salvar consultor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Comissão */}
      {commissionModalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Lançamento de Comissão"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-slate-800">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                {editingCommission ? 'Gerenciar Comissão' : 'Lançar Comissão de Proposta / Contrato'}
              </h3>
              <button
                type="button"
                onClick={() => setCommissionModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F1F5F9] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCommission} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Consultor comercial *" htmlFor="cm-consultant">
                  <select
                    id="cm-consultant"
                    required
                    value={cmConsultantId}
                    onChange={(e) => setCmConsultantId(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {consultants.map((co) => (
                      <option key={co.id} value={co.id}>
                        {co.name} ({formatCommissionPercent(co.commissionPercentBps)})
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="Cliente vinculado (opcional)" htmlFor="cm-client">
                  <select
                    id="cm-client"
                    value={cmClientId}
                    onChange={(e) => setCmClientId(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Sem vínculo direto</option>
                    {clientOptions.map((cl) => (
                      <option key={cl.id} value={cl.id}>
                        {cl.fullName}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="Festa / Evento *" htmlFor="cm-title">
                  <input
                    id="cm-title"
                    required
                    type="text"
                    value={cmEventTitle}
                    onChange={(e) => setCmEventTitle(e.target.value)}
                    placeholder="Ex.: Casamento Júlia e Rafael"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>

                <FormField label="Data do evento" htmlFor="cm-date">
                  <DatePicker id="cm-date" value={cmEventDate} onChange={setCmEventDate} />
                </FormField>

                <FormField label="Código da proposta" htmlFor="cm-prop">
                  <input
                    id="cm-prop"
                    type="text"
                    value={cmProposalCode}
                    onChange={(e) => setCmProposalCode(e.target.value)}
                    placeholder="PROP-0001"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>

                <FormField label="Código do contrato" htmlFor="cm-cont">
                  <input
                    id="cm-cont"
                    type="text"
                    value={cmContractCode}
                    onChange={(e) => setCmContractCode(e.target.value)}
                    placeholder="CONT-0001"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>

                <FormField label="Valor base do contrato *" htmlFor="cm-base">
                  <MoneyInput
                    id="cm-base"
                    valueCents={cmBaseCents}
                    onChangeCents={setCmBaseCents}
                  />
                </FormField>

                <FormField label="Percentual aplicado (%)" htmlFor="cm-pct">
                  <input
                    id="cm-pct"
                    type="text"
                    value={cmPercentStr}
                    onChange={(e) => setCmPercentStr(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>

                <FormField label="Situação" htmlFor="cm-status">
                  <select
                    id="cm-status"
                    value={cmStatus}
                    onChange={(e) => setCmStatus(e.target.value as CommissionStatus)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {COMMISSION_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {COMMISSION_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="Forma de pagamento" htmlFor="cm-method">
                  <input
                    id="cm-method"
                    type="text"
                    value={cmPaymentMethod}
                    onChange={(e) => setCmPaymentMethod(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              <div className="rounded-[10px] border border-[#0099E5]/25 bg-[#0099E5]/6 px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-950/60">
                Valor calculado da comissão:{' '}
                <strong className="tabular-nums text-[#007AB8] dark:text-[#00D2FF]">
                  {formatBRL(previewCommissionCents)}
                </strong>
              </div>

              <FormField label="Observações" htmlFor="cm-notes">
                <input
                  id="cm-notes"
                  type="text"
                  value={cmNotes}
                  onChange={(e) => setCmNotes(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>

              {editingCommission && (
                <div className="border-t border-[#E2E8F0] pt-4 dark:border-slate-800">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#64748B]">
                    Comprovante de pagamento da comissão
                  </p>
                  <AttachmentManager
                    entityType="ConsultantCommission"
                    entityId={editingCommission.id}
                    canCreate={canManageConsultants || canApproveCommissions}
                    canDelete={canApproveCommissions}
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCommissionModalOpen(false)}
                  className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCommission}
                  className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                >
                  {savingCommission ? 'Salvando...' : 'Salvar comissão'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteMemberTarget)}
        danger
        title="Inativar profissional?"
        description={`"${deleteMemberTarget?.fullName}" será removido da equipe ativa (exclusão lógica).`}
        confirmLabel="Inativar profissional"
        onConfirm={handleDeleteMember}
        onCancel={() => setDeleteMemberTarget(null)}
      />
    </div>
  );
}

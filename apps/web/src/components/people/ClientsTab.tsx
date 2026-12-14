import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ADDRESS_TYPES,
  ADDRESS_TYPE_LABELS,
  CLIENT_EVENT_RECORD_STATUSES,
  CLIENT_EVENT_RECORD_STATUS_LABELS,
  CLIENT_ORIGINS,
  CLIENT_STATUSES,
  CLIENT_STATUS_LABELS,
  CLIENT_TYPES,
  formatBRL,
  formatCpfOrCnpj,
  formatDateBR,
  isValidCNPJ,
  isValidCPF,
  onlyDigits,
  type ClientAddressType,
  type ClientEventRecordStatus,
  type ClientPersonType,
  type ClientStatus,
} from '@zinc/shared';
import {
  AlertTriangle,
  CalendarPlus,
  Download,
  FileSpreadsheet,
  MapPin,
  Paperclip,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError, lookupCep } from '../../lib/api';
import { AttachmentManager } from '../attachments/AttachmentManager';
import { SpreadsheetImportModal } from '../import/SpreadsheetImportModal';
import {
  ConfirmDialog,
  DataTable,
  DatePicker,
  EmptyState,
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

interface ClientPhoneRecord {
  id?: string;
  label: string;
  number: string;
  digits?: string;
  isWhatsapp: boolean;
  isPrimary: boolean;
}

interface ClientAddressRecord {
  id?: string;
  type: ClientAddressType;
  label: string;
  zipCode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  isPrimary: boolean;
}

interface ClientEventRecord {
  id: string;
  title: string;
  eventType: string;
  eventDate: string;
  guestCount: number;
  venueName: string;
  status: ClientEventRecordStatus;
  proposalCode: string;
  contractCode: string;
  contractedAmountCents: number;
  paidAmountCents: number;
  pendingAmountCents: number;
  notes: string;
  createdAt: string;
}

interface ClientRecord {
  id: string;
  personType: ClientPersonType;
  fullName: string;
  tradeName: string;
  document: string;
  rgIe: string;
  birthDate: string;
  email: string;
  additionalEmails: string[];
  origin: string;
  tags: string[];
  creditLimitCents: number;
  status: ClientStatus;
  notes: string;
  anonymizedAt: string | null;
  phones: ClientPhoneRecord[];
  addresses: ClientAddressRecord[];
  events: ClientEventRecord[];
  eventStats: {
    totalEventsCount: number;
    proposalsCount: number;
    contractsCount: number;
    scheduledCount: number;
    completedCount: number;
    totalContractedCents: number;
    totalPaidCents: number;
    totalPendingCents: number;
  };
  attachmentsCount: number;
  createdAt: string;
  updatedAt: string;
}

interface DuplicateMatch {
  clientId: string;
  fullName: string;
  document: string;
  status: string;
  reasons: string[];
}

const EMPTY_PHONE = (): ClientPhoneRecord => ({
  label: 'Celular',
  number: '',
  isWhatsapp: true,
  isPrimary: true,
});

const EMPTY_ADDRESS = (): ClientAddressRecord => ({
  type: 'residencial',
  label: 'Principal',
  zipCode: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
  isPrimary: true,
});

const EVENT_TYPES_BUFFET = [
  'Aniversário infantil',
  '15 anos',
  'Casamento',
  'Bodas',
  'Corporativo',
  'Confraternização',
  'Formatura',
  'Outro evento',
];

function statusBadgeVariant(status: ClientStatus) {
  if (status === 'ativo') return 'success' as const;
  if (status === 'bloqueado_inadimplencia') return 'danger' as const;
  return 'warning' as const;
}

function eventStatusBadgeVariant(status: ClientEventRecordStatus) {
  if (status === 'agendado') return 'info' as const;
  if (status === 'realizado') return 'success' as const;
  if (status === 'cancelado') return 'danger' as const;
  return 'warning' as const;
}

export function ClientsTab() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('clients:create');
  const canEdit = hasPermission('clients:edit');
  const canDelete = hasPermission('clients:delete');
  const canExport = hasPermission('clients:export');

  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [importOpen, setImportOpen] = useState(false);

  // Modal/Drawer de cliente
  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<ClientRecord | null>(null);
  const [detailTab, setDetailTab] = useState('dados');

  // Campos do formulário de cliente
  const [personType, setPersonType] = useState<ClientPersonType>('PF');
  const [fullName, setFullName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [document, setDocument] = useState('');
  const [rgIe, setRgIe] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [email, setEmail] = useState('');
  const [additionalEmailsText, setAdditionalEmailsText] = useState('');
  const [phones, setPhones] = useState<ClientPhoneRecord[]>([EMPTY_PHONE()]);
  const [addresses, setAddresses] = useState<ClientAddressRecord[]>([EMPTY_ADDRESS()]);
  const [origin, setOrigin] = useState<string>('Indicação');
  const [tagsText, setTagsText] = useState('');
  const [creditLimitCents, setCreditLimitCents] = useState(0);
  const [status, setStatus] = useState<ClientStatus>('ativo');
  const [notes, setNotes] = useState('');
  const [savingClient, setSavingClient] = useState(false);
  const [cepLoadingIdx, setCepLoadingIdx] = useState<number | null>(null);
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicateMatch[]>([]);

  // Modal de exclusão / anonimização
  const [deleteTarget, setDeleteTarget] = useState<ClientRecord | null>(null);
  const [anonymizeTarget, setAnonymizeTarget] = useState<ClientRecord | null>(null);

  // Formulário de evento vinculado ao cliente
  const [eventFormOpen, setEventFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<ClientEventRecord | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evType, setEvType] = useState('Aniversário infantil');
  const [evDate, setEvDate] = useState('');
  const [evGuests, setEvGuests] = useState('80');
  const [evVenue, setEvVenue] = useState('');
  const [evStatus, setEvStatus] = useState<ClientEventRecordStatus>('orcamento');
  const [evProposalCode, setEvProposalCode] = useState('');
  const [evContractCode, setEvContractCode] = useState('');
  const [evContractedCents, setEvContractedCents] = useState(0);
  const [evPaidCents, setEvPaidCents] = useState(0);
  const [evNotes, setEvNotes] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);
  const [deleteEventTarget, setDeleteEventTarget] = useState<ClientEventRecord | null>(null);

  const loadClients = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<ClientRecord[]>('/api/v1/clients');
      setClients(data);
      setSelectedClient((prev) => (prev ? data.find((c) => c.id === prev.id) ?? null : null));
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao carregar clientes.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    apiFetch<ClientRecord[]>('/api/v1/clients')
      .then((data) => {
        if (active) setClients(data);
      })
      .catch((err) => {
        if (active) {
          showToast({
            title: err instanceof ApiClientError ? err.message : 'Erro ao carregar clientes.',
            tone: 'error',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  // Checagem de duplicidade em tempo real na mesma empresa
  useEffect(() => {
    if (!editorOpen) return;
    const docDigits = onlyDigits(document);
    const phoneNumbers = phones.map((p) => p.number).filter((n) => onlyDigits(n).length >= 8);
    if (!docDigits && phoneNumbers.length === 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      apiFetch<{ hasDuplicates: boolean; matches: DuplicateMatch[] }>(
        '/api/v1/clients/check-duplicates',
        {
          method: 'POST',
          body: JSON.stringify({
            excludeClientId: selectedClient?.id,
            document: docDigits,
            phones: phoneNumbers,
          }),
        },
        { silentDiagnostics: true },
      )
        .then((res) => setDuplicateMatches(res.matches))
        .catch(() => setDuplicateMatches([]));
    }, 350);

    return () => window.clearTimeout(timer);
  }, [editorOpen, document, phones, selectedClient?.id]);

  const activeDuplicates = useMemo(() => {
    if (!editorOpen) return [];
    const hasDoc = onlyDigits(document).length > 0;
    const hasPhone = phones.some((p) => onlyDigits(p.number).length >= 8);
    return hasDoc || hasPhone ? duplicateMatches : [];
  }, [editorOpen, document, phones, duplicateMatches]);

  const populateForm = (client: ClientRecord | null) => {
    setSelectedClient(client);
    if (!client) {
      setPersonType('PF');
      setFullName('');
      setTradeName('');
      setDocument('');
      setRgIe('');
      setBirthDate('');
      setEmail('');
      setAdditionalEmailsText('');
      setPhones([EMPTY_PHONE()]);
      setAddresses([EMPTY_ADDRESS()]);
      setOrigin('Indicação');
      setTagsText('');
      setCreditLimitCents(0);
      setStatus('ativo');
      setNotes('');
      setDuplicateMatches([]);
      setDetailTab('dados');
      return;
    }
    setPersonType(client.personType);
    setFullName(client.fullName);
    setTradeName(client.tradeName);
    setDocument(client.document ? formatCpfOrCnpj(client.document) : '');
    setRgIe(client.rgIe);
    setBirthDate(client.birthDate);
    setEmail(client.email);
    setAdditionalEmailsText(client.additionalEmails.join(', '));
    setPhones(client.phones.length > 0 ? client.phones : [EMPTY_PHONE()]);
    setAddresses(client.addresses.length > 0 ? client.addresses : [EMPTY_ADDRESS()]);
    setOrigin(client.origin || 'Indicação');
    setTagsText(client.tags.join(', '));
    setCreditLimitCents(client.creditLimitCents);
    setStatus(client.status);
    setNotes(client.notes);
  };

  const openNewClient = () => {
    populateForm(null);
    setEditorOpen(true);
  };

  const openClientEditor = (client: ClientRecord, tab = 'dados') => {
    populateForm(client);
    setDetailTab(tab);
    setEditorOpen(true);
  };

  const handleCepLookup = async (idx: number) => {
    const addr = addresses[idx];
    if (!addr) return;
    const digits = onlyDigits(addr.zipCode);
    if (digits.length !== 8) {
      showToast({ title: 'Informe um CEP válido com 8 dígitos para buscar.', tone: 'warning' });
      return;
    }
    setCepLoadingIdx(idx);
    try {
      const res = await lookupCep(digits);
      if (!res) {
        showToast({
          title: 'CEP não localizado ou sem internet. Preencha o endereço manualmente abaixo.',
          tone: 'info',
        });
        return;
      }
      setAddresses((prev) =>
        prev.map((item, i) =>
          i === idx
            ? {
                ...item,
                street: res.street || item.street,
                neighborhood: res.neighborhood || item.neighborhood,
                city: res.city || item.city,
                state: res.state || item.state,
              }
            : item,
        ),
      );
      showToast({ title: 'Endereço preenchido pelo CEP.', tone: 'success' });
    } finally {
      setCepLoadingIdx(null);
    }
  };

  const docError = useMemo(() => {
    const digits = onlyDigits(document);
    if (!digits) return '';
    if (personType === 'PF' && !isValidCPF(digits)) {
      return 'CPF inválido.';
    }
    if (personType === 'PJ' && !isValidCNPJ(digits)) {
      return 'CNPJ inválido.';
    }
    return '';
  }, [personType, document]);

  const handleSaveClient = async (e: FormEvent) => {
    e.preventDefault();
    if (docError) {
      showToast({ title: docError, tone: 'error' });
      return;
    }

    const cleanedPhones = phones
      .map((p) => ({ ...p, number: p.number.trim() }))
      .filter((p) => p.number.length > 0);

    const cleanedAddresses = addresses.filter(
      (a) =>
        a.street.trim() ||
        a.zipCode.trim() ||
        a.city.trim() ||
        a.neighborhood.trim(),
    );

    const additionalEmails = additionalEmailsText
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    const tags = tagsText
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    setSavingClient(true);
    try {
      const payload = {
        personType,
        fullName,
        tradeName,
        document: onlyDigits(document),
        rgIe,
        birthDate: personType === 'PF' ? birthDate : '',
        email,
        additionalEmails,
        phones: cleanedPhones,
        addresses: cleanedAddresses,
        origin,
        tags,
        creditLimitCents,
        status,
        notes,
      };

      let saved: ClientRecord & { duplicateWarnings?: DuplicateMatch[] };
      if (selectedClient) {
        saved = await apiFetch(`/api/v1/clients/${selectedClient.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Cliente atualizado com sucesso.', tone: 'success' });
      } else {
        saved = await apiFetch('/api/v1/clients', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Cliente cadastrado com sucesso.', tone: 'success' });
      }

      if (saved.duplicateWarnings && saved.duplicateWarnings.length > 0) {
        showToast({
          title: `Atenção: já existe outro cliente com documento ou telefone igual (${saved.duplicateWarnings[0]!.fullName}).`,
          tone: 'warning',
        });
      }

      await loadClients();
      populateForm(saved);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar cliente.',
        tone: 'error',
      });
    } finally {
      setSavingClient(false);
    }
  };

  const handleDeleteClient = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/v1/clients/${deleteTarget.id}`, { method: 'DELETE' });
      showToast({ title: 'Cliente inativado com sucesso.', tone: 'success' });
      if (selectedClient?.id === deleteTarget.id) {
        setEditorOpen(false);
        setSelectedClient(null);
      }
      await loadClients();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao inativar cliente.',
        tone: 'error',
      });
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleExportLgpd = async (client: ClientRecord) => {
    try {
      const data = await apiFetch<Record<string, unknown>>(
        `/api/v1/clients/${client.id}/export`,
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = `dados-cliente-lgpd-${client.id}.json`;
      link.click();
      URL.revokeObjectURL(url);
      showToast({ title: 'Exportação LGPD baixada com sucesso.', tone: 'success' });
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao exportar dados.',
        tone: 'error',
      });
    }
  };

  const handleAnonymizeClient = async () => {
    if (!anonymizeTarget) return;
    try {
      await apiFetch(`/api/v1/clients/${anonymizeTarget.id}/anonymize`, {
        method: 'POST',
      });
      showToast({
        title: 'Dados pessoais do cliente anonimizados conforme LGPD.',
        tone: 'success',
      });
      await loadClients();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao anonimizar cliente.',
        tone: 'error',
      });
    } finally {
      setAnonymizeTarget(null);
    }
  };

  // Eventos vinculados ao cliente
  const openEventForm = (ev: ClientEventRecord | null) => {
    setEditingEvent(ev);
    if (!ev) {
      setEvTitle('');
      setEvType('Aniversário infantil');
      setEvDate('');
      setEvGuests('80');
      setEvVenue('');
      setEvStatus('orcamento');
      setEvProposalCode('');
      setEvContractCode('');
      setEvContractedCents(0);
      setEvPaidCents(0);
      setEvNotes('');
    } else {
      setEvTitle(ev.title);
      setEvType(ev.eventType);
      setEvDate(ev.eventDate);
      setEvGuests(String(ev.guestCount));
      setEvVenue(ev.venueName);
      setEvStatus(ev.status);
      setEvProposalCode(ev.proposalCode);
      setEvContractCode(ev.contractCode);
      setEvContractedCents(ev.contractedAmountCents);
      setEvPaidCents(ev.paidAmountCents);
      setEvNotes(ev.notes);
    }
    setEventFormOpen(true);
  };

  const handleSaveClientEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setSavingEvent(true);
    try {
      const payload = {
        title: evTitle,
        eventType: evType,
        eventDate: evDate,
        guestCount: Math.max(0, Number.parseInt(evGuests, 10) || 0),
        venueName: evVenue,
        status: evStatus,
        proposalCode: evProposalCode,
        contractCode: evContractCode,
        contractedAmountCents: evContractedCents,
        paidAmountCents: evPaidCents,
        notes: evNotes,
      };
      if (editingEvent) {
        await apiFetch(
          `/api/v1/clients/${selectedClient.id}/events/${editingEvent.id}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          },
        );
        showToast({ title: 'Evento do cliente atualizado.', tone: 'success' });
      } else {
        await apiFetch(`/api/v1/clients/${selectedClient.id}/events`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Evento vinculado ao cliente com sucesso.', tone: 'success' });
      }
      setEventFormOpen(false);
      await loadClients();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar vínculo de evento.',
        tone: 'error',
      });
    } finally {
      setSavingEvent(false);
    }
  };

  const handleDeleteClientEvent = async () => {
    if (!selectedClient || !deleteEventTarget) return;
    try {
      await apiFetch(
        `/api/v1/clients/${selectedClient.id}/events/${deleteEventTarget.id}`,
        { method: 'DELETE' },
      );
      showToast({ title: 'Vínculo de evento removido.', tone: 'success' });
      await loadClients();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao remover evento.',
        tone: 'error',
      });
    } finally {
      setDeleteEventTarget(null);
    }
  };

  // KPIs
  const metrics = useMemo(() => {
    let activeCount = 0;
    let totalContracted = 0;
    let totalPending = 0;
    let totalScheduled = 0;
    for (const c of clients) {
      if (c.status === 'ativo') activeCount += 1;
      totalContracted += c.eventStats.totalContractedCents;
      totalPending += c.eventStats.totalPendingCents;
      totalScheduled += c.eventStats.scheduledCount;
    }
    return { activeCount, totalContracted, totalPending, totalScheduled };
  }, [clients]);

  const columns: DataTableColumn<ClientRecord>[] = [
    {
      key: 'fullName',
      header: 'Cliente',
      sortable: true,
      sortValue: (c) => c.fullName.toLowerCase(),
      csvValue: (c) => c.fullName,
      render: (c) => (
        <div className="min-w-[180px]">
          <button
            type="button"
            onClick={() => openClientEditor(c, 'dados')}
            className="text-left font-semibold text-[#0B1E38] hover:text-[#0099E5] dark:text-slate-100 dark:hover:text-[#00D2FF]"
          >
            {c.fullName}
          </button>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {c.personType === 'PJ' ? 'Pessoa Jurídica' : 'Pessoa Física'}
            {c.tradeName ? ` · ${c.tradeName}` : ''}
            {c.origin ? ` · ${c.origin}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'document',
      header: 'CPF / CNPJ',
      sortable: true,
      sortValue: (c) => c.document,
      csvValue: (c) => (c.document ? formatCpfOrCnpj(c.document) : ''),
      render: (c) => (
        <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
          {c.document ? formatCpfOrCnpj(c.document) : 'Não informado'}
        </span>
      ),
    },
    {
      key: 'contact',
      header: 'Telefones e E-mail',
      csvValue: (c) =>
        `${c.phones[0]?.number ?? ''} ${c.email ? `(${c.email})` : ''}`.trim(),
      render: (c) => {
        const primaryPhone = c.phones.find((p) => p.isPrimary) ?? c.phones[0];
        return (
          <div className="text-xs">
            {primaryPhone ? (
              <p className="font-medium text-[#0B1E38] dark:text-slate-200">
                {primaryPhone.number}
                {primaryPhone.isWhatsapp ? ' (WhatsApp)' : ''}
                {c.phones.length > 1 ? ` +${c.phones.length - 1}` : ''}
              </p>
            ) : (
              <p className="text-slate-400">Sem telefone</p>
            )}
            {c.email && (
              <p className="text-[#64748B] dark:text-slate-400">{c.email}</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'events',
      header: 'Festas e Contratado',
      align: 'right',
      sortable: true,
      sortValue: (c) => c.eventStats.totalContractedCents,
      csvValue: (c) =>
        `${c.eventStats.totalEventsCount} evento(s) — ${formatBRL(c.eventStats.totalContractedCents)}`,
      render: (c) => (
        <button
          type="button"
          onClick={() => openClientEditor(c, 'eventos')}
          className="text-right hover:underline"
        >
          <p className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
            {formatBRL(c.eventStats.totalContractedCents)}
          </p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {c.eventStats.totalEventsCount} festa(s)
            {c.eventStats.totalPendingCents > 0
              ? ` · Pend.: ${formatBRL(c.eventStats.totalPendingCents)}`
              : ''}
          </p>
        </button>
      ),
    },
    {
      key: 'status',
      header: 'Situação',
      sortable: true,
      sortValue: (c) => c.status,
      csvValue: (c) => CLIENT_STATUS_LABELS[c.status],
      render: (c) => (
        <StatusBadge
          label={CLIENT_STATUS_LABELS[c.status]}
          variant={statusBadgeVariant(c.status)}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (c) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => openClientEditor(c, 'eventos')}
            className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Eventos ({c.eventStats.totalEventsCount})
          </button>
          <button
            type="button"
            onClick={() => openClientEditor(c, 'anexos')}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Documentos e anexos"
          >
            <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{c.attachmentsCount}</span>
          </button>
          <button
            type="button"
            onClick={() => openClientEditor(c, 'dados')}
            className="min-h-[34px] rounded-lg bg-[#0099E5]/12 px-3 py-1 text-xs font-semibold text-[#007AB8] hover:bg-[#0099E5]/20 dark:bg-[#0099E5]/20 dark:text-[#00D2FF]"
          >
            Abrir
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Clientes cadastrados"
          value={String(clients.length)}
          helper={`${metrics.activeCount} ativo(s) no ZiNC Buffet`}
          icon={Users}
        />
        <StatCard
          label="Festas agendadas"
          value={String(metrics.totalScheduled)}
          helper="Vínculos ativos por cliente"
          icon={CalendarPlus}
          tone="primary"
        />
        <StatCard
          label="Total contratado"
          value={formatBRL(metrics.totalContracted)}
          helper="Soma dos eventos vinculados"
          icon={FileSpreadsheet}
          tone="success"
        />
        <StatCard
          label="Saldo pendente"
          value={formatBRL(metrics.totalPending)}
          helper="Valores a receber em eventos"
          icon={ShieldAlert}
          tone={metrics.totalPending > 0 ? 'warning' : 'default'}
        />
      </div>

      <SectionCard
        title="Cadastro de Clientes (PF e PJ)"
        description="Busque rapidamente por nome, telefone ou CPF/CNPJ. Cadastre múltiplos telefones, endereços, festas vinculadas e documentos."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canCreate && (
              <>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                  <span>Importar CSV / Excel</span>
                </button>
                <button
                  type="button"
                  onClick={openNewClient}
                  className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#007AB8]"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Novo cliente</span>
                </button>
              </>
            )}
          </div>
        }
      >
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-64 w-full rounded-lg" />
          </div>
        ) : (
          <DataTable
            rows={clients}
            columns={columns}
            rowKey={(c) => c.id}
            searchPlaceholder="Buscar cliente por nome, telefone ou CPF/CNPJ..."
            searchPredicate={(c, q) => {
              const digits = onlyDigits(q);
              return (
                c.fullName.toLowerCase().includes(q) ||
                c.tradeName.toLowerCase().includes(q) ||
                c.email.toLowerCase().includes(q) ||
                (digits.length > 0 && c.document.includes(digits)) ||
                c.phones.some(
                  (p) =>
                    p.number.toLowerCase().includes(q) ||
                    (digits.length > 0 && onlyDigits(p.number).includes(digits)),
                )
              );
            }}
            filterLabel="Situação"
            filterOptions={CLIENT_STATUSES.map((s) => ({
              value: s,
              label: CLIENT_STATUS_LABELS[s],
            }))}
            filterPredicate={(c, val) => c.status === val}
            csvFilename="clientes-zinc-buffet.csv"
            emptyTitle="Nenhum cliente cadastrado"
            emptyDescription="Cadastre o primeiro cliente ou importe sua planilha CSV/Excel existente."
            emptyActionLabel={canCreate ? 'Cadastrar cliente' : undefined}
            onEmptyAction={canCreate ? openNewClient : undefined}
          />
        )}
      </SectionCard>

      {/* Modal / Painel completo de Cliente */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={selectedClient ? `Cliente ${selectedClient.fullName}` : 'Novo cliente'}
        >
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                  {selectedClient ? selectedClient.fullName : 'Novo Cliente — ZiNC Buffet'}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  {selectedClient
                    ? `${selectedClient.personType === 'PJ' ? 'Pessoa Jurídica' : 'Pessoa Física'} · ${selectedClient.eventStats.totalEventsCount} festa(s) vinculada(s)`
                    : 'Preencha os dados cadastrais, contatos, endereços e limite de crédito.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selectedClient && canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedClient)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Inativar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  aria-label="Fechar janela"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F1F5F9] hover:text-[#0B1E38] dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <Tabs
                activeId={detailTab}
                onChange={setDetailTab}
                items={[
                  {
                    id: 'dados',
                    label: 'Dados e Contatos',
                    content: (
                      <form onSubmit={handleSaveClient} className="space-y-4">
                        {activeDuplicates.length > 0 && (
                          <div className="rounded-[10px] border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                            <div className="flex items-start gap-3">
                              <AlertTriangle
                                className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]"
                                aria-hidden="true"
                              />
                              <div className="space-y-1">
                                <p className="font-bold">
                                  Aviso de possível duplicidade no ZiNC Buffet
                                </p>
                                <p className="text-xs">
                                  Já existe cliente cadastrado com o mesmo documento ou telefone nesta empresa:
                                </p>
                                <ul className="list-disc pl-5 text-xs font-medium">
                                  {activeDuplicates.map((m) => (
                                    <li key={m.clientId}>
                                      {m.fullName} — {m.reasons.join(' · ')}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Tipo PF/PJ e Situação */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <FormField label="Tipo de pessoa" htmlFor="client-person-type">
                            <div className="grid grid-cols-2 gap-2">
                              {CLIENT_TYPES.map((typeOpt) => (
                                <button
                                  key={typeOpt}
                                  type="button"
                                  onClick={() => setPersonType(typeOpt)}
                                  className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                                    personType === typeOpt
                                      ? 'border-[#0099E5] bg-[#0099E5]/10 text-[#007AB8] dark:bg-[#0099E5]/20 dark:text-[#00D2FF]'
                                      : 'border-[#CBD5E1] bg-white text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                                  }`}
                                >
                                  {typeOpt === 'PF' ? 'Pessoa Física (PF)' : 'Pessoa Jurídica (PJ)'}
                                </button>
                              ))}
                            </div>
                          </FormField>

                          <FormField label="Situação do cliente" htmlFor="client-status">
                            <select
                              id="client-status"
                              value={status}
                              onChange={(e) => setStatus(e.target.value as ClientStatus)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              {CLIENT_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {CLIENT_STATUS_LABELS[s]}
                                </option>
                              ))}
                            </select>
                          </FormField>

                          <FormField label="Origem do contato" htmlFor="client-origin">
                            <select
                              id="client-origin"
                              value={origin}
                              onChange={(e) => setOrigin(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              {CLIENT_ORIGINS.map((orig) => (
                                <option key={orig} value={orig}>
                                  {orig}
                                </option>
                              ))}
                              {!CLIENT_ORIGINS.includes(origin as (typeof CLIENT_ORIGINS)[number]) &&
                                origin && <option value={origin}>{origin}</option>}
                            </select>
                          </FormField>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <FormField
                            label={personType === 'PJ' ? 'Razão social *' : 'Nome completo *'}
                            htmlFor="client-fullname"
                          >
                            <input
                              id="client-fullname"
                              required
                              type="text"
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField
                            label={
                              personType === 'PJ'
                                ? 'Nome fantasia'
                                : 'Apelido / Como prefere ser chamado'
                            }
                            htmlFor="client-tradename"
                          >
                            <input
                              id="client-tradename"
                              type="text"
                              value={tradeName}
                              onChange={(e) => setTradeName(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField
                            label={personType === 'PJ' ? 'CNPJ' : 'CPF'}
                            htmlFor="client-doc"
                            error={docError}
                          >
                            <input
                              id="client-doc"
                              type="text"
                              value={document}
                              onChange={(e) => setDocument(e.target.value)}
                              placeholder={
                                personType === 'PJ' ? '00.000.000/0001-00' : '000.000.000-00'
                              }
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 font-mono text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField
                            label={personType === 'PJ' ? 'Inscrição Estadual' : 'RG'}
                            htmlFor="client-rgie"
                          >
                            <input
                              id="client-rgie"
                              type="text"
                              value={rgIe}
                              onChange={(e) => setRgIe(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          {personType === 'PF' && (
                            <FormField label="Data de nascimento" htmlFor="client-birth">
                              <DatePicker
                                id="client-birth"
                                value={birthDate}
                                onChange={setBirthDate}
                              />
                            </FormField>
                          )}

                          <FormField label="Limite de crédito" htmlFor="client-credit-limit">
                            <MoneyInput
                              id="client-credit-limit"
                              valueCents={creditLimitCents}
                              onChangeCents={setCreditLimitCents}
                            />
                          </FormField>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <FormField label="E-mail principal" htmlFor="client-email">
                            <input
                              id="client-email"
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="cliente@exemplo.com.br"
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <FormField
                            label="E-mails adicionais (separados por vírgula)"
                            htmlFor="client-extra-emails"
                          >
                            <input
                              id="client-extra-emails"
                              type="text"
                              value={additionalEmailsText}
                              onChange={(e) => setAdditionalEmailsText(e.target.value)}
                              placeholder="financeiro@empresa.com, conjuge@exemplo.com"
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>
                        </div>

                        {/* Vários telefones */}
                        <div className="space-y-3 rounded-[10px] border border-[#E2E8F0] p-3.5 dark:border-slate-800">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Phone className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                              <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                                Telefones e WhatsApp
                              </h4>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setPhones((prev) => [
                                  ...prev,
                                  {
                                    label: 'Recado',
                                    number: '',
                                    isWhatsapp: false,
                                    isPrimary: prev.length === 0,
                                  },
                                ])
                              }
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Adicionar telefone</span>
                            </button>
                          </div>

                          <div className="space-y-2.5">
                            {phones.map((phone, idx) => (
                              <div
                                key={idx}
                                className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center"
                              >
                                <input
                                  type="text"
                                  value={phone.label}
                                  onChange={(e) =>
                                    setPhones((prev) =>
                                      prev.map((p, i) =>
                                        i === idx ? { ...p, label: e.target.value } : p,
                                      ),
                                    )
                                  }
                                  placeholder="Etiqueta (ex.: Noiva, Financeiro)"
                                  className="sm:col-span-3 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                />
                                <input
                                  type="text"
                                  value={phone.number}
                                  onChange={(e) =>
                                    setPhones((prev) =>
                                      prev.map((p, i) =>
                                        i === idx ? { ...p, number: e.target.value } : p,
                                      ),
                                    )
                                  }
                                  placeholder="(11) 99999-9999"
                                  className="sm:col-span-4 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                />
                                <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium text-[#0B1E38] dark:text-slate-300">
                                  <input
                                    type="checkbox"
                                    checked={phone.isWhatsapp}
                                    onChange={(e) =>
                                      setPhones((prev) =>
                                        prev.map((p, i) =>
                                          i === idx ? { ...p, isWhatsapp: e.target.checked } : p,
                                        ),
                                      )
                                    }
                                    className="h-4 w-4 accent-[#0099E5]"
                                  />
                                  <span>WhatsApp</span>
                                </label>
                                <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium text-[#0B1E38] dark:text-slate-300">
                                  <input
                                    type="radio"
                                    name="client-primary-phone"
                                    checked={phone.isPrimary}
                                    onChange={() =>
                                      setPhones((prev) =>
                                        prev.map((p, i) => ({ ...p, isPrimary: i === idx })),
                                      )
                                    }
                                    className="h-4 w-4 accent-[#0099E5]"
                                  />
                                  <span>Principal</span>
                                </label>
                                <div className="sm:col-span-1 flex justify-end">
                                  {phones.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPhones((prev) => prev.filter((_, i) => i !== idx))
                                      }
                                      className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                      title="Remover telefone"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Vários endereços */}
                        <div className="space-y-3 rounded-[10px] border border-[#E2E8F0] p-3.5 dark:border-slate-800">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <MapPin className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                              <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                                Endereços (residencial, cobrança e salão/local do evento)
                              </h4>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setAddresses((prev) => [
                                  ...prev,
                                  {
                                    ...EMPTY_ADDRESS(),
                                    type: 'local_evento',
                                    label: 'Salão do evento',
                                    isPrimary: prev.length === 0,
                                  },
                                ])
                              }
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Adicionar endereço</span>
                            </button>
                          </div>

                          <div className="space-y-3">
                            {addresses.map((addr, idx) => (
                              <div
                                key={idx}
                                className="space-y-3 rounded-[10px] border border-[#E2E8F0] bg-[#F4F7FA]/60 p-3 dark:border-slate-800 dark:bg-slate-950/40"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <select
                                      value={addr.type}
                                      onChange={(e) =>
                                        setAddresses((prev) =>
                                          prev.map((a, i) =>
                                            i === idx
                                              ? { ...a, type: e.target.value as ClientAddressType }
                                              : a,
                                          ),
                                        )
                                      }
                                      className="min-h-[36px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                    >
                                      {ADDRESS_TYPES.map((t) => (
                                        <option key={t} value={t}>
                                          {ADDRESS_TYPE_LABELS[t]}
                                        </option>
                                      ))}
                                    </select>
                                    <input
                                      type="text"
                                      value={addr.label}
                                      onChange={(e) =>
                                        setAddresses((prev) =>
                                          prev.map((a, i) =>
                                            i === idx ? { ...a, label: e.target.value } : a,
                                          ),
                                        )
                                      }
                                      placeholder="Identificação (ex.: Chácara Bela Vista)"
                                      className="min-h-[36px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                    />
                                  </div>
                                  {addresses.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAddresses((prev) => prev.filter((_, i) => i !== idx))
                                      }
                                      className="text-xs font-semibold text-red-600 hover:underline"
                                    >
                                      Remover
                                    </button>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                                  <div className="sm:col-span-3 flex gap-1.5">
                                    <input
                                      type="text"
                                      value={addr.zipCode}
                                      onChange={(e) =>
                                        setAddresses((prev) =>
                                          prev.map((a, i) =>
                                            i === idx ? { ...a, zipCode: e.target.value } : a,
                                          ),
                                        )
                                      }
                                      placeholder="CEP"
                                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleCepLookup(idx)}
                                      disabled={cepLoadingIdx === idx}
                                      className="min-h-[38px] shrink-0 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                      title="Buscar CEP via internet (ViaCEP)"
                                    >
                                      <Search className="h-4 w-4" />
                                    </button>
                                  </div>
                                  <input
                                    type="text"
                                    value={addr.street}
                                    onChange={(e) =>
                                      setAddresses((prev) =>
                                        prev.map((a, i) =>
                                          i === idx ? { ...a, street: e.target.value } : a,
                                        ),
                                      )
                                    }
                                    placeholder="Rua / Logradouro"
                                    className="sm:col-span-6 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                  />
                                  <input
                                    type="text"
                                    value={addr.number}
                                    onChange={(e) =>
                                      setAddresses((prev) =>
                                        prev.map((a, i) =>
                                          i === idx ? { ...a, number: e.target.value } : a,
                                        ),
                                      )
                                    }
                                    placeholder="Nº"
                                    className="sm:col-span-3 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                  />
                                  <input
                                    type="text"
                                    value={addr.complement}
                                    onChange={(e) =>
                                      setAddresses((prev) =>
                                        prev.map((a, i) =>
                                          i === idx ? { ...a, complement: e.target.value } : a,
                                        ),
                                      )
                                    }
                                    placeholder="Complemento"
                                    className="sm:col-span-3 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                  />
                                  <input
                                    type="text"
                                    value={addr.neighborhood}
                                    onChange={(e) =>
                                      setAddresses((prev) =>
                                        prev.map((a, i) =>
                                          i === idx ? { ...a, neighborhood: e.target.value } : a,
                                        ),
                                      )
                                    }
                                    placeholder="Bairro"
                                    className="sm:col-span-4 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                  />
                                  <input
                                    type="text"
                                    value={addr.city}
                                    onChange={(e) =>
                                      setAddresses((prev) =>
                                        prev.map((a, i) =>
                                          i === idx ? { ...a, city: e.target.value } : a,
                                        ),
                                      )
                                    }
                                    placeholder="Cidade"
                                    className="sm:col-span-3 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                  />
                                  <input
                                    type="text"
                                    maxLength={2}
                                    value={addr.state}
                                    onChange={(e) =>
                                      setAddresses((prev) =>
                                        prev.map((a, i) =>
                                          i === idx
                                            ? { ...a, state: e.target.value.toUpperCase() }
                                            : a,
                                        ),
                                      )
                                    }
                                    placeholder="UF"
                                    className="sm:col-span-2 min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm uppercase text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <FormField label="Tags (separadas por vírgula)" htmlFor="client-tags">
                            <input
                              id="client-tags"
                              type="text"
                              value={tagsText}
                              onChange={(e) => setTagsText(e.target.value)}
                              placeholder="VIP, Casamento 2026, Sem glúten"
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>
                          <FormField label="Observações internas" htmlFor="client-notes">
                            <textarea
                              id="client-notes"
                              rows={2}
                              value={notes}
                              onChange={(e) => setNotes(e.target.value)}
                              placeholder="Restrições alimentares da família, preferências de horário, histórico..."
                              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>
                        </div>

                        {(selectedClient ? canEdit : canCreate) && (
                          <div className="flex justify-end gap-3 border-t border-[#E2E8F0] pt-4 dark:border-slate-800">
                            <button
                              type="submit"
                              disabled={savingClient}
                              className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white shadow-xs hover:bg-[#007AB8] disabled:opacity-60"
                            >
                              {savingClient
                                ? 'Salvando...'
                                : selectedClient
                                  ? 'Salvar alterações do cliente'
                                  : 'Cadastrar cliente'}
                            </button>
                          </div>
                        )}
                      </form>
                    ),
                  },
                  ...(selectedClient
                    ? [
                        {
                          id: 'eventos',
                          label: `Eventos e Histórico (${selectedClient.eventStats.totalEventsCount})`,
                          content: (
                            <div className="space-y-4">
                              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <StatCard
                                  label="Orçamentos / Contratos"
                                  value={`${selectedClient.eventStats.proposalsCount} / ${selectedClient.eventStats.contractsCount}`}
                                  helper={`${selectedClient.eventStats.scheduledCount} agendada(s) · ${selectedClient.eventStats.completedCount} realizada(s)`}
                                />
                                <StatCard
                                  label="Valor total contratado"
                                  value={formatBRL(selectedClient.eventStats.totalContractedCents)}
                                  tone="primary"
                                />
                                <StatCard
                                  label="Pagamentos recebidos"
                                  value={formatBRL(selectedClient.eventStats.totalPaidCents)}
                                  tone="success"
                                />
                                <StatCard
                                  label="Pendências financeiras"
                                  value={formatBRL(selectedClient.eventStats.totalPendingCents)}
                                  tone={
                                    selectedClient.eventStats.totalPendingCents > 0
                                      ? 'warning'
                                      : 'default'
                                  }
                                />
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <InlineHelp text="Vincule quantas festas, orçamentos ou contratos desejar ao mesmo cliente. As próximas etapas (Agenda, Contratos, Propostas e Financeiro) também alimentam este histórico automaticamente." />
                                {(canEdit || canCreate) && (
                                  <button
                                    type="button"
                                    onClick={() => openEventForm(null)}
                                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8]"
                                  >
                                    <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                                    <span>Vincular evento / festa</span>
                                  </button>
                                )}
                              </div>

                              {eventFormOpen && (
                                <form
                                  onSubmit={handleSaveClientEvent}
                                  className="space-y-4 rounded-[10px] border border-[#0099E5]/25 bg-[#0099E5]/6 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                                >
                                  <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                                    {editingEvent
                                      ? 'Editar evento vinculado'
                                      : 'Novo evento vinculado a este cliente'}
                                  </h4>
                                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <FormField label="Título da festa *" htmlFor="ev-title">
                                      <input
                                        id="ev-title"
                                        required
                                        type="text"
                                        value={evTitle}
                                        onChange={(e) => setEvTitle(e.target.value)}
                                        placeholder="Ex.: Casamento Ana e Lucas"
                                        className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                      />
                                    </FormField>
                                    <FormField label="Tipo de evento" htmlFor="ev-type">
                                      <select
                                        id="ev-type"
                                        value={evType}
                                        onChange={(e) => setEvType(e.target.value)}
                                        className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                      >
                                        {EVENT_TYPES_BUFFET.map((t) => (
                                          <option key={t} value={t}>
                                            {t}
                                          </option>
                                        ))}
                                      </select>
                                    </FormField>
                                    <FormField label="Status" htmlFor="ev-status">
                                      <select
                                        id="ev-status"
                                        value={evStatus}
                                        onChange={(e) =>
                                          setEvStatus(e.target.value as ClientEventRecordStatus)
                                        }
                                        className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                      >
                                        {CLIENT_EVENT_RECORD_STATUSES.map((s) => (
                                          <option key={s} value={s}>
                                            {CLIENT_EVENT_RECORD_STATUS_LABELS[s]}
                                          </option>
                                        ))}
                                      </select>
                                    </FormField>
                                    <FormField label="Data da festa" htmlFor="ev-date">
                                      <DatePicker
                                        id="ev-date"
                                        value={evDate}
                                        onChange={setEvDate}
                                      />
                                    </FormField>
                                    <FormField label="Convidados previstos" htmlFor="ev-guests">
                                      <input
                                        id="ev-guests"
                                        type="number"
                                        min={0}
                                        value={evGuests}
                                        onChange={(e) => setEvGuests(e.target.value)}
                                        className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                      />
                                    </FormField>
                                    <FormField label="Salão / Local" htmlFor="ev-venue">
                                      <input
                                        id="ev-venue"
                                        type="text"
                                        value={evVenue}
                                        onChange={(e) => setEvVenue(e.target.value)}
                                        placeholder="Espaço ZiNC ou local externo"
                                        className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                      />
                                    </FormField>
                                    <FormField label="Código do orçamento" htmlFor="ev-prop">
                                      <input
                                        id="ev-prop"
                                        type="text"
                                        value={evProposalCode}
                                        onChange={(e) => setEvProposalCode(e.target.value)}
                                        placeholder="PROP-0012"
                                        className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                      />
                                    </FormField>
                                    <FormField label="Código do contrato" htmlFor="ev-cont">
                                      <input
                                        id="ev-cont"
                                        type="text"
                                        value={evContractCode}
                                        onChange={(e) => setEvContractCode(e.target.value)}
                                        placeholder="CONT-0008"
                                        className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                      />
                                    </FormField>
                                    <FormField label="Valor contratado" htmlFor="ev-total">
                                      <MoneyInput
                                        id="ev-total"
                                        valueCents={evContractedCents}
                                        onChangeCents={setEvContractedCents}
                                      />
                                    </FormField>
                                    <FormField label="Valor já pago" htmlFor="ev-paid">
                                      <MoneyInput
                                        id="ev-paid"
                                        valueCents={evPaidCents}
                                        onChangeCents={setEvPaidCents}
                                      />
                                    </FormField>
                                    <div className="sm:col-span-2">
                                      <FormField label="Observações do evento" htmlFor="ev-notes">
                                        <input
                                          id="ev-notes"
                                          type="text"
                                          value={evNotes}
                                          onChange={(e) => setEvNotes(e.target.value)}
                                          className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                        />
                                      </FormField>
                                    </div>
                                  </div>
                                  <div className="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setEventFormOpen(false)}
                                      className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    >
                                      Cancelar
                                    </button>
                                    <button
                                      type="submit"
                                      disabled={savingEvent}
                                      className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                                    >
                                      {savingEvent ? 'Salvando...' : 'Salvar vínculo'}
                                    </button>
                                  </div>
                                </form>
                              )}

                              {selectedClient.events.length === 0 ? (
                                <EmptyState
                                  illustration="calendar"
                                  title="Nenhum evento vinculado a este cliente"
                                  description="Clique em 'Vincular evento / festa' para adicionar orçamentos, contratos ou festas realizadas."
                                />
                              ) : (
                                <div className="overflow-x-auto rounded-[10px] border border-[#E2E8F0] dark:border-slate-800">
                                  <table className="w-full border-collapse text-left text-sm">
                                    <thead className="border-b border-[#E2E8F0] bg-[#F1F5F9] text-xs font-semibold text-[#0B1E38] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                                      <tr>
                                        <th className="px-4 py-2.5">Festa / Evento</th>
                                        <th className="px-4 py-2.5">Data</th>
                                        <th className="px-4 py-2.5">Proposta / Contrato</th>
                                        <th className="px-4 py-2.5 text-right">Contratado</th>
                                        <th className="px-4 py-2.5 text-right">Pago / Pendente</th>
                                        <th className="px-4 py-2.5">Situação</th>
                                        <th className="px-4 py-2.5 text-right">Ações</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                                      {selectedClient.events.map((ev) => (
                                        <tr key={ev.id}>
                                          <td className="px-4 py-2.5">
                                            <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
                                              {ev.title}
                                            </p>
                                            <p className="text-xs text-[#64748B]">
                                              {ev.eventType} · {ev.guestCount} convidado(s)
                                              {ev.venueName ? ` · ${ev.venueName}` : ''}
                                            </p>
                                          </td>
                                          <td className="px-4 py-2.5 tabular-nums text-xs">
                                            {ev.eventDate ? formatDateBR(ev.eventDate) : 'A definir'}
                                          </td>
                                          <td className="px-4 py-2.5 font-mono text-xs">
                                            {ev.proposalCode || '-'} / {ev.contractCode || '-'}
                                          </td>
                                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                                            {formatBRL(ev.contractedAmountCents)}
                                          </td>
                                          <td className="px-4 py-2.5 text-right text-xs tabular-nums">
                                            <p className="text-[#059669] dark:text-emerald-300">
                                              Pago: {formatBRL(ev.paidAmountCents)}
                                            </p>
                                            {ev.pendingAmountCents > 0 && (
                                              <p className="text-[#D97706] dark:text-amber-300">
                                                Pend.: {formatBRL(ev.pendingAmountCents)}
                                              </p>
                                            )}
                                          </td>
                                          <td className="px-4 py-2.5">
                                            <StatusBadge
                                              label={CLIENT_EVENT_RECORD_STATUS_LABELS[ev.status]}
                                              variant={eventStatusBadgeVariant(ev.status)}
                                            />
                                          </td>
                                          <td className="px-4 py-2.5 text-right">
                                            <div className="flex justify-end gap-1.5">
                                              <button
                                                type="button"
                                                onClick={() => openEventForm(ev)}
                                                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                              >
                                                Editar
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setDeleteEventTarget(ev)}
                                                className="rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300"
                                              >
                                                Remover
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          ),
                        },
                        {
                          id: 'anexos',
                          label: `Documentos e Anexos (${selectedClient.attachmentsCount})`,
                          content: (
                            <AttachmentManager
                              entityType="Client"
                              entityId={selectedClient.id}
                              canCreate={canEdit || canCreate}
                              canDelete={canEdit || canDelete}
                              onChanged={() => {
                                apiFetch<ClientRecord[]>('/api/v1/clients')
                                  .then((list) => setClients(list))
                                  .catch(() => {});
                              }}
                            />
                          ),
                        },
                        {
                          id: 'lgpd',
                          label: 'LGPD e Privacidade',
                          content: (
                            <div className="space-y-4">
                              <InlineHelp text="Em conformidade com a LGPD, você pode exportar todos os dados cadastrais e histórico deste titular ou anonimizar os dados pessoais preservando apenas os registros históricos de contratos." />
                              <div className="flex flex-wrap gap-3">
                                {canExport && (
                                  <button
                                    type="button"
                                    onClick={() => handleExportLgpd(selectedClient)}
                                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                  >
                                    <Download className="h-4 w-4" aria-hidden="true" />
                                    <span>Exportar dados do titular (JSON)</span>
                                  </button>
                                )}
                                {canDelete && !selectedClient.anonymizedAt && (
                                  <button
                                    type="button"
                                    onClick={() => setAnonymizeTarget(selectedClient)}
                                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                                  >
                                    <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                                    <span>Anonimizar dados pessoais (LGPD)</span>
                                  </button>
                                )}
                              </div>
                            </div>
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

      <SpreadsheetImportModal
        open={importOpen}
        kind="clients"
        onClose={() => setImportOpen(false)}
        onImported={loadClients}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Inativar cliente?"
        description={`O cliente "${deleteTarget?.fullName}" será marcado como inativo (exclusão lógica) mantendo a trilha de auditoria.`}
        confirmLabel="Inativar cliente"
        onConfirm={handleDeleteClient}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(anonymizeTarget)}
        danger
        title="Anonimizar dados pessoais (LGPD)?"
        description={`Nome, CPF/CNPJ, telefones, endereços e e-mails de "${anonymizeTarget?.fullName}" serão removidos irreversivelmente, mantendo apenas os totais de eventos para fins fiscais.`}
        confirmLabel="Confirmar anonimização"
        onConfirm={handleAnonymizeClient}
        onCancel={() => setAnonymizeTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteEventTarget)}
        danger
        title="Remover vínculo de evento?"
        description={`Deseja desvincular "${deleteEventTarget?.title}" do histórico deste cliente?`}
        confirmLabel="Remover vínculo"
        onConfirm={handleDeleteClientEvent}
        onCancel={() => setDeleteEventTarget(null)}
      />
    </div>
  );
}

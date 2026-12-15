import { useState, type FormEvent } from 'react';
import { CONTRACT_TEMPLATE_PLACEHOLDERS } from '@zinc/shared';
import { Edit3, FileText, Plus, Trash2, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import {
  ConfirmDialog,
  DataTable,
  FormField,
  SectionCard,
  StatusBadge,
  useToast,
  type DataTableColumn,
} from '../ui';
import type { ContractTemplateRow } from './types';

export interface TemplatesPanelProps {
  templates: ContractTemplateRow[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onReload: () => Promise<void>;
}

export function TemplatesPanel({
  templates,
  canCreate,
  canEdit,
  canDelete,
  onReload,
}: TemplatesPanelProps) {
  const { showToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ContractTemplateRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContractTemplateRow | null>(null);

  const [name, setName] = useState('');
  const [eventProfile, setEventProfile] = useState('Aniversário / Confraternização');
  const [description, setDescription] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const openModal = (tpl: ContractTemplateRow | null) => {
    setEditing(tpl);
    setName(tpl?.name ?? '');
    setEventProfile(tpl?.eventProfile ?? 'Aniversário / Confraternização');
    setDescription(tpl?.description ?? '');
    setBodyText(
      tpl?.bodyText ??
        `CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE BUFFET Nº {{CONTRATO_CODIGO}}\n\nCONTRATADA: {{EMPRESA_NOME}} (CNPJ {{EMPRESA_CNPJ}})\nCONTRATANTE: {{CLIENTE_NOME}} (CPF/CNPJ {{CLIENTE_DOC}})\n\nCLÁUSULA 1ª — OBJETO\nServiço de buffet para "{{EVENTO_TITULO}}" em {{EVENTO_DATA}}, das {{EVENTO_HORARIO}}, no local {{EVENTO_LOCAL}}, para {{CONVIDADOS_TOTAL}} convidados.\n\nCLÁUSULA 2ª — VALOR\nValor total de {{VALOR_TOTAL}} ({{CONDICOES_PAGAMENTO}}).`,
    );
    setIsDefault(tpl?.isDefault ?? false);
    setActive(tpl?.active ?? true);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        eventProfile,
        description,
        bodyText,
        isDefault,
        active,
      };
      if (editing) {
        await apiFetch(`/api/v1/contracts/templates/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Modelo de contrato atualizado.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/contracts/templates', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Modelo de contrato cadastrado.', tone: 'success' });
      }
      setModalOpen(false);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar modelo.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/v1/contracts/templates/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      showToast({ title: 'Modelo removido.', tone: 'success' });
      setDeleteTarget(null);
      await onReload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao remover modelo.',
        tone: 'error',
      });
    }
  };

  const columns: DataTableColumn<ContractTemplateRow>[] = [
    {
      key: 'name',
      header: 'Modelo de Contrato',
      sortable: true,
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            <span className="mr-1.5 font-mono text-xs text-[#0099E5]">{r.code}</span>
            {r.name}
          </p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {r.eventProfile}
            {r.description ? ` · ${r.description}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'default',
      header: 'Padrão',
      render: (r) =>
        r.isDefault ? (
          <StatusBadge label="Padrão" variant="info" />
        ) : (
          <span className="text-xs text-[#64748B]">Opcional</span>
        ),
    },
    {
      key: 'status',
      header: 'Situação',
      render: (r) => (
        <StatusBadge
          label={r.active ? 'Ativo' : 'Inativo'}
          variant={r.active ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
          {canEdit && (
            <button
              type="button"
              onClick={() => openModal(r)}
              title="Editar modelo"
              className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setDeleteTarget(r)}
              title="Excluir modelo"
              className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-900"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <SectionCard
      title="Modelos de Contrato do ZiNC Buffet"
      description="Textos jurídicos reutilizáveis com preenchimento automático de dados da festa, cliente e valores."
      actions={
        canCreate ? (
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo Modelo</span>
          </button>
        ) : undefined
      }
    >
      <DataTable
        rows={templates}
        columns={columns}
        rowKey={(r) => r.id}
        searchPlaceholder="Buscar modelo por nome ou perfil de festa..."
        searchPredicate={(r, q) =>
          `${r.code} ${r.name} ${r.eventProfile} ${r.description}`.toLowerCase().includes(q)
        }
        csvFilename="modelos-contrato-zinc.csv"
        emptyTitle="Nenhum modelo cadastrado"
        emptyDescription="Crie modelos de contrato com variáveis automáticas para agilizar o fechamento de festas."
      />

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                  {editing ? `Editar Modelo ${editing.code}` : 'Novo Modelo de Contrato'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 space-y-3 overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Nome do modelo" required htmlFor="tpl-name">
                  <input
                    id="tpl-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Perfil de festa indicado" htmlFor="tpl-profile">
                  <input
                    id="tpl-profile"
                    type="text"
                    value={eventProfile}
                    onChange={(e) => setEventProfile(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              <FormField label="Descrição curta" htmlFor="tpl-desc">
                <input
                  id="tpl-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                    Variáveis automáticas (clique para inserir no texto)
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CONTRACT_TEMPLATE_PLACEHOLDERS.map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => setBodyText((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${token}`)}
                      className="rounded-md border border-[#CBD5E1] bg-[#F4F7FA] px-2 py-0.5 font-mono text-[11px] text-[#0B1E38] hover:border-[#0099E5] hover:text-[#0099E5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {token}
                    </button>
                  ))}
                </div>
              </div>

              <FormField label="Texto padrão / Cláusulas" required htmlFor="tpl-body">
                <textarea
                  id="tpl-body"
                  rows={12}
                  required
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 font-mono text-xs leading-relaxed text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>

              <div className="flex flex-wrap gap-4 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[#0B1E38] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    className="accent-[#0099E5]"
                  />
                  <span>Definir como modelo padrão ao emitir novos contratos</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[#0B1E38] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="accent-[#0099E5]"
                  />
                  <span>Modelo ativo</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[36px] rounded-lg border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[36px] rounded-lg bg-[#0099E5] px-4 text-xs font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
                >
                  {saving ? 'Salvando...' : 'Salvar Modelo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Excluir modelo de contrato?"
        description={`O modelo "${deleteTarget?.name ?? ''}" será removido da seleção de novos contratos (contratos já emitidos mantêm seu texto original).`}
        confirmLabel="Excluir modelo"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </SectionCard>
  );
}

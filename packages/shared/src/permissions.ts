export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'approve'
  | 'export';

export interface PermissionDefinition {
  code: string;
  module: string;
  moduleLabel: string;
  action: PermissionAction;
  actionLabel: string;
  description: string;
}

export interface ModulePermissionGroup {
  module: string;
  moduleLabel: string;
  permissions: PermissionDefinition[];
}

const ACTION_LABELS: Record<PermissionAction, string> = {
  view: 'Ver',
  create: 'Criar',
  edit: 'Editar',
  delete: 'Excluir',
  approve: 'Aprovar',
  export: 'Exportar',
};

function def(
  module: string,
  moduleLabel: string,
  action: PermissionAction,
  description: string,
): PermissionDefinition {
  return {
    code: `${module}:${action}`,
    module,
    moduleLabel,
    action,
    actionLabel: ACTION_LABELS[action],
    description,
  };
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // Início e Ajuda
  def('home', 'Início e Painel', 'view', 'Visualizar painel Hoje no Buffet e favoritos.'),
  def('help', 'Guia de Funções', 'view', 'Consultar "Onde fica cada função?" e tour.'),

  // Eventos e Agenda
  def('events', 'Eventos e Agenda', 'view', 'Visualizar agenda de festas e calendário.'),
  def('events', 'Eventos e Agenda', 'create', 'Agendar novos eventos e pré-reservas.'),
  def('events', 'Eventos e Agenda', 'edit', 'Alterar datas, convidados e detalhes de festas.'),
  def('events', 'Eventos e Agenda', 'delete', 'Cancelar ou excluir eventos em rascunho.'),
  def('events', 'Eventos e Agenda', 'approve', 'Aprovar datas conflitantes e exceções.'),
  def('events', 'Eventos e Agenda', 'export', 'Exportar agenda e listas de eventos.'),

  // CRM
  def('crm', 'CRM e Atendimentos', 'view', 'Visualizar interessados e degustações.'),
  def('crm', 'CRM e Atendimentos', 'create', 'Cadastrar novos leads e atendimentos.'),
  def('crm', 'CRM e Atendimentos', 'edit', 'Atualizar etapa do funil e retornos.'),
  def('crm', 'CRM e Atendimentos', 'delete', 'Remover atendimentos cancelados.'),
  def('crm', 'CRM e Atendimentos', 'export', 'Exportar funil comercial.'),

  // Clientes
  def('clients', 'Clientes', 'view', 'Consultar cadastro e histórico de clientes.'),
  def('clients', 'Clientes', 'create', 'Cadastrar novos clientes.'),
  def('clients', 'Clientes', 'edit', 'Editar dados e observações de clientes.'),
  def('clients', 'Clientes', 'delete', 'Inativar ou anonimizar clientes.'),
  def('clients', 'Clientes', 'export', 'Exportar dados de clientes.'),

  // Propostas
  def('proposals', 'Propostas e Orçamentos', 'view', 'Visualizar propostas comerciais.'),
  def('proposals', 'Propostas e Orçamentos', 'create', 'Criar propostas e orçamentos de festa.'),
  def('proposals', 'Propostas e Orçamentos', 'edit', 'Editar valores, versões e PDFs.'),
  def('proposals', 'Propostas e Orçamentos', 'delete', 'Excluir propostas em rascunho.'),
  def('proposals', 'Propostas e Orçamentos', 'approve', 'Aprovar descontos especiais.'),
  def('proposals', 'Propostas e Orçamentos', 'export', 'Gerar e baixar PDFs de proposta.'),

  // Contratos
  def('contracts', 'Contratos de Eventos', 'view', 'Visualizar contratos e aditivos.'),
  def('contracts', 'Contratos de Eventos', 'create', 'Gerar novos contratos de buffet.'),
  def('contracts', 'Contratos de Eventos', 'edit', 'Editar cláusulas e aditivos.'),
  def('contracts', 'Contratos de Eventos', 'delete', 'Cancelar contratos.'),
  def('contracts', 'Contratos de Eventos', 'approve', 'Aprovar minutas e distratos.'),
  def('contracts', 'Contratos de Eventos', 'export', 'Gerar e exportar PDF de contrato.'),

  // Cardápios e Fichas Técnicas
  def('menus', 'Cardápios e Fichas', 'view', 'Visualizar pacotes, pratos e fichas técnicas.'),
  def('menus', 'Cardápios e Fichas', 'create', 'Cadastrar cardápios, receitas e serviços.'),
  def('menus', 'Cardápios e Fichas', 'edit', 'Editar ingredientes, rendimentos e preços.'),
  def('menus', 'Cardápios e Fichas', 'delete', 'Inativar pratos ou pacotes.'),
  def('menus', 'Cardápios e Fichas', 'export', 'Exportar fichas técnicas e pacotes.'),

  // Insumos e Estoque
  def('inventory', 'Insumos e Estoque', 'view', 'Consultar insumos, lotes, validades e saldos.'),
  def('inventory', 'Insumos e Estoque', 'create', 'Cadastrar insumos e registrar entradas.'),
  def('inventory', 'Insumos e Estoque', 'edit', 'Ajustar estoques e realizar contagens.'),
  def('inventory', 'Insumos e Estoque', 'delete', 'Inativar insumos sem movimento.'),
  def('inventory', 'Insumos e Estoque', 'approve', 'Aprovar divergências de inventário.'),
  def('inventory', 'Insumos e Estoque', 'export', 'Exportar posição de estoque e etiquetas.'),

  // Compras e Fornecedores
  def('purchases', 'Compras e Fornecedores', 'view', 'Consultar fornecedores e pedidos de compra.'),
  def('purchases', 'Compras e Fornecedores', 'create', 'Criar pedidos e listas de compra.'),
  def('purchases', 'Compras e Fornecedores', 'edit', 'Registrar recebimento e fornecedores.'),
  def('purchases', 'Compras e Fornecedores', 'delete', 'Cancelar pedidos de compra.'),
  def('purchases', 'Compras e Fornecedores', 'approve', 'Aprovar compras acima da alçada.'),
  def('purchases', 'Compras e Fornecedores', 'export', 'Exportar listas de compras agrupadas.'),

  // Produção e Cozinha
  def('production', 'Produção e Cozinha', 'view', 'Visualizar fichas operacionais e preparos.'),
  def('production', 'Produção e Cozinha', 'create', 'Gerar ordens de produção.'),
  def('production', 'Produção e Cozinha', 'edit', 'Atualizar checklists D-7, D-1 e Dia D.'),
  def('production', 'Produção e Cozinha', 'export', 'Imprimir ficha operacional da cozinha.'),

  // Equipe e Escalas
  def('team', 'Equipe e Escalas', 'view', 'Visualizar equipe, garçons e escalas.'),
  def('team', 'Equipe e Escalas', 'create', 'Escalar profissionais para eventos.'),
  def('team', 'Equipe e Escalas', 'edit', 'Atualizar diárias, horários e presença.'),
  def('team', 'Equipe e Escalas', 'delete', 'Remover escalas de eventos.'),
  def('team', 'Equipe e Escalas', 'approve', 'Aprovar fechamento de diárias.'),

  // Consultores Comerciais e Comissões
  def('consultants', 'Consultores e Comissões', 'view', 'Visualizar consultores comerciais e comissões.'),
  def('consultants', 'Consultores e Comissões', 'create', 'Cadastrar consultores e lançar comissões.'),
  def('consultants', 'Consultores e Comissões', 'edit', 'Editar percentuais e dados de consultores.'),
  def('consultants', 'Consultores e Comissões', 'delete', 'Inativar consultores ou cancelar comissões.'),
  def('consultants', 'Consultores e Comissões', 'approve', 'Fechar e confirmar pagamento de comissões.'),

  // Anexos e Comprovantes
  def('attachments', 'Anexos e Comprovantes', 'view', 'Visualizar e baixar documentos, fotos e comprovantes anexados.'),
  def('attachments', 'Anexos e Comprovantes', 'create', 'Enviar novos anexos e comprovantes.'),
  def('attachments', 'Anexos e Comprovantes', 'delete', 'Excluir anexos de registros.'),

  // Logística e Dia D
  def('logistics', 'Logística e Dia D', 'view', 'Visualizar transporte, veículos e checklists.'),
  def('logistics', 'Logística e Dia D', 'create', 'Criar rotas e checklists de carga.'),
  def('logistics', 'Logística e Dia D', 'edit', 'Registrar conferência de retorno.'),

  // Financeiro
  def('finance', 'Contas e Fluxo', 'view', 'Visualizar contas a pagar/receber e saldos.'),
  def('finance', 'Contas e Fluxo', 'create', 'Criar lançamentos e parcelas.'),
  def('finance', 'Contas e Fluxo', 'edit', 'Registrar baixas e alterar vencimentos.'),
  def('finance', 'Contas e Fluxo', 'delete', 'Estornar ou excluir lançamentos.'),
  def('finance', 'Contas e Fluxo', 'approve', 'Aprovar pagamentos e estornos.'),
  def('finance', 'Contas e Fluxo', 'export', 'Exportar fluxo financeiro.'),

  // Fechamento e Parceria
  def('closing', 'Fechamento e Parceria', 'view', 'Visualizar DRE e base de fechamento do evento.'),
  def('closing', 'Fechamento e Parceria', 'create', 'Iniciar fechamento financeiro do evento.'),
  def('closing', 'Fechamento e Parceria', 'edit', 'Lançar extras, compras Pix e ajustes.'),
  def('closing', 'Fechamento e Parceria', 'approve', 'Concluir e reabrir fechamentos.'),
  def('closing', 'Fechamento e Parceria', 'export', 'Exportar relatórios ZiNC e Parceria.'),

  // Pix e Maquininhas
  def('payments', 'Pix e Maquininhas', 'view', 'Visualizar cobranças Pix e terminais.'),
  def('payments', 'Pix e Maquininhas', 'create', 'Gerar cobranças Pix e links.'),
  def('payments', 'Pix e Maquininhas', 'edit', 'Configurar maquininhas e taxas.'),
  def('payments', 'Pix e Maquininhas', 'approve', 'Realizar estorno total ou parcial.'),
  def('payments', 'Pix e Maquininhas', 'export', 'Exportar conciliação de recebimentos.'),

  // Relatórios
  def('reports', 'Relatórios e Indicadores', 'view', 'Visualizar gráficos e indicadores do Buffet.'),
  def('reports', 'Relatórios e Indicadores', 'approve', 'Acessar central de aprovações do Dono.'),
  def('reports', 'Relatórios e Indicadores', 'export', 'Exportar relatórios e imagens.'),

  // Administração e Segurança
  def('admin', 'Administração da Empresa', 'view', 'Acessar área administrativa.'),
  {
    code: 'admin:company',
    module: 'admin',
    moduleLabel: 'Administração da Empresa',
    action: 'edit',
    actionLabel: 'Editar Empresa',
    description: 'Alterar dados cadastrais, CNPJ, logo, Pix e textos padrão.',
  },
  {
    code: 'admin:users',
    module: 'admin',
    moduleLabel: 'Administração da Empresa',
    action: 'edit',
    actionLabel: 'Gerir Usuários',
    description: 'Criar contas, definir permissões individuais e redefinir senhas.',
  },
  {
    code: 'admin:roles',
    module: 'admin',
    moduleLabel: 'Administração da Empresa',
    action: 'edit',
    actionLabel: 'Gerir Perfis',
    description: 'Criar e editar perfis e matriz de permissões.',
  },
  {
    code: 'admin:audit',
    module: 'admin',
    moduleLabel: 'Administração da Empresa',
    action: 'view',
    actionLabel: 'Ver Auditoria',
    description: 'Consultar trilha completa de auditoria e alterações.',
  },
  {
    code: 'admin:settings',
    module: 'admin',
    moduleLabel: 'Administração da Empresa',
    action: 'edit',
    actionLabel: 'Configurações',
    description: 'Alterar parâmetros operacionais, sequências e envio de e-mail.',
  },
  {
    code: 'diagnostics:view',
    module: 'admin',
    moduleLabel: 'Administração da Empresa',
    action: 'view',
    actionLabel: 'Diagnóstico',
    description: 'Acessar diagnósticos, logs detalhados e backup local.',
  },
];

export const ALL_PERMISSION_CODES: string[] = PERMISSION_CATALOG.map((item) => item.code);

export interface InitialRoleSeed {
  slug: string;
  name: string;
  description: string;
  isSystem: boolean;
  isAdmin: boolean;
  permissions: string[];
}

export const INITIAL_ROLES: InitialRoleSeed[] = [
  {
    slug: 'dono',
    name: 'Dono',
    description: 'Acesso total ao ZiNC Buffet, dados fiscais, usuários, aprovações e auditoria.',
    isSystem: true,
    isAdmin: true,
    permissions: ALL_PERMISSION_CODES,
  },
  {
    slug: 'administrador',
    name: 'Administrador',
    description: 'Gestão administrativa, cadastros, usuários, auditoria e rotinas operacionais.',
    isSystem: true,
    isAdmin: true,
    permissions: ALL_PERMISSION_CODES,
  },
  {
    slug: 'gerente-eventos',
    name: 'Gerente de Eventos',
    description: 'Coordena agenda, propostas, contratos, cardápios, cozinha, equipe e logística.',
    isSystem: true,
    isAdmin: false,
    permissions: [
      'home:view',
      'help:view',
      'events:view',
      'events:create',
      'events:edit',
      'events:approve',
      'events:export',
      'crm:view',
      'crm:create',
      'crm:edit',
      'clients:view',
      'clients:create',
      'clients:edit',
      'proposals:view',
      'proposals:create',
      'proposals:edit',
      'proposals:approve',
      'proposals:export',
      'contracts:view',
      'contracts:create',
      'contracts:edit',
      'contracts:export',
      'menus:view',
      'menus:create',
      'menus:edit',
      'inventory:view',
      'purchases:view',
      'production:view',
      'production:create',
      'production:edit',
      'production:export',
      'team:view',
      'team:create',
      'team:edit',
      'team:approve',
      'consultants:view',
      'consultants:create',
      'consultants:edit',
      'consultants:approve',
      'attachments:view',
      'attachments:create',
      'attachments:delete',
      'logistics:view',
      'logistics:create',
      'logistics:edit',
      'reports:view',
    ],
  },
  {
    slug: 'comercial',
    name: 'Comercial / Consultor de Eventos',
    description: 'Atendimento a clientes, degustações, propostas comerciais e contratos de festas.',
    isSystem: true,
    isAdmin: false,
    permissions: [
      'home:view',
      'help:view',
      'events:view',
      'events:create',
      'events:edit',
      'crm:view',
      'crm:create',
      'crm:edit',
      'clients:view',
      'clients:create',
      'clients:edit',
      'proposals:view',
      'proposals:create',
      'proposals:edit',
      'proposals:export',
      'contracts:view',
      'contracts:create',
      'contracts:edit',
      'contracts:export',
      'menus:view',
      'consultants:view',
      'attachments:view',
      'attachments:create',
    ],
  },
  {
    slug: 'financeiro',
    name: 'Financeiro',
    description: 'Contas a pagar/receber, Pix e maquininhas, fechamento por evento e relatórios.',
    isSystem: true,
    isAdmin: false,
    permissions: [
      'home:view',
      'help:view',
      'events:view',
      'clients:view',
      'contracts:view',
      'finance:view',
      'finance:create',
      'finance:edit',
      'finance:approve',
      'finance:export',
      'closing:view',
      'closing:create',
      'closing:edit',
      'closing:export',
      'payments:view',
      'payments:create',
      'payments:edit',
      'payments:export',
      'reports:view',
      'reports:export',
      'consultants:view',
      'consultants:approve',
      'attachments:view',
      'attachments:create',
    ],
  },
  {
    slug: 'estoquista',
    name: 'Estoquista',
    description: 'Controle de insumos, lotes, validades, inventário físico e compras.',
    isSystem: true,
    isAdmin: false,
    permissions: [
      'home:view',
      'help:view',
      'menus:view',
      'inventory:view',
      'inventory:create',
      'inventory:edit',
      'inventory:export',
      'purchases:view',
      'purchases:create',
      'purchases:edit',
      'purchases:export',
      'production:view',
      'attachments:view',
      'attachments:create',
    ],
  },
  {
    slug: 'chef-cozinha',
    name: 'Chef / Cozinha',
    description: 'Cardápios, fichas técnicas, produção da cozinha e lista de compras agrupada.',
    isSystem: true,
    isAdmin: false,
    permissions: [
      'home:view',
      'help:view',
      'events:view',
      'menus:view',
      'menus:create',
      'menus:edit',
      'menus:export',
      'inventory:view',
      'production:view',
      'production:create',
      'production:edit',
      'production:export',
    ],
  },
  {
    slug: 'lider-salao',
    name: 'Líder de Salão / Logística',
    description: 'Execução do Dia D, cronograma de festas, escala de garçons e logística.',
    isSystem: true,
    isAdmin: false,
    permissions: [
      'home:view',
      'help:view',
      'events:view',
      'production:view',
      'production:edit',
      'production:export',
      'team:view',
      'team:create',
      'team:edit',
      'logistics:view',
      'logistics:create',
      'logistics:edit',
      'attachments:view',
      'attachments:create',
    ],
  },
];

export function groupPermissionsByModule(): ModulePermissionGroup[] {
  const map = new Map<string, ModulePermissionGroup>();
  for (const item of PERMISSION_CATALOG) {
    let group = map.get(item.module);
    if (!group) {
      group = {
        module: item.module,
        moduleLabel: item.moduleLabel,
        permissions: [],
      };
      map.set(item.module, group);
    }
    group.permissions.push(item);
  }
  return Array.from(map.values());
}

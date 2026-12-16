import {
  BarChart3,
  Building2,
  CalendarDays,
  ChefHat,
  ClipboardList,
  Compass,
  CreditCard,
  FileSignature,
  FileSpreadsheet,
  Handshake,
  Home,
  LayoutGrid,
  Package,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Truck,
  Users,
  UtensilsCrossed,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export type HubId =
  | 'inicio'
  | 'eventos'
  | 'clientes'
  | 'cardapios'
  | 'operacao'
  | 'financeiro'
  | 'relatorios'
  | 'administracao';

export type BadgeCounterKey = 'upcomingEvents' | 'pendingContracts' | 'approvals';

export interface SidebarNavItem {
  id: HubId;
  label: string;
  icon: LucideIcon;
  route: string;
  description: string;
  anyOfPermissions: string[];
  badgeKey?: BadgeCounterKey;
}

/**
 * Menu lateral enxuto com no máximo 8 itens principais e ícones distintos.
 */
export const SIDEBAR_NAV_ITEMS: SidebarNavItem[] = [
  {
    id: 'inicio',
    label: 'Início',
    icon: Home,
    route: '/',
    description: 'Painel Hoje no Buffet, favoritos fixados e mapa de funções.',
    anyOfPermissions: ['home:view', 'help:view'],
  },
  {
    id: 'eventos',
    label: 'Eventos e Agenda',
    icon: CalendarDays,
    route: '/eventos',
    description: 'Agenda de festas, calendário inteligente e CRM de atendimentos.',
    anyOfPermissions: ['events:view', 'crm:view'],
    badgeKey: 'upcomingEvents',
  },
  {
    id: 'clientes',
    label: 'Clientes e Contratos',
    icon: Users,
    route: '/clientes',
    description: 'Clientes, propostas comerciais com PDF e contratos de eventos.',
    anyOfPermissions: ['clients:view', 'proposals:view', 'contracts:view'],
    badgeKey: 'pendingContracts',
  },
  {
    id: 'cardapios',
    label: 'Cardápios e Estoque',
    icon: UtensilsCrossed,
    route: '/cardapios',
    description: 'Cardápios, fichas técnicas, insumos, estoque e compras.',
    anyOfPermissions: ['menus:view', 'inventory:view', 'purchases:view'],
  },
  {
    id: 'operacao',
    label: 'Operação e Equipe',
    icon: ChefHat,
    route: '/operacao',
    description: 'Produção da cozinha, escala de equipe e logística do Dia D.',
    anyOfPermissions: ['production:view', 'team:view', 'logistics:view'],
  },
  {
    id: 'financeiro',
    label: 'Financeiro',
    icon: Wallet,
    route: '/financeiro',
    description: 'Contas e fluxo, fechamento e parceria, Pix e maquininhas.',
    anyOfPermissions: ['finance:view', 'closing:view', 'payments:view'],
  },
  {
    id: 'relatorios',
    label: 'Relatórios',
    icon: BarChart3,
    route: '/relatorios',
    description: 'Indicadores gerenciais do Buffet, gráficos 2D e aprovações.',
    anyOfPermissions: ['reports:view'],
    badgeKey: 'approvals',
  },
  {
    id: 'administracao',
    label: 'Administração',
    icon: ShieldCheck,
    route: '/administracao',
    description: 'Dados da empresa, usuários, diagnóstico, backup e Design System.',
    anyOfPermissions: ['admin:company', 'admin:users', 'diagnostics:view'],
  },
];

export interface MenuRegistryItem {
  id: string;
  label: string;
  icon: LucideIcon;
  hub: HubId;
  hubLabel: string;
  tabId: string;
  route: string;
  permission: string;
  description: string;
  keywords: string[];
  stage?: number;
  implemented?: boolean;
}

/**
 * Registro único de todas as funções/abas do ZiNC Buffet.
 * Alimenta a busca Ctrl+K, as abas internas das 8 páginas principais e "Onde fica cada função?".
 */
export const MENU_REGISTRY: MenuRegistryItem[] = [
  // 1. Início
  {
    id: 'inicio',
    label: 'Hoje no Buffet',
    icon: Home,
    hub: 'inicio',
    hubLabel: 'Início',
    tabId: 'hoje',
    route: '/?aba=hoje',
    permission: 'home:view',
    description: 'Resumo do dia, atalhos principais, favoritos fixados e status do servidor.',
    keywords: ['inicio', 'painel', 'hoje', 'atalhos', 'favoritos', 'resumo'],
    stage: 2,
    implemented: true,
  },
  {
    id: 'onde-fica',
    label: 'Onde fica cada função?',
    icon: Compass,
    hub: 'inicio',
    hubLabel: 'Início',
    tabId: 'onde-fica',
    route: '/?aba=onde-fica',
    permission: 'help:view',
    description: 'Índice pesquisável de todas as telas e tour de primeiros passos por perfil.',
    keywords: ['ajuda', 'onde fica', 'mapa', 'tour', 'guia', 'encontrar'],
    stage: 2,
    implemented: true,
  },

  // 2. Eventos e Agenda
  {
    id: 'eventos-agenda',
    label: 'Agenda de Festas',
    icon: CalendarDays,
    hub: 'eventos',
    hubLabel: 'Eventos e Agenda',
    tabId: 'agenda',
    route: '/eventos?aba=agenda',
    permission: 'events:view',
    description: 'Calendário de festas, datas livres, pré-reservas e alertas de conflito.',
    keywords: ['agenda', 'festas', 'eventos', 'calendario', 'aniversario', 'casamento', '15 anos'],
    stage: 9,
    implemented: true,
  },
  {
    id: 'crm-leads',
    label: 'CRM e Atendimentos',
    icon: Sparkles,
    hub: 'eventos',
    hubLabel: 'Eventos e Agenda',
    tabId: 'crm',
    route: '/eventos?aba=crm',
    permission: 'crm:view',
    description: 'Funil comercial de interessados, degustações agendadas e retornos.',
    keywords: ['crm', 'leads', 'funil', 'degustacao', 'atendimento', 'whatsapp'],
    stage: 15,
    implemented: true,
  },

  // 3. Clientes e Contratos
  {
    id: 'clientes',
    label: 'Clientes',
    icon: Users,
    hub: 'clientes',
    hubLabel: 'Clientes e Contratos',
    tabId: 'clientes',
    route: '/clientes?aba=clientes',
    permission: 'clients:view',
    description: 'Cadastro de clientes PF/PJ, histórico de festas, importação CSV/Excel e documentos anexados.',
    keywords: ['clientes', 'cpf', 'cnpj', 'aniversariante', 'noivos', 'historico', 'importacao', 'lgpd'],
    stage: 5,
    implemented: true,
  },
  {
    id: 'propostas-comerciais',
    label: 'Propostas e Orçamentos',
    icon: FileSpreadsheet,
    hub: 'clientes',
    hubLabel: 'Clientes e Contratos',
    tabId: 'propostas',
    route: '/clientes?aba=propostas',
    permission: 'proposals:view',
    description: 'Orçamentos de buffet com PDF anexado, versões e conversão em contrato.',
    keywords: ['proposta', 'orcamento', 'pdf', 'valores', 'convidados'],
    stage: 11,
    implemented: true,
  },
  {
    id: 'contratos-eventos',
    label: 'Contratos de Eventos',
    icon: FileSignature,
    hub: 'clientes',
    hubLabel: 'Clientes e Contratos',
    tabId: 'contratos',
    route: '/clientes?aba=contratos',
    permission: 'contracts:view',
    description: 'Modelos de contrato de buffet, assinatura digital, aditivos e versões.',
    keywords: ['contrato', 'assinatura', 'aditivo', 'clausulas', 'termo'],
    stage: 10,
    implemented: true,
  },

  // 4. Cardápios e Estoque
  {
    id: 'cardapios-fichas',
    label: 'Cardápios e Fichas',
    icon: UtensilsCrossed,
    hub: 'cardapios',
    hubLabel: 'Cardápios e Estoque',
    tabId: 'cardapios',
    route: '/cardapios?aba=cardapios',
    permission: 'menus:view',
    description: 'Insumos, fichas técnicas, pacotes de buffet, serviços extras, etiquetas e análise de custos.',
    keywords: [
      'cardapio',
      'ficha tecnica',
      'receita',
      'pacote',
      'bolo',
      'coquetel',
      'jantar',
      'insumos',
      'servicos extras',
      'etiquetas',
      'desperdicio',
    ],
    stage: 6,
    implemented: true,
  },
  {
    id: 'insumos-estoque',
    label: 'Insumos e Estoque',
    icon: Package,
    hub: 'cardapios',
    hubLabel: 'Cardápios e Estoque',
    tabId: 'estoque',
    route: '/cardapios?aba=estoque',
    permission: 'inventory:view',
    description: 'Lotes FEFO, validades, reservas por evento, utensílios/patrimônio, inventário físico e Curva ABC.',
    keywords: ['estoque', 'insumo', 'ingrediente', 'bebida', 'descartaveis', 'validade', 'lote', 'patrimonio', 'inventario', 'fefo', 'abc'],
    stage: 8,
    implemented: true,
  },
  {
    id: 'compras-fornecedores',
    label: 'Compras e Fornecedores',
    icon: ShoppingCart,
    hub: 'cardapios',
    hubLabel: 'Cardápios e Estoque',
    tabId: 'compras',
    route: '/cardapios?aba=compras',
    permission: 'purchases:view',
    description: 'Pedidos de compra, recebimento parcial/total com NF-e XML, lista de compras agrupada e fornecedores.',
    keywords: ['compras', 'fornecedor', 'hortifruti', 'acougue', 'bebidas', 'lista de compras agrupada', 'nfe', 'xml', 'importacao'],
    stage: 8,
    implemented: true,
  },

  // 5. Operação e Equipe
  {
    id: 'producao-cozinha',
    label: 'Produção e Cozinha',
    icon: ChefHat,
    hub: 'operacao',
    hubLabel: 'Operação e Equipe',
    tabId: 'cozinha',
    route: '/operacao?aba=cozinha',
    permission: 'production:view',
    description: 'Ficha operacional automática do contrato, cronograma D-7/D-1 e checklist da cozinha.',
    keywords: ['producao', 'cozinha', 'ficha operacional', 'preparo', 'lista de compras'],
    stage: 12,
    implemented: true,
  },
  {
    id: 'equipe-escalas',
    label: 'Equipe e Escalas',
    icon: ClipboardList,
    hub: 'operacao',
    hubLabel: 'Operação e Equipe',
    tabId: 'equipe',
    route: '/operacao?aba=equipe',
    permission: 'team:view',
    description: 'Garçons, cozinheiros, freelancers, diárias, disponibilidade, consultores comerciais e comissões.',
    keywords: ['equipe', 'garcom', 'freelancer', 'escala', 'diaria', 'cache', 'consultor', 'comissao', 'disponibilidade'],
    stage: 5,
    implemented: true,
  },
  {
    id: 'logistica-diad',
    label: 'Logística e Dia D',
    icon: Truck,
    hub: 'operacao',
    hubLabel: 'Operação e Equipe',
    tabId: 'logistica',
    route: '/operacao?aba=logistica',
    permission: 'logistics:view',
    description: 'Veículos, transporte para eventos externos, checklists de carga e montagem.',
    keywords: ['logistica', 'veiculo', 'transporte', 'dia d', 'montagem', 'utensilios'],
    stage: 18,
  },

  // 6. Financeiro
  {
    id: 'contas-fluxo',
    label: 'Contas e Fluxo',
    icon: Wallet,
    hub: 'financeiro',
    hubLabel: 'Financeiro',
    tabId: 'contas',
    route: '/financeiro?aba=contas',
    permission: 'finance:view',
    description: 'Contas a receber e pagar, parcelas, despesas avulsas, caixas, transferências e saldos iniciais.',
    keywords: ['financeiro', 'contas', 'pagar', 'receber', 'fluxo', 'caixa', 'parcela', 'despesa avulsa', 'saldo inicial'],
    stage: 7,
    implemented: true,
  },
  {
    id: 'fechamento-eventos',
    label: 'Fechamento e Parceria',
    icon: Handshake,
    hub: 'financeiro',
    hubLabel: 'Financeiro',
    tabId: 'fechamento',
    route: '/financeiro?aba=fechamento',
    permission: 'closing:view',
    description: 'Base única da festa, DRE, 30% estrutura, Pix de compras e relatórios ZiNC e Parceria.',
    keywords: ['fechamento', 'dre', 'parceria', 'socia', 'pix', '30%', 'extras', 'lucro'],
    stage: 14,
    implemented: true,
  },
  {
    id: 'pagamentos-maquininhas',
    label: 'Pix e Maquininhas',
    icon: CreditCard,
    hub: 'financeiro',
    hubLabel: 'Financeiro',
    tabId: 'pagamentos',
    route: '/financeiro?aba=pagamentos',
    permission: 'payments:view',
    description: 'Cobranças Pix, links de pagamento e cadastro de maquininhas SumUp e outras marcas.',
    keywords: ['pix', 'cartao', 'maquininha', 'sumup', 'terminal', 'taxa', 'estorno'],
    stage: 13,
    implemented: true,
  },

  // 7. Relatórios
  {
    id: 'painel-relatorios',
    label: 'Painel e Indicadores',
    icon: BarChart3,
    hub: 'relatorios',
    hubLabel: 'Relatórios',
    tabId: 'painel',
    route: '/relatorios?aba=painel',
    permission: 'reports:view',
    description: 'Indicadores do Buffet, gráficos 2D comparativos e central de aprovações do Dono.',
    keywords: ['dashboard', 'relatorio', 'grafico', 'aprovacao', 'margem', 'satisfacao'],
    stage: 19,
  },

  // 8. Administração
  {
    id: 'dados-empresa',
    label: 'Dados da Empresa',
    icon: Building2,
    hub: 'administracao',
    hubLabel: 'Administração',
    tabId: 'empresa',
    route: '/administracao?aba=empresa',
    permission: 'admin:company',
    description: 'Cadastro do ZiNC Buffet: CNPJ, endereço, logotipo, chave Pix e textos padrão.',
    keywords: ['empresa', 'cnpj', 'logo', 'pix', 'razao social', 'configuracoes'],
    stage: 3,
    implemented: true,
  },
  {
    id: 'usuarios-perfis',
    label: 'Usuários e Perfis',
    icon: ShieldCheck,
    hub: 'administracao',
    hubLabel: 'Administração',
    tabId: 'usuarios',
    route: '/administracao?aba=usuarios',
    permission: 'admin:users',
    description: 'Contas de acesso, permissões individuais por módulo, recuperação de senha e auditoria.',
    keywords: ['usuario', 'perfil', 'permissao', 'senha', 'auditoria', 'acesso'],
    stage: 3,
    implemented: true,
  },
  {
    id: 'diagnostico-backup',
    label: 'Diagnóstico e Backup',
    icon: Wrench,
    hub: 'administracao',
    hubLabel: 'Administração',
    tabId: 'diagnostico',
    route: '/administracao?aba=diagnostico',
    permission: 'diagnostics:view',
    description: 'Copiar erro para a IA, logs do sistema, backup local e atualizações do aplicativo.',
    keywords: ['diagnostico', 'erro', 'backup', 'atualizacao', 'logs', 'suporte'],
    stage: 4,
    implemented: true,
  },
  {
    id: 'design-system',
    label: 'Design System',
    icon: LayoutGrid,
    hub: 'administracao',
    hubLabel: 'Administração',
    tabId: 'design-system',
    route: '/administracao?aba=design-system',
    permission: 'admin:company',
    description: 'Catálogo interativo de componentes, estados, acessibilidade e gráficos 2D do ZiNC Buffet.',
    keywords: ['design system', 'componentes', 'graficos', 'tabela', 'cores', 'ui'],
    stage: 2,
    implemented: true,
  },
];

export function getMenuItemsByHub(hub: HubId): MenuRegistryItem[] {
  return MENU_REGISTRY.filter((item) => item.hub === hub);
}

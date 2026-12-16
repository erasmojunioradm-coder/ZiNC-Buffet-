import type { PrismaClient } from '@prisma/client';
import {
  DEFAULT_CONTRACT_TEMPLATES,
  INITIAL_ROLES,
  PERMISSION_CATALOG,
} from '@zinc/shared';

const DEFAULT_SEQUENCES = [
  { documentType: 'EVENT', prefix: 'EVT-', currentValue: 0, padding: 4 },
  { documentType: 'PROPOSAL', prefix: 'PROP-', currentValue: 0, padding: 4 },
  { documentType: 'CONTRACT', prefix: 'CONT-', currentValue: 0, padding: 4 },
  { documentType: 'CONTRACT_TEMPLATE', prefix: 'MOD-', currentValue: 0, padding: 4 },
  { documentType: 'RECEIPT', prefix: 'REC-', currentValue: 0, padding: 4 },
  { documentType: 'SUPPLY', prefix: 'INS-', currentValue: 0, padding: 4 },
  { documentType: 'RECIPE', prefix: 'FIC-', currentValue: 0, padding: 4 },
  { documentType: 'PACKAGE', prefix: 'PAC-', currentValue: 0, padding: 4 },
  { documentType: 'EXTRA_SERVICE', prefix: 'SRV-', currentValue: 0, padding: 4 },
  { documentType: 'FINANCE_ENTRY', prefix: 'FIN-', currentValue: 0, padding: 4 },
  { documentType: 'BANK_TRANSFER', prefix: 'TRF-', currentValue: 0, padding: 4 },
  { documentType: 'STOCK_MOV', prefix: 'MOV-', currentValue: 0, padding: 5 },
  { documentType: 'ASSET', prefix: 'PAT-', currentValue: 0, padding: 4 },
  { documentType: 'INVENTORY', prefix: 'INV-', currentValue: 0, padding: 4 },
  { documentType: 'REQUISITION', prefix: 'REQ-', currentValue: 0, padding: 4 },
  { documentType: 'PURCHASE', prefix: 'CMP-', currentValue: 0, padding: 4 },
  { documentType: 'PRODUCTION_ORDER', prefix: 'PROD-', currentValue: 0, padding: 4 },
  { documentType: 'PAYMENT_CHARGE', prefix: 'PAG-', currentValue: 0, padding: 4 },
  { documentType: 'PAYMENT_REFUND', prefix: 'EST-', currentValue: 0, padding: 4 },
  { documentType: 'EVENT_CLOSING', prefix: 'FEC-', currentValue: 0, padding: 4 },
  { documentType: 'CRM_LEAD', prefix: 'CRM-', currentValue: 0, padding: 4 },
];

const DEFAULT_CHART_ACCOUNTS = [
  { code: '1.01', name: 'Contratos de Festas e Eventos', type: 'receita', parentGroup: 'Receitas de Eventos' },
  { code: '1.02', name: 'Sinais e Pré-reservas', type: 'receita', parentGroup: 'Receitas de Eventos' },
  { code: '1.03', name: 'Serviços Extras e Aditivos', type: 'receita', parentGroup: 'Receitas de Eventos' },
  { code: '1.04', name: 'Degustações e Outras Receitas', type: 'receita', parentGroup: 'Outras Receitas' },
  { code: '2.01', name: 'Alimentos e Insumos Culinários', type: 'despesa', parentGroup: 'Custos Diretos de Buffet' },
  { code: '2.02', name: 'Bebidas e Gelo', type: 'despesa', parentGroup: 'Custos Diretos de Buffet' },
  { code: '2.03', name: 'Descartáveis e Embalagens', type: 'despesa', parentGroup: 'Custos Diretos de Buffet' },
  { code: '2.04', name: 'Equipe e Diárias de Eventos', type: 'despesa', parentGroup: 'Custos Diretos de Buffet' },
  { code: '2.05', name: 'Comissões Comerciais', type: 'despesa', parentGroup: 'Despesas Comerciais' },
  { code: '2.06', name: 'Aluguel de Salão / Cozinha', type: 'despesa', parentGroup: 'Despesas Operacionais' },
  { code: '2.07', name: 'Energia, Água, Gás e Internet', type: 'despesa', parentGroup: 'Despesas Operacionais' },
  { code: '2.08', name: 'Manutenção e Utensílios', type: 'despesa', parentGroup: 'Despesas Operacionais' },
  { code: '2.09', name: 'Marketing e Divulgação', type: 'despesa', parentGroup: 'Despesas Comerciais' },
  { code: '2.10', name: 'Impostos e Taxas Bancárias', type: 'despesa', parentGroup: 'Despesas Financeiras e Fiscais' },
];

const DEFAULT_COST_CENTERS = [
  { code: 'CC-ADM', name: 'Administrativo Geral', type: 'administrativo', notes: 'Estrutura, aluguel, contas fixas e gestão do ZiNC Buffet.' },
  { code: 'CC-COZ', name: 'Cozinha e Produção', type: 'administrativo', notes: 'Compras gerais, gás, utensílios e produção culinária.' },
  { code: 'CC-EVT', name: 'Salão e Eventos Gerais', type: 'evento_festa', notes: 'Operação de salão e eventos sem centro específico.' },
];

export async function seedRolesPermissionsAndDefaults(prisma: PrismaClient): Promise<void> {
  // 1. Catálogo de permissões
  for (const perm of PERMISSION_CATALOG) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      create: {
        code: perm.code,
        module: perm.module,
        action: perm.action,
        label: `${perm.moduleLabel} — ${perm.actionLabel}`,
        description: perm.description,
      },
      update: {
        module: perm.module,
        action: perm.action,
        label: `${perm.moduleLabel} — ${perm.actionLabel}`,
        description: perm.description,
      },
    });
  }

  const allDbPermissions = await prisma.permission.findMany();
  const permByCode = new Map(allDbPermissions.map((p) => [p.code, p]));

  // 2. Perfis iniciais sugeridos (cria apenas os ausentes para preservar edições do Dono)
  for (const roleSeed of INITIAL_ROLES) {
    const existing = await prisma.role.findUnique({ where: { slug: roleSeed.slug } });
    if (!existing) {
      const created = await prisma.role.create({
        data: {
          companyId: 'singleton',
          slug: roleSeed.slug,
          name: roleSeed.name,
          description: roleSeed.description,
          isSystem: roleSeed.isSystem,
          isAdmin: roleSeed.isAdmin,
        },
      });

      for (const code of roleSeed.permissions) {
        const perm = permByCode.get(code);
        if (perm) {
          await prisma.rolePermission.create({
            data: { roleId: created.id, permissionId: perm.id },
          });
        }
      }
    } else if (roleSeed.slug === 'dono') {
      // Garante que o perfil Dono sempre mantenha acesso às novas permissões do catálogo
      const existingLinks = await prisma.rolePermission.findMany({
        where: { roleId: existing.id },
        select: { permissionId: true },
      });
      const linkedIds = new Set(existingLinks.map((l) => l.permissionId));
      for (const perm of allDbPermissions) {
        if (!linkedIds.has(perm.id)) {
          await prisma.rolePermission.create({
            data: { roleId: existing.id, permissionId: perm.id },
          });
        }
      }
    }
  }

  // 3. Sequências exclusivas de documentos da ZiNC Buffet
  for (const seq of DEFAULT_SEQUENCES) {
    const existingSeq = await prisma.documentSequence.findUnique({
      where: { documentType: seq.documentType },
    });
    if (!existingSeq) {
      await prisma.documentSequence.create({
        data: {
          companyId: 'singleton',
          documentType: seq.documentType,
          prefix: seq.prefix,
          currentValue: seq.currentValue,
          padding: seq.padding,
        },
      });
    }
  }

  // 4. Plano de contas padrão do ZiNC Buffet (cria apenas se a base estiver vazia)
  const existingChartCount = await prisma.chartAccount.count({ where: { companyId: 'singleton' } });
  if (existingChartCount === 0) {
    for (const acc of DEFAULT_CHART_ACCOUNTS) {
      await prisma.chartAccount.create({
        data: {
          companyId: 'singleton',
          code: acc.code,
          name: acc.name,
          type: acc.type,
          parentGroup: acc.parentGroup,
          isSystem: true,
          active: true,
        },
      });
    }
  }

  // 5. Centros de custo iniciais
  const existingCostCentersCount = await prisma.costCenter.count({ where: { companyId: 'singleton' } });
  if (existingCostCentersCount === 0) {
    for (const cc of DEFAULT_COST_CENTERS) {
      await prisma.costCenter.create({
        data: {
          companyId: 'singleton',
          code: cc.code,
          name: cc.name,
          type: cc.type,
          notes: cc.notes,
          active: true,
        },
      });
    }
  }

  // 6. Caixa inicial padrão (sem saldos fictícios)
  const existingBankCount = await prisma.bankAccount.count({ where: { companyId: 'singleton' } });
  if (existingBankCount === 0) {
    await prisma.bankAccount.create({
      data: {
        companyId: 'singleton',
        name: 'Caixa Interno ZiNC Buffet',
        accountType: 'caixa_fisico',
        initialBalanceCents: 0,
        currentBalanceCents: 0,
        isDefault: true,
        active: true,
      },
    });
  }

  // 7. Salão próprio inicial padrão (apenas se ainda não houver espaços cadastrados)
  const existingVenueCount = await prisma.eventVenue.count({ where: { companyId: 'singleton' } });
  if (existingVenueCount === 0) {
    await prisma.eventVenue.create({
      data: {
        companyId: 'singleton',
        name: 'Salão Principal ZiNC Buffet',
        isOwnSpace: true,
        capacityGuests: 200,
        turnaroundMinutes: 60,
        defaultFeeCents: 0,
        notes: 'Espaço principal do ZiNC Buffet.',
        active: true,
      },
    });
  }

  // 7b. Modelos iniciais de contrato do ZiNC Buffet
  const existingTemplateCount = await prisma.contractTemplate.count({
    where: { companyId: 'singleton' },
  });
  if (existingTemplateCount === 0) {
    for (const tpl of DEFAULT_CONTRACT_TEMPLATES) {
      await prisma.contractTemplate.create({
        data: {
          companyId: 'singleton',
          code: tpl.code,
          name: tpl.name,
          eventProfile: tpl.eventProfile,
          description: tpl.description,
          bodyText: tpl.bodyText,
          isDefault: tpl.isDefault,
          active: true,
        },
      });
    }
  }

  // 8. Configuração inicial de recuperação/e-mail
  const recoverySetting = await prisma.setting.findUnique({
    where: { key: 'auth.recovery' },
  });
  if (!recoverySetting) {
    await prisma.setting.create({
      data: {
        key: 'auth.recovery',
        companyId: 'singleton',
        valueJson: JSON.stringify({
          emailRecoveryEnabled: false,
          smtpHost: '',
          smtpPort: 587,
          smtpFrom: '',
          appPublicUrl: '',
        }),
      },
    });
  }
}

import type { PrismaClient } from '@prisma/client';
import { INITIAL_ROLES, PERMISSION_CATALOG } from '@zinc/shared';

const DEFAULT_SEQUENCES = [
  { documentType: 'EVENT', prefix: 'EVT-', currentValue: 0, padding: 4 },
  { documentType: 'PROPOSAL', prefix: 'PROP-', currentValue: 0, padding: 4 },
  { documentType: 'CONTRACT', prefix: 'CONT-', currentValue: 0, padding: 4 },
  { documentType: 'RECEIPT', prefix: 'REC-', currentValue: 0, padding: 4 },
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

  // 4. Configuração inicial de recuperação/e-mail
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

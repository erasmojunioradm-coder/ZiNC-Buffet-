import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  ALL_PERMISSION_CODES,
  AppError,
  ErrorCode,
  adminResetPasswordSchema,
  createUserAccountSchema,
  employeePayloadSchema,
  rolePayloadSchema,
  systemSettingsSchema,
  updateUserAccountSchema,
} from '@zinc/shared';
import {
  generateOneTimeResetCode,
  generateProvisionalPassword,
  hashPassword,
  hashToken,
} from '../auth/crypto.js';
import { requireAnyPermission, requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';

function slugifyRoleName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function registerAdminRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  // Catálogo de permissões
  app.get('/api/v1/admin/permissions', async (request) => {
    requireAnyPermission(request, ['admin:users', 'admin:roles']);
    return prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
    });
  });

  // Perfis e matriz de permissões
  app.get('/api/v1/admin/roles', async (request) => {
    requireAnyPermission(request, ['admin:users', 'admin:roles']);
    const roles = await prisma.role.findMany({
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
    });

    return roles.map((role) => ({
      id: role.id,
      slug: role.slug,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      isAdmin: role.isAdmin,
      userCount: role._count.users,
      permissions: role.rolePermissions.map((rp) => rp.permission.code),
    }));
  });

  app.post('/api/v1/admin/roles', async (request, reply) => {
    const auth = requirePermission(request, 'admin:roles');
    const parsed = rolePayloadSchema.parse(request.body);

    const baseSlug = slugifyRoleName(parsed.name) || 'perfil';
    let slug = baseSlug;
    let suffix = 2;
    while (await prisma.role.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const perms = await prisma.permission.findMany({
      where: { code: { in: parsed.permissions } },
    });

    const created = await prisma.role.create({
      data: {
        companyId: 'singleton',
        slug,
        name: parsed.name,
        description: parsed.description,
        isSystem: false,
        isAdmin: parsed.isAdmin,
        rolePermissions: {
          create: perms.map((p) => ({ permissionId: p.id })),
        },
      },
      include: {
        rolePermissions: { include: { permission: true } },
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'ROLE_CREATED',
      entityType: 'Role',
      entityId: created.id,
      summary: `Perfil "${created.name}" criado com ${perms.length} permissões.`,
      after: {
        name: created.name,
        isAdmin: created.isAdmin,
        permissions: perms.map((p) => p.code),
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send({
      id: created.id,
      slug: created.slug,
      name: created.name,
      description: created.description,
      isSystem: created.isSystem,
      isAdmin: created.isAdmin,
      userCount: 0,
      permissions: created.rolePermissions.map((rp) => rp.permission.code),
    });
  });

  app.put('/api/v1/admin/roles/:id', async (request) => {
    const auth = requirePermission(request, 'admin:roles');
    const { id } = request.params as { id: string };
    const parsed = rolePayloadSchema.parse(request.body);

    const existing = await prisma.role.findUnique({
      where: { id },
      include: { rolePermissions: { include: { permission: true } } },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Perfil não encontrado.', 404);
    }

    if (existing.slug === 'dono' && !auth.isOwner) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        'Somente o Dono pode editar o perfil Dono.',
        403,
      );
    }

    const permissionCodes =
      existing.slug === 'dono' ? ALL_PERMISSION_CODES : parsed.permissions;
    const perms = await prisma.permission.findMany({
      where: { code: { in: permissionCodes } },
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: existing.id } });
      return tx.role.update({
        where: { id: existing.id },
        data: {
          name: parsed.name,
          description: parsed.description,
          isAdmin: existing.slug === 'dono' ? true : parsed.isAdmin,
          rolePermissions: {
            create: perms.map((p) => ({ permissionId: p.id })),
          },
        },
        include: {
          rolePermissions: { include: { permission: true } },
          _count: { select: { users: true } },
        },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'ROLE_UPDATED',
      entityType: 'Role',
      entityId: updated.id,
      summary: `Permissões do perfil "${updated.name}" atualizadas (${perms.length} permissões).`,
      before: {
        name: existing.name,
        isAdmin: existing.isAdmin,
        permissions: existing.rolePermissions.map((rp) => rp.permission.code),
      },
      after: {
        name: updated.name,
        isAdmin: updated.isAdmin,
        permissions: perms.map((p) => p.code),
      },
      ipAddress: request.ip,
    });

    return {
      id: updated.id,
      slug: updated.slug,
      name: updated.name,
      description: updated.description,
      isSystem: updated.isSystem,
      isAdmin: updated.isAdmin,
      userCount: updated._count.users,
      permissions: updated.rolePermissions.map((rp) => rp.permission.code),
    };
  });

  app.delete('/api/v1/admin/roles/:id', async (request) => {
    const auth = requirePermission(request, 'admin:roles');
    const { id } = request.params as { id: string };

    const existing = await prisma.role.findUnique({
      where: { id },
      include: { _count: { select: { users: true } } },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Perfil não encontrado.', 404);
    }
    if (existing.isSystem) {
      throw new AppError(
        ErrorCode.CONFLICT,
        'Perfis padrão do ZiNC Buffet não podem ser excluídos.',
        409,
      );
    }
    if (existing._count.users > 0) {
      throw new AppError(
        ErrorCode.CONFLICT,
        'Reatribua os usuários vinculados antes de excluir este perfil.',
        409,
      );
    }

    await prisma.role.delete({ where: { id: existing.id } });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'ROLE_DELETED',
      entityType: 'Role',
      entityId: existing.id,
      summary: `Perfil "${existing.name}" excluído.`,
      before: { name: existing.name, slug: existing.slug },
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // Funcionários (separados de usuários de login — não gera conta automaticamente)
  app.get('/api/v1/admin/employees', async (request) => {
    requirePermission(request, 'admin:users');
    const employees = await prisma.employee.findMany({
      where: { deletedAt: null },
      orderBy: { fullName: 'asc' },
      include: {
        user: {
          select: { id: true, email: true, active: true },
        },
      },
    });
    return employees;
  });

  app.post('/api/v1/admin/employees', async (request, reply) => {
    const auth = requirePermission(request, 'admin:users');
    const parsed = employeePayloadSchema.parse(request.body);

    const created = await prisma.employee.create({
      data: {
        companyId: 'singleton',
        fullName: parsed.fullName,
        cpf: parsed.cpf,
        email: parsed.email,
        phone: parsed.phone,
        jobTitle: parsed.jobTitle,
        notes: parsed.notes,
        active: parsed.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EMPLOYEE_CREATED',
      entityType: 'Employee',
      entityId: created.id,
      summary: `Funcionário "${created.fullName}" (${created.jobTitle}) cadastrado sem acesso automático de login.`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send(created);
  });

  app.put('/api/v1/admin/employees/:id', async (request) => {
    const auth = requirePermission(request, 'admin:users');
    const { id } = request.params as { id: string };
    const parsed = employeePayloadSchema.parse(request.body);

    const existing = await prisma.employee.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Funcionário não encontrado.', 404);
    }

    const updated = await prisma.employee.update({
      where: { id: existing.id },
      data: {
        fullName: parsed.fullName,
        cpf: parsed.cpf,
        email: parsed.email,
        phone: parsed.phone,
        jobTitle: parsed.jobTitle,
        notes: parsed.notes,
        active: parsed.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EMPLOYEE_UPDATED',
      entityType: 'Employee',
      entityId: updated.id,
      summary: `Cadastro do funcionário "${updated.fullName}" atualizado.`,
      before: existing,
      after: updated,
      ipAddress: request.ip,
    });

    return updated;
  });

  app.delete('/api/v1/admin/employees/:id', async (request) => {
    const auth = requirePermission(request, 'admin:users');
    const { id } = request.params as { id: string };

    const existing = await prisma.employee.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Funcionário não encontrado.', 404);
    }

    await prisma.employee.update({
      where: { id: existing.id },
      data: { active: false, deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EMPLOYEE_DELETED',
      entityType: 'Employee',
      entityId: existing.id,
      summary: `Funcionário "${existing.fullName}" inativado (exclusão lógica).`,
      before: existing,
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // Contas de usuários + permissões individuais
  app.get('/api/v1/admin/users', async (request) => {
    requirePermission(request, 'admin:users');
    const users = await prisma.user.findMany({
      where: { deletedAt: null },
      orderBy: [{ isOwner: 'desc' }, { name: 'asc' }],
      include: {
        role: {
          include: {
            rolePermissions: { include: { permission: true } },
          },
        },
        employee: {
          select: { id: true, fullName: true, jobTitle: true },
        },
        userPermissions: {
          include: { permission: true },
        },
      },
    });

    return users.map((u) => {
      const effectiveSet = new Set(
        u.isOwner
          ? ALL_PERMISSION_CODES
          : u.role.rolePermissions.map((rp) => rp.permission.code),
      );
      if (!u.isOwner) {
        for (const ov of u.userPermissions) {
          if (ov.granted) effectiveSet.add(ov.permission.code);
          else effectiveSet.delete(ov.permission.code);
        }
      }

      return {
        id: u.id,
        name: u.name,
        cpf: u.cpf,
        email: u.email,
        phone: u.phone,
        isOwner: u.isOwner,
        active: u.active,
        mustChangePassword: u.mustChangePassword,
        lockedUntil: u.lockedUntil,
        lastLoginAt: u.lastLoginAt,
        roleId: u.roleId,
        roleName: u.role.name,
        roleSlug: u.role.slug,
        employeeId: u.employeeId,
        employee: u.employee,
        permissionOverrides: u.userPermissions.map((ov) => ({
          code: ov.permission.code,
          granted: ov.granted,
        })),
        effectivePermissions: Array.from(effectiveSet).sort(),
      };
    });
  });

  app.post('/api/v1/admin/users', async (request, reply) => {
    const auth = requirePermission(request, 'admin:users');
    const parsed = createUserAccountSchema.parse(request.body);

    const existingEmail = await prisma.user.findUnique({ where: { email: parsed.email } });
    if (existingEmail) {
      throw new AppError(
        ErrorCode.CONFLICT,
        'Já existe uma conta cadastrada com este e-mail.',
        409,
      );
    }

    const role = await prisma.role.findUnique({ where: { id: parsed.roleId } });
    if (!role) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Perfil de acesso não encontrado.', 404);
    }
    if (role.slug === 'dono' && !auth.isOwner) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        'Somente o Dono pode atribuir o perfil Dono.',
        403,
      );
    }

    if (parsed.employeeId) {
      const emp = await prisma.employee.findFirst({
        where: { id: parsed.employeeId, deletedAt: null },
        include: { user: true },
      });
      if (!emp) {
        throw new AppError(ErrorCode.NOT_FOUND, 'Funcionário vinculado não encontrado.', 404);
      }
      if (emp.user) {
        throw new AppError(
          ErrorCode.CONFLICT,
          'Este funcionário já possui uma conta de acesso vinculada.',
          409,
        );
      }
    }

    const passwordHash = await hashPassword(parsed.password);
    const overrideCodes = parsed.permissionOverrides.map((o) => o.code);
    const permRows = overrideCodes.length
      ? await prisma.permission.findMany({ where: { code: { in: overrideCodes } } })
      : [];
    const permIdByCode = new Map(permRows.map((p) => [p.code, p.id]));

    const created = await prisma.user.create({
      data: {
        companyId: 'singleton',
        name: parsed.name,
        cpf: parsed.cpf,
        email: parsed.email,
        phone: parsed.phone,
        passwordHash,
        isOwner: false,
        active: parsed.active,
        mustChangePassword: parsed.mustChangePassword,
        roleId: role.id,
        employeeId: parsed.employeeId,
        userPermissions: {
          create: parsed.permissionOverrides
            .filter((ov) => permIdByCode.has(ov.code))
            .map((ov) => ({
              permissionId: permIdByCode.get(ov.code)!,
              granted: ov.granted,
            })),
        },
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: created.id,
      summary: `Conta de acesso criada para "${created.name}" (${created.email}) no perfil ${role.name}.`,
      after: {
        name: created.name,
        email: created.email,
        roleName: role.name,
        employeeId: created.employeeId,
        overridesCount: parsed.permissionOverrides.length,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send({
      id: created.id,
      name: created.name,
      email: created.email,
      roleId: created.roleId,
      active: created.active,
    });
  });

  app.put('/api/v1/admin/users/:id', async (request) => {
    const auth = requirePermission(request, 'admin:users');
    const { id } = request.params as { id: string };
    const parsed = updateUserAccountSchema.parse(request.body);

    const existing = await prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: { role: true },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Usuário não encontrado.', 404);
    }
    if (existing.isOwner && !auth.isOwner) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        'Somente o Dono pode alterar a conta do Dono.',
        403,
      );
    }
    if (existing.isOwner && !parsed.active) {
      throw new AppError(
        ErrorCode.CONFLICT,
        'A conta principal do Dono não pode ser desativada.',
        409,
      );
    }

    if (parsed.email !== existing.email) {
      const taken = await prisma.user.findFirst({
        where: { email: parsed.email, id: { not: existing.id } },
      });
      if (taken) {
        throw new AppError(ErrorCode.CONFLICT, 'Este e-mail já está em uso.', 409);
      }
    }

    const role = await prisma.role.findUnique({ where: { id: parsed.roleId } });
    if (!role) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Perfil selecionado não encontrado.', 404);
    }

    const overrideCodes = parsed.permissionOverrides.map((o) => o.code);
    const permRows = overrideCodes.length
      ? await prisma.permission.findMany({ where: { code: { in: overrideCodes } } })
      : [];
    const permIdByCode = new Map(permRows.map((p) => [p.code, p.id]));

    const updated = await prisma.$transaction(async (tx) => {
      await tx.userPermission.deleteMany({ where: { userId: existing.id } });
      return tx.user.update({
        where: { id: existing.id },
        data: {
          name: parsed.name,
          cpf: parsed.cpf,
          email: parsed.email,
          phone: parsed.phone,
          roleId: existing.isOwner ? existing.roleId : role.id,
          employeeId: parsed.employeeId,
          active: existing.isOwner ? true : parsed.active,
          userPermissions: existing.isOwner
            ? undefined
            : {
                create: parsed.permissionOverrides
                  .filter((ov) => permIdByCode.has(ov.code))
                  .map((ov) => ({
                    permissionId: permIdByCode.get(ov.code)!,
                    granted: ov.granted,
                  })),
              },
        },
      });
    });

    if (!updated.active) {
      await prisma.session.updateMany({
        where: { userId: updated.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: updated.id,
      summary: `Conta de "${updated.name}" (${updated.email}) atualizada.`,
      before: {
        name: existing.name,
        email: existing.email,
        roleId: existing.roleId,
        active: existing.active,
      },
      after: {
        name: updated.name,
        email: updated.email,
        roleId: updated.roleId,
        active: updated.active,
        overridesCount: parsed.permissionOverrides.length,
      },
      ipAddress: request.ip,
    });

    return { ok: true, id: updated.id };
  });

  app.delete('/api/v1/admin/users/:id', async (request) => {
    const auth = requirePermission(request, 'admin:users');
    const { id } = request.params as { id: string };

    const existing = await prisma.user.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Usuário não encontrado.', 404);
    }
    if (existing.isOwner) {
      throw new AppError(
        ErrorCode.CONFLICT,
        'A conta do Dono não pode ser excluída.',
        409,
      );
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: existing.id },
        data: { active: false, deletedAt: new Date() },
      }),
      prisma.session.updateMany({
        where: { userId: existing.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'USER_DELETED',
      entityType: 'User',
      entityId: existing.id,
      summary: `Conta de acesso "${existing.email}" removida (exclusão lógica).`,
      before: { name: existing.name, email: existing.email },
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // Recuperação segura iniciada pelo Dono/Administrador (código de uso único ou senha provisória)
  app.post('/api/v1/admin/users/:id/reset-password', async (request) => {
    const auth = requirePermission(request, 'admin:users');
    const { id } = request.params as { id: string };
    const parsed = adminResetPasswordSchema.parse(request.body ?? {});

    const target = await prisma.user.findFirst({ where: { id, deletedAt: null } });
    if (!target) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Usuário não encontrado.', 404);
    }
    if (target.isOwner && !auth.isOwner) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        'Somente o próprio Dono pode redefinir o acesso do Dono.',
        403,
      );
    }

    // Invalida códigos anteriores ainda não utilizados
    await prisma.passwordResetToken.updateMany({
      where: { userId: target.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    if (parsed.mode === 'provisional_password') {
      const provisionalPassword = generateProvisionalPassword();
      const provisionalHash = await hashPassword(provisionalPassword);

      await prisma.$transaction([
        prisma.user.update({
          where: { id: target.id },
          data: {
            passwordHash: provisionalHash,
            mustChangePassword: true,
            failedLoginAttempts: 0,
            lockedUntil: null,
          },
        }),
        prisma.session.updateMany({
          where: { userId: target.id, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
      ]);

      await recordAudit(prisma, {
        actorUserId: auth.userId,
        actorName: auth.name,
        actorEmail: auth.email,
        action: 'AUTH_ADMIN_PROVISIONAL_PASSWORD_ISSUED',
        entityType: 'User',
        entityId: target.id,
        summary: `Senha provisória gerada por ${auth.name} para ${target.email} (troca obrigatória no próximo login).`,
        ipAddress: request.ip,
      });

      return {
        mode: 'provisional_password' as const,
        provisionalPassword,
        mustChangePassword: true,
      };
    }

    const token = generateOneTimeResetCode();
    const expiresAt = new Date(Date.now() + 30 * 60_000);

    await prisma.passwordResetToken.create({
      data: {
        userId: target.id,
        tokenHash: hashToken(token),
        mode: 'admin_token',
        createdByUserId: auth.userId,
        expiresAt,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'AUTH_ADMIN_RESET_ISSUED',
      entityType: 'PasswordResetToken',
      entityId: target.id,
      summary: `Código de uso único de redefinição gerado por ${auth.name} para ${target.email}.`,
      ipAddress: request.ip,
    });

    return {
      mode: 'token' as const,
      token,
      expiresAt: expiresAt.toISOString(),
    };
  });

  // Trilha de auditoria
  app.get('/api/v1/admin/audit', async (request) => {
    requirePermission(request, 'admin:audit');
    const query = request.query as {
      action?: string;
      entityType?: string;
      search?: string;
      limit?: string;
    };

    const take = Math.min(Math.max(Number(query.limit ?? 100) || 100, 10), 250);
    const search = query.search?.trim();

    return prisma.auditLog.findMany({
      where: {
        ...(query.action ? { action: query.action } : {}),
        ...(query.entityType ? { entityType: query.entityType } : {}),
        ...(search
          ? {
              OR: [
                { summary: { contains: search } },
                { actorName: { contains: search } },
                { actorEmail: { contains: search } },
                { action: { contains: search } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
  });

  // Configurações e numeração de documentos
  app.get('/api/v1/admin/settings', async (request) => {
    requireAnyPermission(request, ['admin:settings', 'admin:company']);
    const [recoverySetting, sequences] = await Promise.all([
      prisma.setting.findUnique({ where: { key: 'auth.recovery' } }),
      prisma.documentSequence.findMany({ orderBy: { documentType: 'asc' } }),
    ]);

    return {
      recovery: recoverySetting
        ? JSON.parse(recoverySetting.valueJson)
        : {
            emailRecoveryEnabled: false,
            smtpHost: '',
            smtpPort: 587,
            smtpFrom: '',
            appPublicUrl: '',
          },
      sequences,
    };
  });

  app.put('/api/v1/admin/settings', async (request) => {
    const auth = requireAnyPermission(request, ['admin:settings', 'admin:company']);
    const parsed = systemSettingsSchema.parse(request.body);

    const before = await prisma.setting.findUnique({ where: { key: 'auth.recovery' } });
    const updated = await prisma.setting.upsert({
      where: { key: 'auth.recovery' },
      create: {
        key: 'auth.recovery',
        companyId: 'singleton',
        valueJson: JSON.stringify(parsed),
        updatedByUserId: auth.userId,
      },
      update: {
        valueJson: JSON.stringify(parsed),
        updatedByUserId: auth.userId,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'SETTINGS_UPDATED',
      entityType: 'Setting',
      entityId: updated.key,
      summary: `Parâmetros de recuperação por e-mail atualizados por ${auth.name}.`,
      before: before ? JSON.parse(before.valueJson) : null,
      after: parsed,
      ipAddress: request.ip,
    });

    return { recovery: parsed };
  });
}

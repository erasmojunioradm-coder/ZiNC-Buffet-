import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  ALL_PERMISSION_CODES,
  AppError,
  ErrorCode,
  changePasswordSchema,
  forgotPasswordSchema,
  initialSetupSchema,
  loginSchema,
  resetPasswordWithTokenSchema,
} from '@zinc/shared';
import {
  generateOneTimeResetCode,
  generateSessionToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../auth/crypto.js';
import {
  LOCKOUT_DURATION_MS,
  MAX_FAILED_LOGIN_ATTEMPTS,
  SESSION_DURATION_MS,
  clearSessionCookie,
  requireAuth,
  resolveUserPermissions,
  setSessionCookie,
} from '../auth/session.js';
import { recordAudit } from '../services/audit.js';
import { seedRolesPermissionsAndDefaults } from '../services/bootstrap.js';

export function registerSetupAndAuthRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  // Status público de implantação inicial (sem expor dados sensíveis)
  app.get('/api/v1/setup/status', async () => {
    const [company, ownerCount] = await Promise.all([
      prisma.company.findUnique({
        where: { id: 'singleton' },
        select: { id: true, tradeName: true },
      }),
      prisma.user.count({ where: { isOwner: true, deletedAt: null } }),
    ]);

    return {
      hasCompanyConfigured: Boolean(company),
      hasOwnerUser: ownerCount > 0,
      companyTradeName: company?.tradeName ?? 'ZiNC Buffet',
    };
  });

  // Assistente obrigatório de primeira configuração (Etapa 3 item 4)
  app.post('/api/v1/setup/initial', async (request, reply) => {
    const parsed = initialSetupSchema.parse(request.body);

    const existingCompany = await prisma.company.findUnique({ where: { id: 'singleton' } });
    const existingOwner = await prisma.user.findFirst({
      where: { isOwner: true, deletedAt: null },
    });

    if (existingCompany || existingOwner) {
      throw new AppError(
        ErrorCode.CONFLICT,
        'A configuração inicial do ZiNC Buffet já foi concluída.',
        409,
      );
    }

    await seedRolesPermissionsAndDefaults(prisma);
    const ownerRole = await prisma.role.findUnique({ where: { slug: 'dono' } });
    if (!ownerRole) {
      throw new AppError(
        ErrorCode.INTERNAL_ERROR,
        'Perfil Dono não encontrado ao preparar o sistema.',
        500,
      );
    }

    const passwordHash = await hashPassword(parsed.owner.password);
    const rawToken = generateSessionToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

    const result = await prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          id: 'singleton',
          tradeName: parsed.company.tradeName,
          legalName: parsed.company.legalName,
          cnpj: parsed.company.cnpj,
          stateRegistration: parsed.company.stateRegistration,
          municipalRegistration: parsed.company.municipalRegistration,
          taxRegime: parsed.company.taxRegime,
          cnae: parsed.company.cnae,
          zipCode: parsed.company.zipCode,
          street: parsed.company.street,
          number: parsed.company.number,
          complement: parsed.company.complement,
          neighborhood: parsed.company.neighborhood,
          city: parsed.company.city,
          state: parsed.company.state.toUpperCase(),
          phone: parsed.company.phone,
          whatsapp: parsed.company.whatsapp,
          email: parsed.company.email,
          website: parsed.company.website,
          instagram: parsed.company.instagram,
          logoDataUrl: parsed.company.logoDataUrl,
          legalResponsibleName: parsed.company.legalResponsibleName,
          legalResponsibleCpf: parsed.company.legalResponsibleCpf,
          legalResponsibleRole: parsed.company.legalResponsibleRole,
          openingHours: parsed.company.openingHours,
          pixKeyType: parsed.company.pixKeyType,
          pixKey: parsed.company.pixKey,
          pixReceiverName: parsed.company.pixReceiverName,
          pixCity: parsed.company.pixCity,
          bankName: parsed.company.bankName,
          bankBranch: parsed.company.bankBranch,
          bankAccount: parsed.company.bankAccount,
          bankAccountType: parsed.company.bankAccountType,
          defaultReceiptText: parsed.company.defaultReceiptText,
          defaultContractText: parsed.company.defaultContractText,
        },
      });

      const owner = await tx.user.create({
        data: {
          companyId: 'singleton',
          name: parsed.owner.name,
          cpf: parsed.owner.cpf,
          email: parsed.owner.email,
          phone: parsed.owner.phone,
          passwordHash,
          isOwner: true,
          active: true,
          mustChangePassword: false,
          roleId: ownerRole.id,
          lastLoginAt: new Date(),
        },
      });

      await tx.session.create({
        data: {
          tokenHash,
          userId: owner.id,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? '',
          expiresAt,
        },
      });

      return { company, owner };
    });

    await recordAudit(prisma, {
      actorUserId: result.owner.id,
      actorName: result.owner.name,
      actorEmail: result.owner.email,
      action: 'SETUP_COMPLETED',
      entityType: 'Company',
      entityId: result.company.id,
      summary: `Configuração inicial concluída para ${result.company.tradeName} pelo Dono ${result.owner.name}.`,
      after: {
        tradeName: result.company.tradeName,
        legalName: result.company.legalName,
        cnpj: result.company.cnpj,
        ownerEmail: result.owner.email,
      },
      ipAddress: request.ip,
    });

    setSessionCookie(reply, rawToken, expiresAt);

    return reply.status(201).send({
      company: result.company,
      user: {
        id: result.owner.id,
        name: result.owner.name,
        email: result.owner.email,
        cpf: result.owner.cpf,
        phone: result.owner.phone,
        photoDataUrl: result.owner.photoDataUrl,
        isOwner: true,
        mustChangePassword: false,
        role: {
          id: ownerRole.id,
          slug: ownerRole.slug,
          name: ownerRole.name,
          isAdmin: ownerRole.isAdmin,
        },
        permissions: ALL_PERMISSION_CODES,
      },
    });
  });

  // Login com Argon2 + bloqueio temporário após falhas + cookie httpOnly
  app.post('/api/v1/auth/login', async (request, reply) => {
    const parsed = loginSchema.parse(request.body);
    const user = await prisma.user.findUnique({
      where: { email: parsed.email },
      include: { role: true },
    });

    if (!user || user.deletedAt || !user.active) {
      await recordAudit(prisma, {
        actorName: 'Visitante',
        actorEmail: parsed.email,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        summary: `Tentativa de login falhou para o e-mail ${parsed.email}.`,
        ipAddress: request.ip,
      });
      throw new AppError(ErrorCode.UNAUTHORIZED, 'E-mail ou senha inválidos.', 401);
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      const remainingMinutes = Math.max(
        1,
        Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000),
      );
      await recordAudit(prisma, {
        actorUserId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        action: 'AUTH_LOGIN_BLOCKED',
        entityType: 'User',
        entityId: user.id,
        summary: `Tentativa de login durante bloqueio temporário (${remainingMinutes} min restantes).`,
        ipAddress: request.ip,
      });
      throw new AppError(
        ErrorCode.UNAUTHORIZED,
        `Conta temporariamente bloqueada após falhas seguidas. Tente novamente em ${remainingMinutes} minuto(s) ou peça a redefinição ao Dono.`,
        429,
      );
    }

    const valid = await verifyPassword(user.passwordHash, parsed.password);
    if (!valid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null;

      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: shouldLock ? 0 : nextAttempts,
          lockedUntil,
        },
      });

      await recordAudit(prisma, {
        actorUserId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        action: shouldLock ? 'AUTH_ACCOUNT_LOCKED' : 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        summary: shouldLock
          ? `Conta de ${user.email} bloqueada por 15 minutos após ${MAX_FAILED_LOGIN_ATTEMPTS} senhas incorretas.`
          : `Senha incorreta informada para ${user.email} (tentativa ${nextAttempts}/${MAX_FAILED_LOGIN_ATTEMPTS}).`,
        ipAddress: request.ip,
      });

      if (shouldLock) {
        throw new AppError(
          ErrorCode.UNAUTHORIZED,
          'Muitas tentativas incorretas. Por segurança, esta conta foi bloqueada por 15 minutos.',
          429,
        );
      }

      throw new AppError(ErrorCode.UNAUTHORIZED, 'E-mail ou senha inválidos.', 401);
    }

    const rawToken = generateSessionToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
        },
      }),
      prisma.session.create({
        data: {
          tokenHash,
          userId: user.id,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? '',
          expiresAt,
        },
      }),
    ]);

    const permissions = await resolveUserPermissions(prisma, user.id);

    await recordAudit(prisma, {
      actorUserId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'Session',
      entityId: user.id,
      summary: `Login realizado por ${user.name} (${user.role.name}).`,
      ipAddress: request.ip,
    });

    setSessionCookie(reply, rawToken, expiresAt);

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        cpf: user.cpf,
        phone: user.phone,
        photoDataUrl: user.photoDataUrl,
        isOwner: user.isOwner,
        mustChangePassword: user.mustChangePassword,
        role: {
          id: user.role.id,
          slug: user.role.slug,
          name: user.role.name,
          isAdmin: user.role.isAdmin,
        },
        permissions,
      },
    };
  });

  app.post('/api/v1/auth/logout', async (request, reply) => {
    if (request.auth) {
      await prisma.session.update({
        where: { id: request.auth.sessionId },
        data: { revokedAt: new Date() },
      });

      await recordAudit(prisma, {
        actorUserId: request.auth.userId,
        actorName: request.auth.name,
        actorEmail: request.auth.email,
        action: 'AUTH_LOGOUT',
        entityType: 'Session',
        entityId: request.auth.sessionId,
        summary: `Sessão encerrada por ${request.auth.name}.`,
        ipAddress: request.ip,
      });
    }

    clearSessionCookie(reply);
    return { ok: true };
  });

  app.get('/api/v1/auth/me', async (request) => {
    const company = await prisma.company.findUnique({
      where: { id: 'singleton' },
      select: {
        id: true,
        tradeName: true,
        legalName: true,
        cnpj: true,
        city: true,
        state: true,
        logoDataUrl: true,
      },
    });

    if (!request.auth) {
      return {
        authenticated: false,
        user: null,
        company,
      };
    }

    return {
      authenticated: true,
      user: {
        id: request.auth.userId,
        name: request.auth.name,
        email: request.auth.email,
        cpf: request.auth.cpf,
        phone: request.auth.phone,
        photoDataUrl: request.auth.photoDataUrl,
        isOwner: request.auth.isOwner,
        mustChangePassword: request.auth.mustChangePassword,
        role: {
          id: request.auth.roleId,
          slug: request.auth.roleSlug,
          name: request.auth.roleName,
          isAdmin: request.auth.roleIsAdmin,
        },
        permissions: request.auth.permissions,
      },
      company,
    };
  });

  // Troca de senha (usuário conectado)
  app.post('/api/v1/auth/change-password', async (request) => {
    const auth = requireAuth(request);
    const parsed = changePasswordSchema.parse(request.body);

    const user = await prisma.user.findUnique({ where: { id: auth.userId } });
    if (!user) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Usuário não encontrado.', 404);
    }

    if (!user.mustChangePassword) {
      if (!parsed.currentPassword) {
        throw new AppError(
          ErrorCode.VALIDATION_ERROR,
          'Informe a senha atual para confirmar a troca.',
          400,
        );
      }
      const matches = await verifyPassword(user.passwordHash, parsed.currentPassword);
      if (!matches) {
        throw new AppError(ErrorCode.UNAUTHORIZED, 'A senha atual está incorreta.', 401);
      }
    }

    const nextHash = await hashPassword(parsed.newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: nextHash,
        mustChangePassword: false,
      },
    });

    await recordAudit(prisma, {
      actorUserId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: user.id,
      summary: `Senha alterada pelo próprio usuário ${user.name}.`,
      ipAddress: request.ip,
    });

    return { ok: true, mustChangePassword: false };
  });

  // Solicitação de recuperação ("Esqueci minha senha")
  app.post('/api/v1/auth/forgot-password', async (request) => {
    const parsed = forgotPasswordSchema.parse(request.body);
    const setting = await prisma.setting.findUnique({ where: { key: 'auth.recovery' } });
    const recoveryConfig = setting
      ? (JSON.parse(setting.valueJson) as {
          emailRecoveryEnabled?: boolean;
          smtpHost?: string;
        })
      : { emailRecoveryEnabled: false };

    const user = await prisma.user.findUnique({ where: { email: parsed.email } });
    if (user && user.active && !user.deletedAt) {
      if (recoveryConfig.emailRecoveryEnabled && recoveryConfig.smtpHost) {
        const code = generateOneTimeResetCode();
        await prisma.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash: hashToken(code),
            mode: 'email_link',
            expiresAt: new Date(Date.now() + 30 * 60_000),
          },
        });
      }

      await recordAudit(prisma, {
        actorUserId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        action: 'AUTH_PASSWORD_RECOVERY_REQUESTED',
        entityType: 'User',
        entityId: user.id,
        summary: recoveryConfig.emailRecoveryEnabled
          ? `Solicitação de recuperação por e-mail registrada para ${user.email}.`
          : `Solicitação de recuperação offline registrada para ${user.email} (aguardando validação do Dono).`,
        ipAddress: request.ip,
      });
    }

    return {
      emailDeliveryConfigured: Boolean(
        recoveryConfig.emailRecoveryEnabled && recoveryConfig.smtpHost,
      ),
      message:
        recoveryConfig.emailRecoveryEnabled && recoveryConfig.smtpHost
          ? 'Se o e-mail existir no ZiNC Buffet, as instruções de redefinição com validade de 30 minutos foram processadas.'
          : 'Este sistema está operando sem envio automático de e-mail. Solicite ao Dono ou Administrador que valide sua identidade e gere um código temporário em Administração > Usuários e Perfis.',
    };
  });

  // Conclusão da recuperação usando código/token de uso único
  app.post('/api/v1/auth/reset-password', async (request) => {
    const parsed = resetPasswordWithTokenSchema.parse(request.body);
    const normalizedToken = parsed.token.trim().toUpperCase();
    const tokenHash = hashToken(normalizedToken);

    const user = await prisma.user.findUnique({ where: { email: parsed.email } });
    if (!user || !user.active || user.deletedAt) {
      throw new AppError(
        ErrorCode.UNAUTHORIZED,
        'Código de recuperação inválido ou expirado.',
        401,
      );
    }

    const resetRecord = await prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        tokenHash,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!resetRecord) {
      await recordAudit(prisma, {
        actorUserId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        action: 'AUTH_PASSWORD_RESET_FAILED',
        entityType: 'PasswordResetToken',
        summary: `Tentativa inválida ou expirada de usar código de redefinição para ${user.email}.`,
        ipAddress: request.ip,
      });
      throw new AppError(
        ErrorCode.UNAUTHORIZED,
        'Código de recuperação inválido ou expirado.',
        401,
      );
    }

    const nextHash = await hashPassword(parsed.newPassword);

    await prisma.$transaction([
      prisma.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: new Date() },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: nextHash,
          mustChangePassword: false,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      }),
      prisma.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await recordAudit(prisma, {
      actorUserId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      entityType: 'User',
      entityId: user.id,
      summary: `Senha redefinida com código de uso único para ${user.email}.`,
      ipAddress: request.ip,
    });

    return {
      ok: true,
      message: 'Senha redefinida com sucesso! Você já pode entrar com a nova senha.',
    };
  });
}

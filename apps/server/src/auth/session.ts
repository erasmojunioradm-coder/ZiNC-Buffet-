import type { PrismaClient } from '@prisma/client';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ALL_PERMISSION_CODES, AppError, ErrorCode } from '@zinc/shared';
import { hashToken } from './crypto.js';

export const SESSION_COOKIE_NAME = 'zinc_session';
export const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 7; // 7 dias
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 1000 * 60 * 15; // 15 minutos

export interface AuthenticatedContext {
  sessionId: string;
  userId: string;
  name: string;
  email: string;
  cpf: string;
  phone: string;
  photoDataUrl: string;
  isOwner: boolean;
  mustChangePassword: boolean;
  roleId: string;
  roleSlug: string;
  roleName: string;
  roleIsAdmin: boolean;
  permissions: string[];
}

declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthenticatedContext | null;
  }
}

export async function resolveUserPermissions(
  prisma: PrismaClient,
  userId: string,
): Promise<string[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      role: {
        include: {
          rolePermissions: {
            include: { permission: true },
          },
        },
      },
      userPermissions: {
        include: { permission: true },
      },
    },
  });

  if (!user || !user.active || user.deletedAt) {
    return [];
  }

  if (user.isOwner || user.role.slug === 'dono') {
    return [...ALL_PERMISSION_CODES];
  }

  const effective = new Set<string>(
    user.role.rolePermissions.map((rp) => rp.permission.code),
  );

  for (const override of user.userPermissions) {
    if (override.granted) {
      effective.add(override.permission.code);
    } else {
      effective.delete(override.permission.code);
    }
  }

  return Array.from(effective).sort();
}

export async function loadSessionContext(
  prisma: PrismaClient,
  request: FastifyRequest,
): Promise<AuthenticatedContext | null> {
  const rawToken = request.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          role: {
            include: {
              rolePermissions: { include: { permission: true } },
            },
          },
          userPermissions: {
            include: { permission: true },
          },
        },
      },
    },
  });

  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    return null;
  }

  const { user } = session;
  if (!user.active || user.deletedAt) {
    return null;
  }

  const permissions =
    user.isOwner || user.role.slug === 'dono'
      ? [...ALL_PERMISSION_CODES]
      : (() => {
          const set = new Set<string>(
            user.role.rolePermissions.map((rp) => rp.permission.code),
          );
          for (const override of user.userPermissions) {
            if (override.granted) set.add(override.permission.code);
            else set.delete(override.permission.code);
          }
          return Array.from(set).sort();
        })();

  return {
    sessionId: session.id,
    userId: user.id,
    name: user.name,
    email: user.email,
    cpf: user.cpf,
    phone: user.phone,
    photoDataUrl: user.photoDataUrl,
    isOwner: user.isOwner,
    mustChangePassword: user.mustChangePassword,
    roleId: user.roleId,
    roleSlug: user.role.slug,
    roleName: user.role.name,
    roleIsAdmin: user.role.isAdmin,
    permissions,
  };
}

export function setSessionCookie(reply: FastifyReply, rawToken: string, expiresAt: Date): void {
  reply.setCookie(SESSION_COOKIE_NAME, rawToken, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: false, // Permite uso local HTTP em LAN/desktop
    expires: expiresAt,
  });
}

export function clearSessionCookie(reply: FastifyReply): void {
  reply.clearCookie(SESSION_COOKIE_NAME, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
  });
}

export function requireAuth(request: FastifyRequest): AuthenticatedContext {
  if (!request.auth) {
    throw new AppError(
      ErrorCode.UNAUTHORIZED,
      'Você precisa estar conectado para acessar este recurso.',
      401,
    );
  }
  return request.auth;
}

export function requirePermission(
  request: FastifyRequest,
  permissionCode: string,
): AuthenticatedContext {
  const auth = requireAuth(request);
  if (auth.isOwner) {
    return auth;
  }
  if (!auth.permissions.includes(permissionCode)) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      'Seu perfil não tem permissão para executar esta ação.',
      403,
    );
  }
  return auth;
}

export function requireAnyPermission(
  request: FastifyRequest,
  permissionCodes: string[],
): AuthenticatedContext {
  const auth = requireAuth(request);
  if (auth.isOwner) {
    return auth;
  }
  if (!permissionCodes.some((code) => auth.permissions.includes(code))) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      'Seu perfil não tem permissão para acessar esta área.',
      403,
    );
  }
  return auth;
}

import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  companyPayloadSchema,
  updateMyProfileSchema,
} from '@zinc/shared';
import { requireAuth, requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';

export function registerProfileAndCompanyRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
): void {
  // Meu perfil — usuário edita apenas seus próprios dados não privilegiados
  app.get('/api/v1/profile', async (request) => {
    const auth = requireAuth(request);
    const user = await prisma.user.findUnique({
      where: { id: auth.userId },
      include: { role: true },
    });
    if (!user) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Perfil não encontrado.', 404);
    }

    return {
      id: user.id,
      name: user.name,
      cpf: user.cpf,
      email: user.email,
      phone: user.phone,
      photoDataUrl: user.photoDataUrl,
      isOwner: user.isOwner,
      roleName: user.role.name,
    };
  });

  app.patch('/api/v1/profile', async (request) => {
    const auth = requireAuth(request);
    const parsed = updateMyProfileSchema.parse(request.body);

    const current = await prisma.user.findUnique({ where: { id: auth.userId } });
    if (!current) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Usuário não encontrado.', 404);
    }

    if (parsed.email !== current.email) {
      const emailTaken = await prisma.user.findFirst({
        where: { email: parsed.email, id: { not: current.id } },
      });
      if (emailTaken) {
        throw new AppError(
          ErrorCode.CONFLICT,
          'Já existe outro usuário cadastrado com este e-mail.',
          409,
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id: current.id },
      data: {
        name: parsed.name,
        cpf: parsed.cpf,
        email: parsed.email,
        phone: parsed.phone,
        photoDataUrl: parsed.photoDataUrl,
      },
    });

    await recordAudit(prisma, {
      actorUserId: updated.id,
      actorName: updated.name,
      actorEmail: updated.email,
      action: 'USER_PROFILE_UPDATED',
      entityType: 'User',
      entityId: updated.id,
      summary: `Usuário ${updated.name} atualizou seus dados pessoais em Meu perfil.`,
      before: {
        name: current.name,
        cpf: current.cpf,
        email: current.email,
        phone: current.phone,
      },
      after: {
        name: updated.name,
        cpf: updated.cpf,
        email: updated.email,
        phone: updated.phone,
      },
      ipAddress: request.ip,
    });

    return {
      id: updated.id,
      name: updated.name,
      cpf: updated.cpf,
      email: updated.email,
      phone: updated.phone,
      photoDataUrl: updated.photoDataUrl,
    };
  });

  // Dados da empresa única (ZiNC Buffet)
  app.get('/api/v1/company', async (request) => {
    requireAuth(request);
    const company = await prisma.company.findUnique({
      where: { id: 'singleton' },
    });

    if (!company) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        'Cadastro da empresa ainda não foi configurado.',
        404,
      );
    }

    return company;
  });

  app.put('/api/v1/company', async (request) => {
    const auth = requirePermission(request, 'admin:company');
    const parsed = companyPayloadSchema.parse(request.body);

    const existing = await prisma.company.findUnique({ where: { id: 'singleton' } });
    if (!existing) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        'Execute o assistente inicial antes de editar a empresa.',
        404,
      );
    }

    const sensitiveChanged =
      parsed.cnpj !== existing.cnpj ||
      parsed.legalName !== existing.legalName ||
      parsed.taxRegime !== existing.taxRegime;

    if (sensitiveChanged) {
      if (!auth.isOwner && auth.roleSlug !== 'dono') {
        throw new AppError(
          ErrorCode.FORBIDDEN,
          'Somente o Dono pode alterar CNPJ, razão social ou regime tributário.',
          403,
        );
      }
      if (!parsed.confirmSensitiveChanges) {
        throw new AppError(
          ErrorCode.VALIDATION_ERROR,
          'Confirme explicitamente a alteração de CNPJ, razão social ou regime tributário.',
          400,
        );
      }
    }

    const updated = await prisma.company.update({
      where: { id: 'singleton' },
      data: {
        tradeName: parsed.tradeName,
        legalName: parsed.legalName,
        cnpj: parsed.cnpj,
        stateRegistration: parsed.stateRegistration,
        municipalRegistration: parsed.municipalRegistration,
        taxRegime: parsed.taxRegime,
        cnae: parsed.cnae,
        zipCode: parsed.zipCode,
        street: parsed.street,
        number: parsed.number,
        complement: parsed.complement,
        neighborhood: parsed.neighborhood,
        city: parsed.city,
        state: parsed.state.toUpperCase(),
        phone: parsed.phone,
        whatsapp: parsed.whatsapp,
        email: parsed.email,
        website: parsed.website,
        instagram: parsed.instagram,
        logoDataUrl: parsed.logoDataUrl,
        legalResponsibleName: parsed.legalResponsibleName,
        legalResponsibleCpf: parsed.legalResponsibleCpf,
        legalResponsibleRole: parsed.legalResponsibleRole,
        openingHours: parsed.openingHours,
        pixKeyType: parsed.pixKeyType,
        pixKey: parsed.pixKey,
        pixReceiverName: parsed.pixReceiverName,
        pixCity: parsed.pixCity,
        bankName: parsed.bankName,
        bankBranch: parsed.bankBranch,
        bankAccount: parsed.bankAccount,
        bankAccountType: parsed.bankAccountType,
        defaultReceiptText: parsed.defaultReceiptText,
        defaultContractText: parsed.defaultContractText,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: sensitiveChanged ? 'COMPANY_SENSITIVE_UPDATED' : 'COMPANY_UPDATED',
      entityType: 'Company',
      entityId: updated.id,
      summary: sensitiveChanged
        ? `Alteração sensível nos dados fiscais da empresa (${updated.tradeName}) confirmada por ${auth.name}.`
        : `Dados cadastrais da empresa (${updated.tradeName}) atualizados por ${auth.name}.`,
      before: {
        tradeName: existing.tradeName,
        legalName: existing.legalName,
        cnpj: existing.cnpj,
        taxRegime: existing.taxRegime,
        pixKey: existing.pixKey,
      },
      after: {
        tradeName: updated.tradeName,
        legalName: updated.legalName,
        cnpj: updated.cnpj,
        taxRegime: updated.taxRegime,
        pixKey: updated.pixKey,
      },
      ipAddress: request.ip,
    });

    return updated;
  });
}

import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  STAFF_ROLE_LABELS,
  calculateCommissionCents,
  consultantCommissionPayloadSchema,
  consultantPayloadSchema,
  onlyDigits,
  teamMemberPayloadSchema,
  type StaffAvailability,
  type StaffRole,
} from '@zinc/shared';
import { z } from 'zod';
import { requireAnyPermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';

const DEFAULT_AVAILABILITY: StaffAvailability = {
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  blockedDates: [],
  availableDates: [],
};

function parseAvailability(raw: string): StaffAvailability {
  try {
    const parsed = JSON.parse(raw) as Partial<StaffAvailability>;
    return {
      weekdays: Array.isArray(parsed.weekdays)
        ? parsed.weekdays
        : DEFAULT_AVAILABILITY.weekdays,
      blockedDates: Array.isArray(parsed.blockedDates) ? parsed.blockedDates : [],
      availableDates: Array.isArray(parsed.availableDates) ? parsed.availableDates : [],
    };
  } catch {
    return DEFAULT_AVAILABILITY;
  }
}

export function isStaffAvailableOnDate(
  availability: StaffAvailability,
  dateIso: string,
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return true;
  if (availability.blockedDates.includes(dateIso)) return false;
  if (availability.availableDates.includes(dateIso)) return true;
  const [y, m, d] = dateIso.split('-').map(Number);
  const weekday = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
  return availability.weekdays.includes(weekday);
}

function serializeTeamMember<
  T extends {
    id: string;
    companyId: string;
    fullName: string;
    cpf: string;
    email: string;
    phone: string;
    staffRole: string;
    jobTitle: string;
    employmentType: string;
    dailyRateCents: number;
    pixKey: string;
    availabilityJson: string;
    documentsNotes: string;
    notes: string;
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
    user: { id: string; name: string; email: string; active: boolean } | null;
  },
>(emp: T, attachmentsCount = 0) {
  const availability = parseAvailability(emp.availabilityJson);
  return {
    id: emp.id,
    companyId: emp.companyId,
    fullName: emp.fullName,
    cpf: emp.cpf,
    email: emp.email,
    phone: emp.phone,
    staffRole: emp.staffRole,
    jobTitle: emp.jobTitle,
    employmentType: emp.employmentType,
    dailyRateCents: emp.dailyRateCents,
    pixKey: emp.pixKey,
    availability,
    documentsNotes: emp.documentsNotes,
    notes: emp.notes,
    active: emp.active,
    user: emp.user,
    userId: emp.user?.id ?? null,
    attachmentsCount,
    createdAt: emp.createdAt.toISOString(),
    updatedAt: emp.updatedAt.toISOString(),
  };
}

const closeCommissionsBatchSchema = z.object({
  commissionIds: z.array(z.string().trim().min(1)).optional(),
  targetStatus: z.enum(['fechada', 'paga']).default('fechada'),
  paymentMethod: z.string().trim().max(60).optional().default('Pix'),
});

export function registerTeamAndConsultantRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
): void {
  // Opções de contas de usuário para vínculo opcional (sem nunca criar usuário automaticamente)
  app.get('/api/v1/team/user-options', async (request) => {
    requireAnyPermission(request, ['team:view', 'consultants:view', 'admin:users']);
    const users = await prisma.user.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        email: true,
        employeeId: true,
      },
    });
    return users;
  });

  // Lista equipe e freelancers de eventos
  app.get('/api/v1/team', async (request) => {
    requireAnyPermission(request, ['team:view', 'admin:users', 'events:view']);
    const query = request.query as {
      search?: string;
      staffRole?: string;
      employmentType?: string;
      date?: string;
      active?: string;
    };

    const search = query.search?.trim() ?? '';
    const digits = onlyDigits(search);

    const employees = await prisma.employee.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        ...(query.staffRole && query.staffRole !== 'all'
          ? { staffRole: query.staffRole }
          : {}),
        ...(query.employmentType && query.employmentType !== 'all'
          ? { employmentType: query.employmentType }
          : {}),
        ...(query.active === 'true' ? { active: true } : query.active === 'false' ? { active: false } : {}),
        ...(search
          ? {
              OR: [
                { fullName: { contains: search } },
                { jobTitle: { contains: search } },
                { email: { contains: search } },
                { phone: { contains: search } },
                ...(digits ? [{ cpf: { contains: digits } }] : []),
              ],
            }
          : {}),
      },
      orderBy: [{ fullName: 'asc' }],
      include: {
        user: {
          select: { id: true, name: true, email: true, active: true },
        },
      },
    });

    const filtered =
      query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date)
        ? employees.filter((e) =>
            isStaffAvailableOnDate(parseAvailability(e.availabilityJson), query.date!),
          )
        : employees;

    const attachmentCounts = await prisma.attachment.groupBy({
      by: ['entityId'],
      where: {
        companyId: 'singleton',
        entityType: 'Employee',
        deletedAt: null,
        entityId: { in: filtered.map((e) => e.id) },
      },
      _count: { id: true },
    });
    const countMap = new Map(attachmentCounts.map((a) => [a.entityId, a._count.id]));

    return filtered.map((e) => serializeTeamMember(e, countMap.get(e.id) ?? 0));
  });

  app.post('/api/v1/team', async (request, reply) => {
    const auth = requireAnyPermission(request, ['team:create', 'team:edit', 'admin:users']);
    const parsed = teamMemberPayloadSchema.parse(request.body);
    const derivedJobTitle =
      parsed.jobTitle.trim() || STAFF_ROLE_LABELS[parsed.staffRole as StaffRole] || 'Equipe';

    if (parsed.userId) {
      const targetUser = await prisma.user.findFirst({
        where: { id: parsed.userId, companyId: 'singleton', deletedAt: null },
      });
      if (!targetUser) {
        throw new AppError(ErrorCode.NOT_FOUND, 'Usuário selecionado não encontrado.', 404);
      }
      if (targetUser.employeeId) {
        throw new AppError(
          ErrorCode.CONFLICT,
          'Este usuário já está vinculado a outro profissional da equipe.',
          409,
        );
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const emp = await tx.employee.create({
        data: {
          companyId: 'singleton',
          fullName: parsed.fullName,
          cpf: parsed.cpf,
          email: parsed.email,
          phone: parsed.phone,
          staffRole: parsed.staffRole,
          jobTitle: derivedJobTitle,
          employmentType: parsed.employmentType,
          dailyRateCents: parsed.dailyRateCents,
          pixKey: parsed.pixKey,
          availabilityJson: JSON.stringify(parsed.availability),
          documentsNotes: parsed.documentsNotes,
          notes: parsed.notes,
          active: parsed.active,
        },
      });

      if (parsed.userId) {
        await tx.user.update({
          where: { id: parsed.userId },
          data: { employeeId: emp.id },
        });
      }

      return tx.employee.findUniqueOrThrow({
        where: { id: emp.id },
        include: { user: { select: { id: true, name: true, email: true, active: true } } },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'TEAM_MEMBER_CREATED',
      entityType: 'Employee',
      entityId: created.id,
      summary: `Profissional "${created.fullName}" (${created.jobTitle} · ${created.employmentType}) cadastrado na equipe sem criar login automático.`,
      after: {
        id: created.id,
        fullName: created.fullName,
        staffRole: created.staffRole,
        employmentType: created.employmentType,
        dailyRateCents: created.dailyRateCents,
        userId: created.user?.id ?? null,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send(serializeTeamMember(created, 0));
  });

  app.put('/api/v1/team/:id', async (request) => {
    const auth = requireAnyPermission(request, ['team:edit', 'team:create', 'admin:users']);
    const { id } = request.params as { id: string };
    const parsed = teamMemberPayloadSchema.parse(request.body);
    const derivedJobTitle =
      parsed.jobTitle.trim() || STAFF_ROLE_LABELS[parsed.staffRole as StaffRole] || 'Equipe';

    const existing = await prisma.employee.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
      include: { user: { select: { id: true, name: true, email: true, active: true } } },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Profissional não encontrado.', 404);
    }

    if (parsed.userId !== undefined && parsed.userId !== null && parsed.userId !== existing.user?.id) {
      const targetUser = await prisma.user.findFirst({
        where: { id: parsed.userId, companyId: 'singleton', deletedAt: null },
      });
      if (!targetUser) {
        throw new AppError(ErrorCode.NOT_FOUND, 'Usuário selecionado não encontrado.', 404);
      }
      if (targetUser.employeeId && targetUser.employeeId !== existing.id) {
        throw new AppError(
          ErrorCode.CONFLICT,
          'Este usuário já está vinculado a outro profissional da equipe.',
          409,
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: existing.id },
        data: {
          fullName: parsed.fullName,
          cpf: parsed.cpf,
          email: parsed.email,
          phone: parsed.phone,
          staffRole: parsed.staffRole,
          jobTitle: derivedJobTitle,
          employmentType: parsed.employmentType,
          dailyRateCents: parsed.dailyRateCents,
          pixKey: parsed.pixKey,
          availabilityJson: JSON.stringify(parsed.availability),
          documentsNotes: parsed.documentsNotes,
          notes: parsed.notes,
          active: parsed.active,
        },
      });

      if (parsed.userId !== undefined) {
        if (existing.user && existing.user.id !== parsed.userId) {
          await tx.user.update({
            where: { id: existing.user.id },
            data: { employeeId: null },
          });
        }
        if (parsed.userId) {
          await tx.user.update({
            where: { id: parsed.userId },
            data: { employeeId: existing.id },
          });
        }
      }

      return tx.employee.findUniqueOrThrow({
        where: { id: existing.id },
        include: { user: { select: { id: true, name: true, email: true, active: true } } },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'TEAM_MEMBER_UPDATED',
      entityType: 'Employee',
      entityId: updated.id,
      summary: `Cadastro de "${updated.fullName}" (${updated.jobTitle}) atualizado.`,
      before: {
        fullName: existing.fullName,
        dailyRateCents: existing.dailyRateCents,
        employmentType: existing.employmentType,
      },
      after: {
        fullName: updated.fullName,
        dailyRateCents: updated.dailyRateCents,
        employmentType: updated.employmentType,
      },
      ipAddress: request.ip,
    });

    return serializeTeamMember(updated);
  });

  app.delete('/api/v1/team/:id', async (request) => {
    const auth = requireAnyPermission(request, ['team:delete', 'admin:users']);
    const { id } = request.params as { id: string };

    const existing = await prisma.employee.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Profissional não encontrado.', 404);
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.updateMany({
        where: { employeeId: existing.id },
        data: { employeeId: null },
      });
      await tx.employee.update({
        where: { id: existing.id },
        data: { active: false, deletedAt: new Date() },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'TEAM_MEMBER_DELETED',
      entityType: 'Employee',
      entityId: existing.id,
      summary: `Profissional "${existing.fullName}" inativado da equipe.`,
      before: { fullName: existing.fullName },
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // Consultores comerciais e comissões
  app.get('/api/v1/consultants', async (request) => {
    requireAnyPermission(request, ['consultants:view', 'team:view', 'proposals:view']);
    const consultants = await prisma.commercialConsultant.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ name: 'asc' }],
      include: {
        employee: { select: { id: true, fullName: true, jobTitle: true } },
        user: { select: { id: true, name: true, email: true } },
        commissions: {
          where: { deletedAt: null },
          orderBy: [{ createdAt: 'desc' }],
        },
      },
    });

    return consultants.map((c) => {
      let totalPredictedCents = 0;
      let totalClosedCents = 0;
      let totalPaidCents = 0;

      for (const com of c.commissions) {
        if (com.status === 'prevista') totalPredictedCents += com.commissionAmountCents;
        else if (com.status === 'fechada') totalClosedCents += com.commissionAmountCents;
        else if (com.status === 'paga') totalPaidCents += com.commissionAmountCents;
      }

      return {
        id: c.id,
        name: c.name,
        cpf: c.cpf,
        email: c.email,
        phone: c.phone,
        commissionPercentBps: c.commissionPercentBps,
        employeeId: c.employeeId,
        employee: c.employee,
        userId: c.userId,
        user: c.user,
        notes: c.notes,
        active: c.active,
        commissionsCount: c.commissions.length,
        totalPredictedCents,
        totalClosedCents,
        totalPaidCents,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      };
    });
  });

  app.post('/api/v1/consultants', async (request, reply) => {
    const auth = requireAnyPermission(request, ['consultants:create', 'team:create']);
    const parsed = consultantPayloadSchema.parse(request.body);

    const created = await prisma.commercialConsultant.create({
      data: {
        companyId: 'singleton',
        name: parsed.name,
        cpf: parsed.cpf,
        email: parsed.email,
        phone: parsed.phone,
        commissionPercentBps: parsed.commissionPercentBps,
        employeeId: parsed.employeeId || null,
        userId: parsed.userId || null,
        notes: parsed.notes,
        active: parsed.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONSULTANT_CREATED',
      entityType: 'CommercialConsultant',
      entityId: created.id,
      summary: `Consultor comercial "${created.name}" cadastrado com comissão padrão de ${(created.commissionPercentBps / 100).toFixed(2)}%.`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send(created);
  });

  app.put('/api/v1/consultants/:id', async (request) => {
    const auth = requireAnyPermission(request, ['consultants:edit', 'team:edit']);
    const { id } = request.params as { id: string };
    const parsed = consultantPayloadSchema.parse(request.body);

    const existing = await prisma.commercialConsultant.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Consultor comercial não encontrado.', 404);
    }

    const updated = await prisma.commercialConsultant.update({
      where: { id: existing.id },
      data: {
        name: parsed.name,
        cpf: parsed.cpf,
        email: parsed.email,
        phone: parsed.phone,
        commissionPercentBps: parsed.commissionPercentBps,
        employeeId: parsed.employeeId || null,
        userId: parsed.userId || null,
        notes: parsed.notes,
        active: parsed.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONSULTANT_UPDATED',
      entityType: 'CommercialConsultant',
      entityId: updated.id,
      summary: `Consultor "${updated.name}" atualizado.`,
      before: existing,
      after: updated,
      ipAddress: request.ip,
    });

    return updated;
  });

  app.delete('/api/v1/consultants/:id', async (request) => {
    const auth = requireAnyPermission(request, ['consultants:delete', 'team:delete']);
    const { id } = request.params as { id: string };

    const existing = await prisma.commercialConsultant.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Consultor comercial não encontrado.', 404);
    }

    await prisma.commercialConsultant.update({
      where: { id: existing.id },
      data: { active: false, deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONSULTANT_DELETED',
      entityType: 'CommercialConsultant',
      entityId: existing.id,
      summary: `Consultor "${existing.name}" inativado.`,
      before: existing,
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // Lançamentos e fechamento de comissões
  app.get('/api/v1/commissions', async (request) => {
    requireAnyPermission(request, ['consultants:view', 'team:view', 'finance:view']);
    const query = request.query as { consultantId?: string; status?: string };

    const rows = await prisma.consultantCommission.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        ...(query.consultantId && query.consultantId !== 'all'
          ? { consultantId: query.consultantId }
          : {}),
        ...(query.status && query.status !== 'all' ? { status: query.status } : {}),
      },
      orderBy: [{ createdAt: 'desc' }],
      include: {
        consultant: { select: { id: true, name: true } },
        client: { select: { id: true, fullName: true } },
      },
    });

    return rows.map((r) => ({
      ...r,
      closedAt: r.closedAt ? r.closedAt.toISOString() : null,
      paidAt: r.paidAt ? r.paidAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  });

  app.post('/api/v1/commissions', async (request, reply) => {
    const auth = requireAnyPermission(request, ['consultants:create', 'team:create', 'proposals:edit']);
    const parsed = consultantCommissionPayloadSchema.parse(request.body);

    const consultant = await prisma.commercialConsultant.findFirst({
      where: { id: parsed.consultantId, companyId: 'singleton', deletedAt: null },
    });
    if (!consultant) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Consultor comercial não encontrado.', 404);
    }

    const percentBps = parsed.commissionPercentBps ?? consultant.commissionPercentBps;
    const commissionAmountCents = calculateCommissionCents(parsed.baseAmountCents, percentBps);
    const now = new Date();

    const created = await prisma.consultantCommission.create({
      data: {
        companyId: 'singleton',
        consultantId: consultant.id,
        clientId: parsed.clientId || null,
        eventTitle: parsed.eventTitle,
        eventDate: parsed.eventDate,
        proposalCode: parsed.proposalCode,
        contractCode: parsed.contractCode,
        baseAmountCents: parsed.baseAmountCents,
        commissionPercentBps: percentBps,
        commissionAmountCents,
        status: parsed.status,
        closedAt: parsed.status === 'fechada' || parsed.status === 'paga' ? now : null,
        paidAt: parsed.status === 'paga' ? now : null,
        paymentMethod: parsed.paymentMethod,
        notes: parsed.notes,
      },
      include: {
        consultant: { select: { id: true, name: true } },
        client: { select: { id: true, fullName: true } },
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'COMMISSION_CREATED',
      entityType: 'ConsultantCommission',
      entityId: created.id,
      summary: `Comissão de "${consultant.name}" para "${created.eventTitle}" registrada (${created.status}).`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send(created);
  });

  app.put('/api/v1/commissions/:id', async (request) => {
    const auth = requireAnyPermission(request, ['consultants:edit', 'consultants:approve', 'team:approve']);
    const { id } = request.params as { id: string };
    const parsed = consultantCommissionPayloadSchema.parse(request.body);

    const existing = await prisma.consultantCommission.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Comissão não encontrada.', 404);
    }

    const percentBps = parsed.commissionPercentBps ?? existing.commissionPercentBps;
    const commissionAmountCents = calculateCommissionCents(parsed.baseAmountCents, percentBps);
    const now = new Date();

    const updated = await prisma.consultantCommission.update({
      where: { id: existing.id },
      data: {
        consultantId: parsed.consultantId,
        clientId: parsed.clientId || null,
        eventTitle: parsed.eventTitle,
        eventDate: parsed.eventDate,
        proposalCode: parsed.proposalCode,
        contractCode: parsed.contractCode,
        baseAmountCents: parsed.baseAmountCents,
        commissionPercentBps: percentBps,
        commissionAmountCents,
        status: parsed.status,
        closedAt:
          parsed.status === 'fechada' || parsed.status === 'paga'
            ? existing.closedAt ?? now
            : null,
        paidAt: parsed.status === 'paga' ? existing.paidAt ?? now : null,
        paymentMethod: parsed.paymentMethod,
        notes: parsed.notes,
      },
      include: {
        consultant: { select: { id: true, name: true } },
        client: { select: { id: true, fullName: true } },
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'COMMISSION_UPDATED',
      entityType: 'ConsultantCommission',
      entityId: updated.id,
      summary: `Comissão "${updated.eventTitle}" atualizada para status ${updated.status}.`,
      before: existing,
      after: updated,
      ipAddress: request.ip,
    });

    return updated;
  });

  app.post('/api/v1/consultants/:id/close-commissions', async (request) => {
    const auth = requireAnyPermission(request, ['consultants:approve', 'team:approve', 'finance:approve']);
    const { id } = request.params as { id: string };
    const body = closeCommissionsBatchSchema.parse(request.body ?? {});

    const consultant = await prisma.commercialConsultant.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!consultant) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Consultor comercial não encontrado.', 404);
    }

    const fromStatuses = body.targetStatus === 'fechada' ? ['prevista'] : ['prevista', 'fechada'];
    const targets = await prisma.consultantCommission.findMany({
      where: {
        consultantId: consultant.id,
        companyId: 'singleton',
        deletedAt: null,
        status: { in: fromStatuses },
        ...(body.commissionIds && body.commissionIds.length > 0
          ? { id: { in: body.commissionIds } }
          : {}),
      },
    });

    if (targets.length === 0) {
      return { updatedCount: 0, totalAmountCents: 0 };
    }

    const now = new Date();
    const totalAmountCents = targets.reduce((sum, item) => sum + item.commissionAmountCents, 0);

    await prisma.consultantCommission.updateMany({
      where: { id: { in: targets.map((t) => t.id) } },
      data: {
        status: body.targetStatus,
        closedAt: now,
        ...(body.targetStatus === 'paga'
          ? { paidAt: now, paymentMethod: body.paymentMethod || 'Pix' }
          : {}),
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action:
        body.targetStatus === 'paga'
          ? 'CONSULTANT_COMMISSIONS_PAID'
          : 'CONSULTANT_COMMISSIONS_CLOSED',
      entityType: 'CommercialConsultant',
      entityId: consultant.id,
      summary: `${targets.length} comissão(ões) de "${consultant.name}" marcada(s) como ${body.targetStatus} (total R$ ${(totalAmountCents / 100).toFixed(2)}).`,
      after: {
        targetStatus: body.targetStatus,
        updatedCount: targets.length,
        totalAmountCents,
      },
      ipAddress: request.ip,
    });

    return {
      updatedCount: targets.length,
      totalAmountCents,
    };
  });
}

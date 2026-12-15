import crypto from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import {
  AppError,
  ErrorCode,
  calculateContractFinancialSummary,
  getSaoPauloDateKey,
  type ContractAddendumPayload,
  type ContractCancelPayload,
  type ContractPayload,
  type ContractSignPayload,
  type ContractStatus,
  type ContractTemplatePayload,
} from '@zinc/shared';
import type { DataPaths } from '../paths.js';
import { createAttachmentRecord } from './attachments.js';
import { nextDocumentCode } from './culinary-recalc.js';
import type { FinanceActor } from './finance.js';
import { buildContractPdfBuffer } from './pdf-contract.js';

type PrismaDbClient = PrismaClient | Prisma.TransactionClient;

export function computeContractSignatureHash(input: {
  code: string;
  clientId: string;
  eventDate: string;
  finalAmountCents: number;
  bodyText: string;
  signedByName: string;
  signedByDocument: string;
  signedAtIso: string;
}): string {
  const canonical = [
    input.code,
    input.clientId,
    input.eventDate,
    String(input.finalAmountCents),
    input.bodyText,
    input.signedByName,
    input.signedByDocument,
    input.signedAtIso,
  ].join('|');

  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

async function syncEventAndClientRecordFromContractTx(
  db: PrismaDbClient,
  contract: {
    code: string;
    buffetEventId: string | null;
    finalAmountCents: number;
    guestCount: number;
    adultsCount: number;
    childrenCount: number;
  },
) {
  if (!contract.buffetEventId) return;
  const buffetEvent = await db.buffetEvent.findFirst({
    where: { id: contract.buffetEventId, companyId: 'singleton', deletedAt: null },
  });
  if (!buffetEvent) return;

  await db.buffetEvent.update({
    where: { id: buffetEvent.id },
    data: {
      contractedAmountCents: contract.finalAmountCents,
      guestCount: contract.guestCount,
      adultsCount: contract.adultsCount,
      childrenCount: contract.childrenCount,
    },
  });

  if (buffetEvent.clientEventRecordId) {
    await db.clientEventRecord
      .update({
        where: { id: buffetEvent.clientEventRecordId },
        data: {
          contractCode: contract.code,
          contractedAmountCents: contract.finalAmountCents,
          guestCount: contract.guestCount,
        },
      })
      .catch(() => null);
  }
}

export async function buildContractsOverview(
  prisma: PrismaClient,
  filters?: { status?: string; search?: string },
) {
  const [contracts, templates, clients, buffetEvents, consultants, company] = await Promise.all([
    prisma.eventContract.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ createdAt: 'desc' }],
      include: {
        client: {
          select: {
            id: true,
            fullName: true,
            personType: true,
            document: true,
            email: true,
            phones: { select: { number: true, isPrimary: true } },
            addresses: {
              select: {
                street: true,
                number: true,
                neighborhood: true,
                city: true,
                state: true,
                isPrimary: true,
              },
            },
          },
        },
        buffetEvent: {
          select: {
            id: true,
            code: true,
            title: true,
            eventType: true,
            eventDate: true,
            startTime: true,
            endTime: true,
            venueName: true,
            status: true,
            buffetPackage: { select: { name: true } },
          },
        },
        template: { select: { id: true, code: true, name: true } },
        consultant: { select: { id: true, name: true } },
        _count: { select: { addendums: true, versions: true } },
      },
    }),
    prisma.contractTemplate.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    }),
    prisma.client.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: { fullName: 'asc' },
      select: {
        id: true,
        fullName: true,
        personType: true,
        document: true,
        email: true,
        phones: { select: { number: true, isPrimary: true } },
        addresses: {
          select: {
            street: true,
            number: true,
            neighborhood: true,
            city: true,
            state: true,
            isPrimary: true,
          },
        },
      },
    }),
    prisma.buffetEvent.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        status: { not: 'cancelado' },
      },
      orderBy: [{ eventDate: 'asc' }],
      select: {
        id: true,
        code: true,
        title: true,
        eventType: true,
        clientId: true,
        consultantId: true,
        eventDate: true,
        startTime: true,
        endTime: true,
        venueName: true,
        adultsCount: true,
        childrenCount: true,
        guestCount: true,
        contractedAmountCents: true,
        buffetPackage: { select: { name: true } },
      },
    }),
    prisma.commercialConsultant.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
    prisma.company.findUnique({
      where: { id: 'singleton' },
      select: {
        tradeName: true,
        legalName: true,
        cnpj: true,
        street: true,
        number: true,
        neighborhood: true,
        city: true,
        state: true,
        defaultContractText: true,
      },
    }),
  ]);

  const mapped = contracts.map((c) => ({
    id: c.id,
    code: c.code,
    title: c.title,
    status: c.status as ContractStatus,
    version: c.version,
    clientId: c.clientId,
    clientName: c.client.fullName,
    clientDocument: c.client.document,
    buffetEventId: c.buffetEventId,
    buffetEventCode: c.buffetEvent?.code ?? '',
    buffetEventTitle: c.buffetEvent?.title ?? '',
    templateId: c.templateId,
    templateName: c.template?.name ?? '',
    consultantId: c.consultantId,
    consultantName: c.consultant?.name ?? '',
    contractDate: c.contractDate,
    eventDate: c.eventDate,
    startTime: c.startTime,
    endTime: c.endTime,
    venueName: c.venueName,
    adultsCount: c.adultsCount,
    childrenCount: c.childrenCount,
    guestCount: c.guestCount,
    baseAmountCents: c.baseAmountCents,
    discountCents: c.discountCents,
    addendumsTotalCents: c.addendumsTotalCents,
    finalAmountCents: c.finalAmountCents,
    paymentTerms: c.paymentTerms,
    bodyText: c.bodyText,
    notes: c.notes,
    internalNotes: c.internalNotes,
    signedAt: c.signedAt ? c.signedAt.toISOString() : null,
    signedByName: c.signedByName,
    signatureMode: c.signatureMode,
    signatureHash: c.signatureHash,
    addendumsCount: c._count.addendums,
    versionsCount: c._count.versions,
    createdAt: c.createdAt.toISOString(),
  }));

  const searchLower = filters?.search?.trim().toLowerCase() ?? '';
  const filtered = mapped.filter((c) => {
    if (filters?.status && filters.status !== 'todos' && c.status !== filters.status) {
      return false;
    }
    if (
      searchLower &&
      !`${c.code} ${c.title} ${c.clientName} ${c.buffetEventCode} ${c.venueName}`
        .toLowerCase()
        .includes(searchLower)
    ) {
      return false;
    }
    return true;
  });

  const activeContracts = mapped.filter((c) => c.status !== 'distratado');
  const kpis = {
    totalContracts: mapped.length,
    draftCount: mapped.filter((c) => c.status === 'rascunho').length,
    awaitingSignatureCount: mapped.filter((c) => c.status === 'aguardando_assinatura').length,
    signedCount: mapped.filter((c) => c.status === 'assinado').length,
    cancelledCount: mapped.filter((c) => c.status === 'distratado').length,
    totalContractedCents: activeContracts.reduce((sum, c) => sum + c.finalAmountCents, 0),
    signedAmountCents: mapped
      .filter((c) => c.status === 'assinado')
      .reduce((sum, c) => sum + c.finalAmountCents, 0),
  };

  const companyAddress = company
    ? [company.street, company.number, company.neighborhood, company.city, company.state]
        .filter(Boolean)
        .join(', ')
    : '';

  return {
    kpis,
    contracts: filtered,
    templates,
    clients,
    buffetEvents,
    consultants,
    companySummary: company
      ? {
          name: company.tradeName || company.legalName || 'ZiNC Buffet',
          cnpj: company.cnpj,
          address: companyAddress,
          defaultContractText: company.defaultContractText,
        }
      : {
          name: 'ZiNC Buffet',
          cnpj: '',
          address: '',
          defaultContractText: '',
        },
  };
}

export async function getContractDetail(prisma: PrismaClient, contractId: string) {
  const contract = await prisma.eventContract.findFirst({
    where: { id: contractId, companyId: 'singleton', deletedAt: null },
    include: {
      client: {
        select: {
          id: true,
          fullName: true,
          personType: true,
          document: true,
          email: true,
          phones: { select: { number: true, isPrimary: true } },
          addresses: {
            select: {
              street: true,
              number: true,
              neighborhood: true,
              city: true,
              state: true,
              isPrimary: true,
            },
          },
        },
      },
      buffetEvent: {
        select: {
          id: true,
          code: true,
          title: true,
          eventType: true,
          eventDate: true,
          status: true,
          buffetPackage: { select: { name: true } },
        },
      },
      template: { select: { id: true, code: true, name: true } },
      consultant: { select: { id: true, name: true } },
      versions: { orderBy: { versionNumber: 'desc' } },
      addendums: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!contract) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Contrato não encontrado.', 404);
  }

  return { item: contract };
}

export async function createOrUpdateTemplateTx(
  db: PrismaDbClient,
  payload: ContractTemplatePayload,
  templateId?: string,
) {
  if (payload.isDefault) {
    await db.contractTemplate.updateMany({
      where: { companyId: 'singleton', deletedAt: null, ...(templateId ? { id: { not: templateId } } : {}) },
      data: { isDefault: false },
    });
  }

  if (templateId) {
    const existing = await db.contractTemplate.findFirst({
      where: { id: templateId, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Modelo de contrato não encontrado.', 404);
    }
    return db.contractTemplate.update({
      where: { id: templateId },
      data: {
        code: payload.code || existing.code,
        name: payload.name,
        eventProfile: payload.eventProfile,
        description: payload.description,
        bodyText: payload.bodyText,
        isDefault: payload.isDefault,
        active: payload.active,
      },
    });
  }

  const code = payload.code.trim() || (await nextDocumentCode(db, 'CONTRACT_TEMPLATE', 'MOD-'));
  return db.contractTemplate.create({
    data: {
      companyId: 'singleton',
      code,
      name: payload.name,
      eventProfile: payload.eventProfile,
      description: payload.description,
      bodyText: payload.bodyText,
      isDefault: payload.isDefault,
      active: payload.active,
    },
  });
}

export async function createContractTx(
  db: PrismaDbClient,
  payload: ContractPayload,
  actor: FinanceActor,
) {
  const client = await db.client.findFirst({
    where: { id: payload.clientId, companyId: 'singleton', deletedAt: null },
  });
  if (!client) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Cliente selecionado não encontrado.', 404);
  }

  if (payload.buffetEventId) {
    const ev = await db.buffetEvent.findFirst({
      where: { id: payload.buffetEventId, companyId: 'singleton', deletedAt: null },
    });
    if (!ev) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Evento vinculado não encontrado.', 404);
    }
  }

  const code = await nextDocumentCode(db, 'CONTRACT', 'CONT-');
  const guestCount = Math.max(0, payload.adultsCount + payload.childrenCount);
  const financial = calculateContractFinancialSummary(
    payload.baseAmountCents,
    payload.discountCents,
    [],
  );
  const initialStatus = payload.status ?? 'rascunho';

  const created = await db.eventContract.create({
    data: {
      companyId: 'singleton',
      code,
      title: payload.title,
      status: initialStatus,
      version: 1,
      clientId: client.id,
      buffetEventId: payload.buffetEventId || null,
      templateId: payload.templateId || null,
      consultantId: payload.consultantId || null,
      contractDate: payload.contractDate,
      eventDate: payload.eventDate,
      startTime: payload.startTime || '19:00',
      endTime: payload.endTime || '23:30',
      venueName: payload.venueName || 'Salão Principal ZiNC Buffet',
      adultsCount: payload.adultsCount,
      childrenCount: payload.childrenCount,
      guestCount,
      baseAmountCents: financial.baseAmountCents,
      discountCents: financial.discountCents,
      addendumsTotalCents: 0,
      finalAmountCents: financial.finalAmountCents,
      paymentTerms: payload.paymentTerms,
      bodyText: payload.bodyText,
      notes: payload.notes,
      internalNotes: payload.internalNotes,
      sentForSignatureAt: initialStatus === 'aguardando_assinatura' ? new Date() : null,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  await db.contractVersion.create({
    data: {
      contractId: created.id,
      versionNumber: 1,
      changeSummary: payload.changeSummary || 'Versão inicial da minuta do contrato.',
      bodyText: created.bodyText,
      amountCents: created.finalAmountCents,
      guestCount: created.guestCount,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  await syncEventAndClientRecordFromContractTx(db, created);

  return created;
}

export async function updateContractTx(
  db: PrismaDbClient,
  contractId: string,
  payload: ContractPayload,
  actor: FinanceActor,
  canApprove: boolean,
) {
  const existing = await db.eventContract.findFirst({
    where: { id: contractId, companyId: 'singleton', deletedAt: null },
    include: { addendums: true },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Contrato não encontrado.', 404);
  }
  if (existing.status === 'distratado') {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Contrato distratado não pode ser editado.',
      400,
    );
  }
  if (existing.status === 'assinado' && !canApprove) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      'Contratos já assinados devem ser alterados via Aditivo Contratual ou com permissão de aprovação (contracts:approve).',
      403,
    );
  }

  const client = await db.client.findFirst({
    where: { id: payload.clientId, companyId: 'singleton', deletedAt: null },
  });
  if (!client) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Cliente selecionado não encontrado.', 404);
  }

  const financial = calculateContractFinancialSummary(
    payload.baseAmountCents,
    payload.discountCents,
    existing.addendums,
  );
  const baseGuests = Math.max(0, payload.adultsCount + payload.childrenCount);
  const finalGuests = Math.max(0, baseGuests + financial.approvedGuestDelta);

  const textOrValueChanged =
    payload.bodyText !== existing.bodyText ||
    financial.finalAmountCents !== existing.finalAmountCents ||
    finalGuests !== existing.guestCount ||
    payload.paymentTerms !== existing.paymentTerms;

  const nextVersion = textOrValueChanged ? existing.version + 1 : existing.version;
  const nextStatus =
    existing.status === 'assinado'
      ? 'assinado'
      : (payload.status ?? existing.status);

  const updated = await db.eventContract.update({
    where: { id: existing.id },
    data: {
      title: payload.title,
      status: nextStatus,
      version: nextVersion,
      clientId: client.id,
      buffetEventId: payload.buffetEventId || null,
      templateId: payload.templateId || null,
      consultantId: payload.consultantId || null,
      contractDate: payload.contractDate,
      eventDate: payload.eventDate,
      startTime: payload.startTime || '19:00',
      endTime: payload.endTime || '23:30',
      venueName: payload.venueName || 'Salão Principal ZiNC Buffet',
      adultsCount: payload.adultsCount,
      childrenCount: payload.childrenCount,
      guestCount: finalGuests,
      baseAmountCents: financial.baseAmountCents,
      discountCents: financial.discountCents,
      addendumsTotalCents: financial.addendumsTotalCents,
      finalAmountCents: financial.finalAmountCents,
      paymentTerms: payload.paymentTerms,
      bodyText: payload.bodyText,
      notes: payload.notes,
      internalNotes: payload.internalNotes,
      sentForSignatureAt:
        nextStatus === 'aguardando_assinatura' && !existing.sentForSignatureAt
          ? new Date()
          : existing.sentForSignatureAt,
    },
  });

  if (textOrValueChanged) {
    await db.contractVersion.create({
      data: {
        contractId: updated.id,
        versionNumber: nextVersion,
        changeSummary:
          payload.changeSummary || `Revisão da minuta e condições (v${nextVersion}).`,
        bodyText: updated.bodyText,
        amountCents: updated.finalAmountCents,
        guestCount: updated.guestCount,
        createdByUserId: actor.userId ?? null,
        createdByName: actor.name ?? '',
      },
    });
  }

  await syncEventAndClientRecordFromContractTx(db, updated);
  return updated;
}

export async function sendContractForSignatureTx(
  db: PrismaDbClient,
  contractId: string,
) {
  const existing = await db.eventContract.findFirst({
    where: { id: contractId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Contrato não encontrado.', 404);
  }
  if (existing.status === 'assinado' || existing.status === 'distratado') {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Somente rascunhos podem ser enviados para assinatura.',
      400,
    );
  }
  return db.eventContract.update({
    where: { id: contractId },
    data: {
      status: 'aguardando_assinatura',
      sentForSignatureAt: existing.sentForSignatureAt ?? new Date(),
    },
  });
}

export async function signContractTx(
  db: PrismaDbClient,
  contractId: string,
  payload: ContractSignPayload,
  actor: FinanceActor,
) {
  const existing = await db.eventContract.findFirst({
    where: { id: contractId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Contrato não encontrado.', 404);
  }
  if (existing.status === 'distratado') {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Contrato distratado não pode ser assinado.',
      400,
    );
  }
  if (existing.status === 'assinado') {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Este contrato já possui assinatura registrada.',
      409,
    );
  }

  const signedAt = new Date();
  const hash = computeContractSignatureHash({
    code: existing.code,
    clientId: existing.clientId,
    eventDate: existing.eventDate,
    finalAmountCents: existing.finalAmountCents,
    bodyText: existing.bodyText,
    signedByName: payload.signerName,
    signedByDocument: payload.signerDocument,
    signedAtIso: signedAt.toISOString(),
  });

  const nextVersion = existing.version + 1;
  const updated = await db.eventContract.update({
    where: { id: existing.id },
    data: {
      status: 'assinado',
      version: nextVersion,
      signedAt,
      signedByName: payload.signerName,
      signedByDocument: payload.signerDocument,
      signedByEmail: payload.signerEmail,
      signatureMode: payload.signatureMode,
      signatureHash: hash,
      signatureDataUrl: payload.signatureDataUrl,
      approvedByName: actor.name ?? '',
      notes: payload.notes
        ? `${existing.notes ? `${existing.notes}\n` : ''}[Assinatura] ${payload.notes}`
        : existing.notes,
    },
  });

  await db.contractVersion.create({
    data: {
      contractId: updated.id,
      versionNumber: nextVersion,
      changeSummary: `Assinado (${payload.signatureMode}) por ${payload.signerName} · SHA-256 ${hash.slice(0, 12)}...`,
      bodyText: updated.bodyText,
      amountCents: updated.finalAmountCents,
      guestCount: updated.guestCount,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  await syncEventAndClientRecordFromContractTx(db, updated);
  return updated;
}

export async function addContractAddendumTx(
  db: PrismaDbClient,
  contractId: string,
  payload: ContractAddendumPayload,
  actor: FinanceActor,
  canApprove: boolean,
) {
  const contract = await db.eventContract.findFirst({
    where: { id: contractId, companyId: 'singleton', deletedAt: null },
    include: { addendums: true },
  });
  if (!contract) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Contrato não encontrado.', 404);
  }
  if (contract.status === 'distratado') {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Não é possível adicionar aditivos a um contrato distratado.',
      400,
    );
  }
  if (payload.approveImmediately && !canApprove) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      'Aprovação imediata de aditivo requer permissão contracts:approve.',
      403,
    );
  }

  const nextNumber = contract.addendums.length + 1;
  const code = `ADT-${String(nextNumber).padStart(2, '0')}`;
  const status = payload.approveImmediately ? 'aprovado' : 'rascunho';

  const addendum = await db.contractAddendum.create({
    data: {
      contractId: contract.id,
      code,
      addendumType: payload.addendumType,
      title: payload.title,
      description: payload.description,
      guestDelta: payload.guestDelta,
      amountDeltaCents: payload.amountDeltaCents,
      effectiveDate: payload.effectiveDate,
      bodyText: payload.bodyText,
      status,
      approvedAt: status === 'aprovado' ? new Date() : null,
      approvedByName: status === 'aprovado' ? actor.name ?? '' : '',
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  if (status === 'aprovado') {
    const allAddendums = [...contract.addendums, addendum];
    const financial = calculateContractFinancialSummary(
      contract.baseAmountCents,
      contract.discountCents,
      allAddendums,
    );
    const nextGuestCount = Math.max(0, contract.guestCount + payload.guestDelta);
    const nextAdultsCount = Math.max(0, contract.adultsCount + payload.guestDelta);
    const nextVersion = contract.version + 1;

    const updatedContract = await db.eventContract.update({
      where: { id: contract.id },
      data: {
        version: nextVersion,
        addendumsTotalCents: financial.addendumsTotalCents,
        finalAmountCents: financial.finalAmountCents,
        guestCount: nextGuestCount,
        adultsCount: nextAdultsCount,
      },
    });

    await db.contractVersion.create({
      data: {
        contractId: contract.id,
        versionNumber: nextVersion,
        changeSummary: `Aditivo ${code} aprovado: ${payload.title}`,
        bodyText: updatedContract.bodyText,
        amountCents: updatedContract.finalAmountCents,
        guestCount: updatedContract.guestCount,
        createdByUserId: actor.userId ?? null,
        createdByName: actor.name ?? '',
      },
    });

    await syncEventAndClientRecordFromContractTx(db, updatedContract);
  }

  return addendum;
}

export async function approveContractAddendumTx(
  db: PrismaDbClient,
  contractId: string,
  addendumId: string,
  actor: FinanceActor,
) {
  const contract = await db.eventContract.findFirst({
    where: { id: contractId, companyId: 'singleton', deletedAt: null },
    include: { addendums: true },
  });
  if (!contract) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Contrato não encontrado.', 404);
  }
  const addendum = contract.addendums.find((a) => a.id === addendumId);
  if (!addendum) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Aditivo não encontrado.', 404);
  }
  if (addendum.status === 'aprovado') {
    throw new AppError(ErrorCode.CONFLICT, 'Este aditivo já está aprovado.', 409);
  }
  if (addendum.status === 'cancelado') {
    throw new AppError(ErrorCode.VALIDATION_ERROR, 'Aditivo cancelado não pode ser aprovado.', 400);
  }

  const updatedAddendum = await db.contractAddendum.update({
    where: { id: addendum.id },
    data: {
      status: 'aprovado',
      approvedAt: new Date(),
      approvedByName: actor.name ?? '',
    },
  });

  const allAddendums = contract.addendums.map((a) =>
    a.id === addendum.id ? updatedAddendum : a,
  );
  const financial = calculateContractFinancialSummary(
    contract.baseAmountCents,
    contract.discountCents,
    allAddendums,
  );
  const nextGuestCount = Math.max(0, contract.guestCount + addendum.guestDelta);
  const nextAdultsCount = Math.max(0, contract.adultsCount + addendum.guestDelta);
  const nextVersion = contract.version + 1;

  const updatedContract = await db.eventContract.update({
    where: { id: contract.id },
    data: {
      version: nextVersion,
      addendumsTotalCents: financial.addendumsTotalCents,
      finalAmountCents: financial.finalAmountCents,
      guestCount: nextGuestCount,
      adultsCount: nextAdultsCount,
    },
  });

  await db.contractVersion.create({
    data: {
      contractId: contract.id,
      versionNumber: nextVersion,
      changeSummary: `Aditivo ${addendum.code} aprovado: ${addendum.title}`,
      bodyText: updatedContract.bodyText,
      amountCents: updatedContract.finalAmountCents,
      guestCount: updatedContract.guestCount,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  await syncEventAndClientRecordFromContractTx(db, updatedContract);
  return { addendum: updatedAddendum, contract: updatedContract };
}

export async function cancelContractTx(
  db: PrismaDbClient,
  contractId: string,
  payload: ContractCancelPayload,
  actor: FinanceActor,
) {
  const existing = await db.eventContract.findFirst({
    where: { id: contractId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Contrato não encontrado.', 404);
  }
  if (existing.status === 'distratado') {
    throw new AppError(ErrorCode.CONFLICT, 'Este contrato já está distratado.', 409);
  }

  const nextVersion = existing.version + 1;
  const updated = await db.eventContract.update({
    where: { id: existing.id },
    data: {
      status: 'distratado',
      version: nextVersion,
      cancelledAt: new Date(),
      cancelReason: payload.reason,
      approvedByName: actor.name ?? existing.approvedByName,
    },
  });

  await db.contractVersion.create({
    data: {
      contractId: updated.id,
      versionNumber: nextVersion,
      changeSummary: `Distrato registrado por ${actor.name ?? 'Operador'}: ${payload.reason}`,
      bodyText: updated.bodyText,
      amountCents: updated.finalAmountCents,
      guestCount: updated.guestCount,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  return updated;
}

export async function generateContractPdfForId(prisma: PrismaClient, contractId: string) {
  const [contract, company] = await Promise.all([
    prisma.eventContract.findFirst({
      where: { id: contractId, companyId: 'singleton', deletedAt: null },
      include: {
        client: { select: { fullName: true, document: true } },
        addendums: { orderBy: { createdAt: 'asc' } },
      },
    }),
    prisma.company.findUnique({ where: { id: 'singleton' } }),
  ]);

  if (!contract) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Contrato não encontrado.', 404);
  }

  const companyAddress = company
    ? [company.street, company.number, company.neighborhood, company.city, company.state]
        .filter(Boolean)
        .join(', ')
    : '';

  const buffer = buildContractPdfBuffer({
    code: contract.code,
    title: contract.title,
    status: contract.status,
    version: contract.version,
    contractDate: contract.contractDate,
    eventDate: contract.eventDate,
    startTime: contract.startTime,
    endTime: contract.endTime,
    venueName: contract.venueName,
    guestCount: contract.guestCount,
    adultsCount: contract.adultsCount,
    childrenCount: contract.childrenCount,
    baseAmountCents: contract.baseAmountCents,
    discountCents: contract.discountCents,
    addendumsTotalCents: contract.addendumsTotalCents,
    finalAmountCents: contract.finalAmountCents,
    paymentTerms: contract.paymentTerms,
    bodyText: contract.bodyText,
    signedAt: contract.signedAt,
    signedByName: contract.signedByName,
    signedByDocument: contract.signedByDocument,
    signedByEmail: contract.signedByEmail,
    signatureMode: contract.signatureMode,
    signatureHash: contract.signatureHash,
    cancelReason: contract.cancelReason,
    companyName: company?.tradeName || company?.legalName || 'ZiNC Buffet',
    companyCnpj: company?.cnpj || '',
    companyAddress,
    clientName: contract.client.fullName,
    clientDocument: contract.client.document,
    addendums: contract.addendums,
  });

  return { contract, buffer };
}

export async function archiveContractPdfAttachment(
  prisma: PrismaClient,
  dataPaths: DataPaths,
  contractId: string,
  actor: { userId?: string; name?: string; email?: string; ipAddress?: string },
) {
  const { contract, buffer } = await generateContractPdfForId(prisma, contractId);
  const fileName = `${contract.code}-v${contract.version}-${getSaoPauloDateKey()}.pdf`;
  return createAttachmentRecord(
    prisma,
    dataPaths,
    {
      entityType: 'Contract',
      entityId: contract.id,
      category: 'documento',
      title: `PDF Oficial ${contract.code} (v${contract.version})`,
      fileName,
      mimeType: 'application/pdf',
      dataBase64: buffer.toString('base64'),
    },
    actor,
  );
}

import { describe, expect, it } from 'vitest';
import {
  AI_ERROR_REPORT_INSTRUCTION,
  ErrorCode,
  formatAiErrorReport,
  sanitizeDiagnosticText,
  sanitizeRequestBody,
} from '../index.js';

describe('Diagnóstico e Sanitização (@zinc/shared)', () => {
  it('mascara CPF, CNPJ, e-mail, telefone, senha, token, cookie, autorização e cartão', () => {
    const raw = [
      'Cliente CPF 123.456.789-00 e empresa CNPJ 11.222.333/0001-81',
      'Email: maria@zincbuffet.com.br Tel: (11) 98765-4321',
      'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.abc123def456',
      'Cookie: zinc_session=secret-session-cookie-xyz',
      'senha=MinhaSenhaSuperSecreta123 token=tok_998877',
      'Cartao 4111-2222-3333-4444',
    ].join('\n');

    const clean = sanitizeDiagnosticText(raw);

    expect(clean).not.toContain('123.456.789-00');
    expect(clean).not.toContain('11.222.333/0001-81');
    expect(clean).not.toContain('maria@zincbuffet.com.br');
    expect(clean).not.toContain('98765-4321');
    expect(clean).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(clean).not.toContain('secret-session-cookie-xyz');
    expect(clean).not.toContain('MinhaSenhaSuperSecreta123');
    expect(clean).not.toContain('tok_998877');
    expect(clean).not.toContain('4111-2222-3333-4444');

    expect(clean).toContain('***.***.***-**');
    expect(clean).toContain('**.***.***/****-**');
    expect(clean).toContain('***@***.***');
    expect(clean).toContain('(**) *****-****');
    expect(clean).toContain('****-****-****-****');
  });

  it('filtra corpo da requisição para manter somente campos permitidos e truncar texto longo', () => {
    const body = {
      action: 'update-company',
      taxRegime: 'Simples Nacional',
      password: 'segredo-nao-deve-aparecer',
      cpf: '529.982.247-25',
      customSensitiveField: 'valor-que-nao-esta-na-lista',
      category: 'A'.repeat(600),
    };

    const sanitized = sanitizeRequestBody(body, 220);

    expect(sanitized).toContain('update-company');
    expect(sanitized).toContain('Simples Nacional');
    expect(sanitized).not.toContain('segredo-nao-deve-aparecer');
    expect(sanitized).not.toContain('529.982.247-25');
    expect(sanitized).not.toContain('valor-que-nao-esta-na-lista');
    expect(sanitized).toContain('... [truncado]');
    expect(sanitized.length).toBeLessThanOrEqual(240);
  });

  it('gera relatório Markdown no formato exato, incluindo pilha apenas para diagnostics:view', () => {
    const baseInput = {
      appVersion: '0.1.0',
      schemaVersion: '3',
      timestampIso: '2026-12-10T17:50:00.000Z',
      activeCompanyName: 'ZiNC Buffet',
      screen: 'Administração',
      route: '/administracao?aba=empresa',
      userAction: 'Salvar empresa',
      method: 'PUT',
      path: '/api/v1/company',
      status: 500,
      code: ErrorCode.INTERNAL_ERROR,
      requestId: 'req-abc-123',
      technicalMessage: 'Erro ao salvar CNPJ 11.222.333/0001-81',
      serverStack: 'Error: Falha SQLite\n  at saveCompany (server.ts:42)',
      os: 'Linux 6.8',
      runtimeMode: 'servidor' as const,
      recentEvents: [
        {
          timestamp: '2026-12-10T17:49:59.000Z',
          kind: 'action' as const,
          label: 'Clicou em Salvar empresa',
        },
      ],
    };

    const withPerm = formatAiErrorReport({ ...baseInput, canViewServerStack: true });
    expect(withPerm.startsWith(AI_ERROR_REPORT_INSTRUCTION)).toBe(true);
    expect(withPerm).toContain('req-abc-123');
    expect(withPerm).toContain('ZiNC Buffet');
    expect(withPerm).toContain('Falha SQLite');
    expect(withPerm).not.toContain('11.222.333/0001-81');

    const withoutPerm = formatAiErrorReport({ ...baseInput, canViewServerStack: false });
    expect(withoutPerm.startsWith(AI_ERROR_REPORT_INSTRUCTION)).toBe(true);
    expect(withoutPerm).toContain('req-abc-123');
    expect(withoutPerm).not.toContain('Falha SQLite');
    expect(withoutPerm).toContain('diagnostics:view');
  });
});

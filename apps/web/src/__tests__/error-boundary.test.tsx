import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ErrorBoundary } from '../components/diagnostics/ErrorBoundary';
import { ErrorFallbackScreen } from '../components/diagnostics/ErrorFallbackScreen';

describe('ErrorBoundary e Tela Amigável (@zinc/web)', () => {
  it('ErrorBoundary captura erro e exibe a tela amigável com Copiar erro para a IA', () => {
    const derived = ErrorBoundary.getDerivedStateFromError(
      new Error('Falha simulada na agenda'),
    );

    expect(derived.hasError).toBe(true);
    expect(derived.issue?.message).toBe('Falha simulada na agenda');

    const boundary = new ErrorBoundary({
      children: null,
      scope: 'route',
      canViewDiagnostics: false,
    });
    boundary.state = {
      hasError: true,
      issue: derived.issue!,
      lastResetKey: undefined,
    };

    const html = renderToStaticMarkup(boundary.render() as React.ReactElement);
    expect(html).toContain('Algo deu errado');
    expect(html).toContain('Copiar erro para a IA');
    expect(html).toContain('Ver detalhes');
    expect(html).toContain('Tentar de novo');
    expect(html).toContain('Voltar ao início');
  });

  it('exibe tela própria de conexão quando servidor está inacessível', () => {
    const html = renderToStaticMarkup(
      <ErrorFallbackScreen
        issue={{
          id: 'conn-1',
          isConnectionError: true,
          title: 'Servidor inacessível',
          message: 'Não foi possível alcançar o servidor.',
          code: 'NETWORK_UNREACHABLE',
          route: '/',
          screen: 'Início',
          userAction: 'Carregar sistema',
          timestampIso: '2026-12-10T17:55:00.000Z',
        }}
        onRetry={() => {}}
      />,
    );

    expect(html).toContain('Servidor do ZiNC Buffet inacessível no momento');
    expect(html).toContain('Problema de conexão com o servidor');
    expect(html).not.toContain('Algo deu errado');
  });
});

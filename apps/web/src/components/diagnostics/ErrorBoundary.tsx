import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorCode } from '@zinc/shared';
import {
  getCurrentRoutePath,
  getLastUserAction,
  recordDiagnosticEvent,
  reportClientErrorToServer,
  type CapturedDiagnosticIssue,
} from '../../lib/diagnostics';
import { ErrorFallbackScreen } from './ErrorFallbackScreen';

export interface ErrorBoundaryProps {
  children: ReactNode;
  scope?: 'app' | 'route';
  resetKey?: string;
  canViewDiagnostics?: boolean;
  activeCompanyName?: string;
  onGoHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  issue: CapturedDiagnosticIssue | null;
  lastResetKey?: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      issue: null,
      lastResetKey: props.resetKey,
    };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (props.resetKey !== state.lastResetKey) {
      return {
        hasError: false,
        issue: null,
        lastResetKey: props.resetKey,
      };
    }
    return null;
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    const issue: CapturedDiagnosticIssue = {
      id: `eb-${Date.now()}`,
      isConnectionError: false,
      title: 'Algo deu errado',
      message: error.message || 'Erro de renderização na interface.',
      code: ErrorCode.INTERNAL_ERROR,
      clientStack: error.stack ?? '',
      route: getCurrentRoutePath(),
      screen: typeof document !== 'undefined' ? document.title : 'ZiNC Buffet',
      userAction: getLastUserAction(),
      timestampIso: new Date().toISOString(),
    };
    return {
      hasError: true,
      issue,
    };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    const fullStack = [error.stack ?? '', errorInfo.componentStack ?? '']
      .filter(Boolean)
      .join('\n');

    const issue: CapturedDiagnosticIssue = {
      id: this.state.issue?.id || `eb-${Date.now()}`,
      isConnectionError: false,
      title: 'Algo deu errado',
      message: error.message || 'Erro de renderização na interface.',
      code: ErrorCode.INTERNAL_ERROR,
      clientStack: fullStack,
      route: getCurrentRoutePath(),
      screen: typeof document !== 'undefined' ? document.title : 'ZiNC Buffet',
      userAction: getLastUserAction(),
      timestampIso: new Date().toISOString(),
    };

    recordDiagnosticEvent({
      kind: 'error',
      label: `ErrorBoundary (${this.props.scope || 'app'})`,
      detail: issue.message,
      code: ErrorCode.INTERNAL_ERROR,
    });

    void reportClientErrorToServer(issue).then((serverReqId) => {
      if (serverReqId) {
        this.setState((prev) =>
          prev.issue
            ? {
                hasError: prev.hasError,
                issue: { ...prev.issue, requestId: serverReqId },
                lastResetKey: prev.lastResetKey,
              }
            : null,
        );
      }
    });
  }

  private handleReset = () => {
    this.setState({
      hasError: false,
      issue: null,
    });
  };

  private handleGoHome = () => {
    this.handleReset();
    if (this.props.onGoHome) {
      this.props.onGoHome();
    } else if (typeof window !== 'undefined') {
      window.location.hash = '#/';
    }
  };

  override render() {
    if (this.state.hasError && this.state.issue) {
      return (
        <ErrorFallbackScreen
          issue={this.state.issue}
          compact={this.props.scope === 'route'}
          canViewDiagnostics={this.props.canViewDiagnostics ?? false}
          activeCompanyName={this.props.activeCompanyName}
          onRetry={this.handleReset}
          onGoHome={this.handleGoHome}
        />
      );
    }
    return this.props.children;
  }
}

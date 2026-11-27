import { Component, type ReactNode } from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Privacy-safe error boundary: never prints component props, stack details, or user text.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(): void {
    // Intentionally silent: no console logging of potentially sensitive render state
  }

  private handleRecover = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-[260px] flex flex-col items-center justify-center p-6 border border-[var(--nm-border)] bg-[var(--nm-bg-surface)] rounded-md text-center"
        >
          <ShieldAlert size={28} className="text-[var(--nm-danger)] mb-3" />
          <h2 className="text-sm font-semibold text-[var(--nm-fg)]">
            Workspace view encountered a rendering error
          </h2>
          <p className="text-xs text-[var(--nm-fg-muted)] mt-1 max-w-md">
            For your privacy, diagnostic details and document contents are suppressed. Reset the
            session to return to a clean local workspace.
          </p>
          <button
            type="button"
            onClick={this.handleRecover}
            className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[var(--nm-accent)] text-[var(--nm-accent-fg)] cursor-pointer"
          >
            <RotateCcw size={13} />
            Reset &amp; Recover
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

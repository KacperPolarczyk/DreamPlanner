import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { appInsights } from './telemetry';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** Łapie nieoczekiwane błędy renderowania i pokazuje ekran błędu zamiast białej strony. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Nieoczekiwany błąd interfejsu:', error, info.componentStack);
    appInsights?.trackException({ exception: error }); // błąd trafia do Application Insights
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          data-testid="error-screen"
          style={{ maxWidth: 520, margin: '80px auto', padding: 24, textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}
        >
          <h1>Coś poszło nie tak</h1>
          <p>Wystąpił nieoczekiwany błąd aplikacji. Odśwież stronę, aby kontynuować.</p>
          <button type="button" onClick={() => window.location.reload()}>
            Odśwież stronę
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
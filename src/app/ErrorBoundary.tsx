import { Component, type ReactNode } from 'react';

/** Si una pantalla falla, muestra un mensaje en lugar de dejar la app en blanco. Los datos no se tocan. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: undefined });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="pt-chrome-4 mx-auto max-w-xl space-y-4 px-6 pb-6" role="alert">
        <h1 className="text-xl font-bold">Algo falló en esta pantalla</h1>
        <p className="text-muted">Tus datos están a salvo. Vuelve a Hoy o recarga la app.</p>
        <pre className="overflow-x-auto rounded-2xl bg-surface p-3 text-xs">{this.state.error.message}</pre>
        <a className="btn-primary w-full" href="#/">
          Volver a Hoy
        </a>
      </main>
    );
  }
}

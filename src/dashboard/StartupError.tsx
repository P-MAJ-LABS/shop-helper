/** Shown in place of the dashboard when it cannot start, e.g. a build without its App Check config. */
export function StartupError({ message }: { message: string }) {
  return (
    <div className="page">
      <main className="landing">
        <section className="card landing-card" role="alert">
          <h1 className="logo">Shop Helper can't start</h1>
          <p className="startup-error">{message}</p>
        </section>
      </main>
    </div>
  );
}

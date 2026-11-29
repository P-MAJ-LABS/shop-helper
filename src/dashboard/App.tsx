import { useState } from 'react';

interface AppProps {
  emulatorMode: boolean;
  onSignIn: () => Promise<void>;
}

/** The landing card an owner sees before signing in. */
export function App({ emulatorMode, onSignIn }: AppProps) {
  const [signInError, setSignInError] = useState<string | null>(null);

  async function signIn() {
    setSignInError(null);
    try {
      await onSignIn();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setSignInError(`Sign-in didn't work. Please try again. (${reason})`);
    }
  }

  return (
    <div className="page">
      <main className="landing">
        <section className="card landing-card">
          <h1 className="logo">Shop Helper</h1>
          <p className="lede">Free AI helper for your shop's website, running on your visitors' devices</p>
          <button type="button" className="button button-primary" onClick={signIn}>
            Sign in with Google
          </button>
          {signInError && (
            <p className="form-error" role="alert">
              {signInError}
            </p>
          )}
        </section>
      </main>
      {emulatorMode && <footer className="footer">Local emulator mode</footer>}
    </div>
  );
}

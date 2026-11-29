import { useEffect, useState } from 'react';
import { reasonOf } from './services';

interface LandingProps {
  onSignIn: () => Promise<void>;
  /** Why the last sign-in failed, e.g. a redirect that came back with an error. */
  error: string | null;
}

/** Sign-in failures in words the owner can act on. */
export function signInFailure(error: unknown): string {
  return `Sign-in didn't work. Please try again. (${reasonOf(error)})`;
}

/** The landing card an owner sees before signing in. */
export function Landing({ onSignIn, error }: LandingProps) {
  const [clickError, setClickError] = useState<string | null>(null);
  // Sign-in can take a moment before the page leaves (Auth finishes loading
  // first), so the button says so at once and ignores repeat clicks.
  const [starting, setStarting] = useState(false);

  // A redirect sign-in never settles once the page has left. If the owner comes
  // Back and the browser restores this page from its back/forward cache, the
  // button must work again rather than stay busy.
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) setStarting(false);
    };
    window.addEventListener('pageshow', restored);
    return () => window.removeEventListener('pageshow', restored);
  }, []);

  async function signIn() {
    if (starting) return;
    setStarting(true);
    setClickError(null);
    try {
      await onSignIn();
    } catch (failure) {
      setClickError(signInFailure(failure));
    } finally {
      setStarting(false);
    }
  }

  const shown = clickError ?? error;
  return (
    <main className="landing">
      <section className="card landing-card">
        <h1 className="logo">Shop Helper</h1>
        <p className="lede">Free AI helper for your shop's website, running on your visitors' devices</p>
        <button type="button" className="button button-primary" onClick={signIn} aria-busy={starting || undefined}>
          {starting ? 'Opening sign-in…' : 'Sign in with Google'}
        </button>
        {shown && (
          <p className="form-error" role="alert">
            {shown}
          </p>
        )}
      </section>
    </main>
  );
}

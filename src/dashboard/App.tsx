import { useEffect, useState } from 'react';
import { Landing, signInFailure } from './auth/Landing';
import type { DashboardServices, Owner } from './auth/services';
import { Shell } from './shell/Shell';

interface AppProps {
  services: DashboardServices;
}

/** undefined while Firebase has not said yet whether someone is signed in. */
type OwnerState = Owner | null | undefined;

/** The sign-in gate: the landing card for a visitor, the dashboard for a signed-in owner. */
export function App({ services }: AppProps) {
  const [owner, setOwner] = useState<OwnerState>(undefined);
  const [redirectError, setRedirectError] = useState<string | null>(null);

  useEffect(() => services.watchOwner(setOwner), [services]);

  useEffect(() => {
    let live = true;
    services.finishSignIn().catch((error: unknown) => {
      if (live) setRedirectError(signInFailure(error));
    });
    return () => {
      live = false;
    };
  }, [services]);

  return (
    <div className="page">
      {owner === undefined && (
        <main className="landing">
          <p className="muted" role="status">
            Loading…
          </p>
        </main>
      )}
      {owner === null && <Landing onSignIn={() => services.signIn()} error={redirectError} />}
      {owner && <Shell key={owner.uid} owner={owner} services={services} />}
      {services.emulatorMode && <footer className="footer">Local emulator mode</footer>}
    </div>
  );
}

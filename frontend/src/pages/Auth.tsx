import { useState } from "react";
import { createClient } from "../lib/client";

const supabase = createClient();
type Provider = "github" | "google";

type AuthProps = {
  initialError?: string | null;
};

export default function Auth({ initialError }: AuthProps) {
  const [pendingProvider, setPendingProvider] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(initialError ?? null);

  async function signIn(provider: Provider) {
    setPendingProvider(provider);
    setError(null);

    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    });

    if (signInError) {
      setError(signInError.message);
      setPendingProvider(null);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="brand-lockup">
          <span className="brand-mark">
            &lt;/&gt;
          </span>
          <span>Witty</span>
        </div>

        <div className="auth-copy">
          <h1 id="auth-title">Witty</h1>
          <p>Clear answers for curious minds.</p>
        </div>

        <div className="auth-actions">
          <button
            className="oauth-button oauth-button-google"
            type="button"
            onClick={() => void signIn("google")}
            disabled={pendingProvider !== null}
          >
            <GoogleMark />
            <span>
              {pendingProvider === "google"
                ? "Connecting to Google…"
                : "Continue with Google"}
            </span>
          </button>
          <button
            className="oauth-button oauth-button-github"
            type="button"
            onClick={() => void signIn("github")}
            disabled={pendingProvider !== null}
          >
            <GitHubMark />
            <span>
              {pendingProvider === "github"
                ? "Connecting to GitHub…"
                : "Continue with GitHub"}
            </span>
          </button>
        </div>

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

      </section>
    </main>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" className="provider-mark" viewBox="0 0 48 48">
      <path
        fill="#FFC107"
        d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z"
      />
      <path
        fill="#34A853"
        d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5.1c-1.8 1.2-4 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.5H5.8v5.3A20 20 0 0 0 24 44Z"
      />
      <path
        fill="#4A90E2"
        d="M12.6 27.5a12 12 0 0 1 0-7V15H5.8a20 20 0 0 0 0 18.1l6.8-5.3-.1-.3Z"
      />
      <path
        fill="#EA4335"
        d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6 29.5 4 24 4A20 20 0 0 0 5.8 15l6.8 5.3C14.2 15.5 18.7 12 24 12Z"
      />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg aria-hidden="true" className="provider-mark github-mark" viewBox="0 0 24 24">
      <path
        fill="currentColor"
        d="M12 .9a11.2 11.2 0 0 0-3.5 21.8c.6.1.8-.2.8-.6v-2.1c-3.4.7-4.1-1.4-4.1-1.4-.5-1.3-1.2-1.6-1.2-1.6-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.4-5.5-6.2 0-1.4.5-2.5 1.2-3.4-.1-.3-.5-1.6.1-3.3 0 0 1-.3 3.4 1.3a11.7 11.7 0 0 1 6.2 0c2.4-1.6 3.4-1.3 3.4-1.3.6 1.7.2 3 .1 3.3.8.9 1.2 2 1.2 3.4 0 4.8-2.8 5.9-5.5 6.2.4.4.8 1.1.8 2.2v3.2c0 .4.2.7.8.6A11.2 11.2 0 0 0 12 .9Z"
      />
    </svg>
  );
}

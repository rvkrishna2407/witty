import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import { createClient } from "./lib/client";

const supabase = createClient();

function AppRoutes() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event: AuthChangeEvent, nextSession: Session | null) => {
      setSession(nextSession);
      setAuthError(null);
      setLoading(false);
      },
    );

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      setSession(data.session);
      setAuthError(error?.message ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (loading) {
    return (
      <main className="app-loading" role="status" aria-live="polite">
        <div className="app-loading-brand">
          <span className="brand-mark" aria-hidden="true">&lt;/&gt;</span>
          <span>Witty</span>
        </div>
        <span className="app-loading-spinner" aria-hidden="true" />
        <span className="app-loading-copy">Loading your workspace</span>
      </main>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            session ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <Auth initialError={authError} />
            )
          }
        />
        <Route
          path="/auth"
          element={
            session ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <Auth initialError={authError} />
            )
          }
        />
        <Route
          path="/dashboard"
          element={
            session ? (
              <Dashboard user={session.user} accessToken={session.access_token} />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export function App() {
  return <AppRoutes />;
}

export default App;

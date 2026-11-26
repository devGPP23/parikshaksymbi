import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { KeyRound, LogIn, Sparkles } from "lucide-react";
import { useFirebase } from "../context/Firebase";
import { AuthShell, GoogleButton, PasswordField, RoleTabs } from "./auth/AuthShell";
import { Spinner } from "./ui/Primitives";

const Login = ({ setUserRole }) => {
  const { loginuser, loginWithGoogle, demoMode, backendMode, authProvider, isUserLoggedIn } =
    useFirebase();
  const navigate = useNavigate();

  const storedRole = window.localStorage.getItem("userRole");
  const [role, setRole] = useState(["student", "teacher", "admin"].includes(storedRole) ? storedRole : "student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleRoleSelection = (selectedRole) => {
    setRole(selectedRole);
    setUserRole(selectedRole);
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await loginuser(email.trim(), password, role);
      setUserRole(result?.user?.role || role);
      navigate("/");
    } catch (err) {
      setError(err?.message || "Unable to sign in. Please check your credentials.");
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await loginWithGoogle();
      setUserRole(result?.user?.role || role);
      navigate("/");
    } catch (err) {
      setError(err?.message || "Google sign-in failed.");
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = () => {
    setEmail("demo@parikshak.ai");
    setPassword("demo123");
    setError("");
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to save reviews and keep your evaluation history in one place."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link to="/signup" className="font-semibold text-teal-700 hover:underline dark:text-teal-300">
            Create one
          </Link>
        </>
      }
    >
      {isUserLoggedIn ? (
        <div className="mb-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300">
          You are already signed in. Signing in again will switch accounts.
        </div>
      ) : null}

      <div className="space-y-5">
        <div>
          <span className="label">I am signing in as</span>
          <RoleTabs role={role} onChange={handleRoleSelection} />
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="login-email" className="label">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="input"
            />
          </div>

          <PasswordField
            id="login-password"
            label="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />

          {error ? (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={busy} className="btn btn-primary w-full py-3">
            {busy ? <Spinner /> : <LogIn className="h-4 w-4" />}
            {busy ? "Signing in…" : `Sign in as ${role}`}
          </button>
        </form>

        {demoMode || backendMode ? (
          <button
            type="button"
            onClick={fillDemo}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-amber-300 bg-amber-50/60 px-4 py-3 text-xs font-semibold text-amber-800 transition hover:bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {backendMode
              ? "Use seeded demo account: demo@parikshak.ai / demo123"
              : "Demo mode: use any email and a 6+ character password"}
          </button>
        ) : null}

        {authProvider !== "backend" ? (
          <>
            <div className="relative py-1 text-center">
              <span className="absolute inset-x-0 top-1/2 h-px bg-slate-200 dark:bg-slate-800" />
              <span className="relative bg-slate-50 px-3 text-xs font-medium uppercase tracking-wider text-slate-400 dark:bg-slate-950">
                or
              </span>
            </div>
            <GoogleButton onClick={handleGoogleLogin} disabled={busy} label="Continue with Google" />
          </>
        ) : null}

        {backendMode ? (
          <p className="flex items-center justify-center gap-2 text-center text-xs text-slate-500 dark:text-slate-400">
            <KeyRound className="h-3.5 w-3.5" /> Connected to PostgreSQL auth API. Use the seeded demo,
            teacher@parikshak.ai / teacher123, or admin@parikshak.ai / admin123.
          </p>
        ) : demoMode ? (
          <p className="flex items-center justify-center gap-2 text-center text-xs text-slate-500 dark:text-slate-400">
            <KeyRound className="h-3.5 w-3.5" /> Firebase keys are not configured, so this is a local demo
            session.
          </p>
        ) : null}
      </div>
    </AuthShell>
  );
};

export default Login;

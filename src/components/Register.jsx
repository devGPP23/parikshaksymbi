import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Sparkles, UserPlus } from "lucide-react";
import { useFirebase } from "../context/Firebase";
import { AuthShell, GoogleButton, PasswordField, RoleTabs } from "./auth/AuthShell";
import { Spinner } from "./ui/Primitives";

const Register = ({ setUserRole }) => {
  const { signupuser, loginWithGoogle, demoMode, authProvider } = useFirebase();
  const navigate = useNavigate();

  const [role, setRole] = useState("teacher");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleRoleSelection = (selectedRole) => {
    setRole(selectedRole);
    setUserRole(selectedRole);
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (name.trim().length < 2) {
      setError("Enter your full name.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 6) {
      setError("Use a password with at least 6 characters.");
      return;
    }

    setBusy(true);
    try {
      const result = await signupuser(email.trim(), password, role, name.trim());
      setUserRole(result?.user?.role || role);
      navigate("/dashboard");
    } catch (err) {
      setError(err?.message || "Unable to create your account.");
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignup = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await loginWithGoogle();
      setUserRole(result?.user?.role || role);
      navigate("/dashboard");
    } catch (err) {
      setError(err?.message || "Google sign-up failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start evaluating teaching with multimodal reports, grounded coaching, and voice rehearsal."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-teal-700 hover:underline dark:text-teal-300">
            Sign in
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <span className="label">I am joining as</span>
          <RoleTabs role={role} onChange={handleRoleSelection} roles={["teacher", "student"]} />
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="register-name" className="label">
              Full name
            </label>
            <input
              id="register-name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Dr. Ananya Sharma"
              className="input"
            />
          </div>

          <div>
            <label htmlFor="register-email" className="label">
              Email address
            </label>
            <input
              id="register-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@school.edu"
              className="input"
            />
          </div>

          <PasswordField
            id="register-password"
            label="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
          />

          <PasswordField
            id="register-confirm-password"
            label="Confirm password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            autoComplete="new-password"
          />

          {error ? (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={busy} className="btn btn-primary w-full py-3">
            {busy ? <Spinner /> : <UserPlus className="h-4 w-4" />}
            {busy ? "Creating account…" : `Create ${role} account`}
          </button>
        </form>

        {demoMode ? (
          <p className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-amber-300 bg-amber-50/60 px-4 py-3 text-center text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            Demo mode: any valid email and 6+ character password works.
          </p>
        ) : null}

        {authProvider !== "backend" ? (
          <>
            <div className="relative py-1 text-center">
              <span className="absolute inset-x-0 top-1/2 h-px bg-slate-200 dark:bg-slate-800" />
              <span className="relative bg-slate-50 px-3 text-xs font-medium uppercase tracking-wider text-slate-400 dark:bg-slate-950">
                or
              </span>
            </div>
            <GoogleButton onClick={handleGoogleSignup} disabled={busy} label="Sign up with Google" />
          </>
        ) : null}
      </div>
    </AuthShell>
  );
};

export default Register;

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  BookOpenCheck,
  Check,
  KeyRound,
  LayoutDashboard,
  LogIn,
  LogOut,
  MessageSquarePlus,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  UserRound,
} from "lucide-react";
import Navbar, { AppFooter } from "./layout/Navbar";
import { useFirebase } from "../context/Firebase";
import { useTheme } from "../context/ThemeContext";
import { PageHeader, Spinner, StatusPill, cn } from "./ui/Primitives";
import { initials } from "../lib/format";
import { fetchAiStatus } from "../services/ai";
import { backendApi } from "../lib/api";
import { PasswordField } from "./auth/AuthShell";

const ROLES = [
  { id: "student", label: "Student", description: "Evaluate lectures and review instructor feedback." },
  { id: "teacher", label: "Teacher", description: "Upload your lectures and review coaching reports." },
  { id: "admin", label: "Admin", description: "Manage instructors, insights and platform reports." },
];

const QUICK_LINKS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/textanalysis", label: "Upload & Analyse", icon: BookOpenCheck },
  { to: "/insights", label: "Instructor Insights", icon: BarChart3 },
  { to: "/feedback", label: "Feedback Portal", icon: MessageSquarePlus },
  { to: "/live", label: "Live Studio", icon: Activity },
];

const Profile = ({ userRole }) => {
  const navigate = useNavigate();
  const {
    currentUser,
    isUserLoggedIn,
    demoMode,
    backendMode,
    authProvider,
    logout,
    updateDisplayName,
  } = useFirebase();
  const { theme, setTheme } = useTheme();
  const [busy, setBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState(null);

  const [displayName, setDisplayName] = useState(currentUser?.displayName || "");
  const [nameBusy, setNameBusy] = useState(false);
  const [nameMessage, setNameMessage] = useState(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState(null);

  useEffect(() => {
    setDisplayName(currentUser?.displayName || "");
  }, [currentUser?.displayName]);

  useEffect(() => {
    let active = true;
    fetchAiStatus().then((status) => {
      if (active) setAiStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeRole = ROLES.find((role) => role.id === userRole) || ROLES[0];
  const name = currentUser?.displayName || "Guest user";

  const switchRole = (role) => {
    window.dispatchEvent(new CustomEvent("parikshak:role", { detail: role }));
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await logout();
      window.dispatchEvent(new CustomEvent("parikshak:role", { detail: "student" }));
      navigate("/");
    } finally {
      setBusy(false);
    }
  };

  const handleNameSave = async (event) => {
    event.preventDefault();
    setNameMessage(null);
    if (displayName.trim().length < 2) {
      setNameMessage({ tone: "rose", text: "Name must be at least 2 characters." });
      return;
    }
    setNameBusy(true);
    try {
      await updateDisplayName(displayName.trim());
      setNameMessage({ tone: "teal", text: "Profile name updated." });
    } catch (error) {
      setNameMessage({ tone: "rose", text: error?.message || "Could not update name." });
    } finally {
      setNameBusy(false);
    }
  };

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setPasswordMessage(null);

    if (newPassword !== confirmPassword) {
      setPasswordMessage({ tone: "rose", text: "New passwords do not match." });
      return;
    }
    if (newPassword.length < 6) {
      setPasswordMessage({ tone: "rose", text: "New password must be at least 6 characters." });
      return;
    }

    setPasswordBusy(true);
    try {
      await backendApi.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage({
        tone: "teal",
        text: "Password updated. Use it the next time you sign in.",
      });
    } catch (error) {
      setPasswordMessage({ tone: "rose", text: error.message });
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="page page-glow">
      <Navbar userRole={userRole} />
      <main className="container-page pb-16">
        <PageHeader
          eyebrow="Account"
          title="Your workspace"
          description={
            demoMode
              ? "Manage your profile, role and appearance preferences. Everything is stored locally in demo mode."
              : "Manage your profile, password and appearance preferences."
          }
          actions={
            isUserLoggedIn ? (
              <button type="button" onClick={handleLogout} disabled={busy} className="btn btn-secondary">
                <LogOut className="h-4 w-4" /> {busy ? "Signing out…" : "Sign out"}
              </button>
            ) : (
              <button type="button" onClick={() => navigate("/login")} className="btn btn-primary">
                <LogIn className="h-4 w-4" /> Sign in
              </button>
            )
          }
        />

        {!isUserLoggedIn ? (
          <div className="card flex flex-col items-center gap-4 p-10 text-center">
            <div className="rounded-2xl bg-teal-50 p-4 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
              <UserRound className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              You are browsing as a guest
            </h2>
            <p className="max-w-md text-sm text-slate-600 dark:text-slate-400">
              Sign in to unlock Gemini evaluations, Sarvam voice coaching, reviews and saved history.
            </p>
            <button type="button" onClick={() => navigate("/login")} className="btn btn-primary">
              <LogIn className="h-4 w-4" /> Sign in
            </button>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="card p-6 lg:col-span-2">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                {currentUser?.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt=""
                    className="h-20 w-20 rounded-2xl object-cover ring-1 ring-slate-200 dark:ring-slate-800"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-slate-900 text-2xl font-black text-white dark:bg-white dark:text-slate-900">
                    {initials(name)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-2xl font-bold text-slate-900 dark:text-white">
                      {name}
                    </h2>
                    <StatusPill tone="teal">
                      <ShieldCheck className="h-3.5 w-3.5" /> {activeRole.label}
                    </StatusPill>
                    {demoMode ? <StatusPill tone="amber">Demo session</StatusPill> : null}
                  </div>
                  <p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-400">
                    {currentUser?.email || "No email available"}
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleNameSave}
                className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-800"
              >
                <label htmlFor="profile-name" className="label">
                  Display name
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="profile-name"
                    type="text"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    minLength={2}
                    maxLength={120}
                    className="input flex-1"
                  />
                  <button
                    type="submit"
                    disabled={nameBusy || displayName.trim() === name}
                    className="btn btn-secondary shrink-0"
                  >
                    {nameBusy ? <Spinner /> : <Check className="h-4 w-4" />} Save name
                  </button>
                </div>
                {nameMessage ? (
                  <p
                    className={cn(
                      "mt-2 text-xs font-semibold",
                      nameMessage.tone === "rose"
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-teal-700 dark:text-teal-300"
                    )}
                  >
                    {nameMessage.text}
                  </p>
                ) : null}
              </form>

              <div className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Workspace role
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {backendMode
                    ? "Your role is verified and enforced by the server."
                    : "Choose how the navigation and tools are presented in local demo mode."}
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {ROLES.map((role) => {
                    const active = role.id === userRole;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => switchRole(role.id)}
                        disabled={backendMode}
                        className={cn(
                          backendMode && "cursor-default",
                          "rounded-xl border p-4 text-left transition",
                          active
                            ? "border-teal-500 bg-teal-50 ring-2 ring-teal-500/20 dark:border-teal-400 dark:bg-teal-500/10"
                            : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700"
                        )}
                      >
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {role.label}
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                          {role.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="card p-6">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Appearance
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Light is the default. Switch to dark for low-light classrooms.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTheme("light")}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition",
                      theme === "light"
                        ? "border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                    )}
                  >
                    <Sun className="h-4 w-4" /> Light
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme("dark")}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition",
                      theme === "dark"
                        ? "border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                    )}
                  >
                    <Moon className="h-4 w-4" /> Dark
                  </button>
                </div>
              </div>

              {backendMode && isUserLoggedIn ? (
                <div className="card p-6">
                  <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <KeyRound className="h-4 w-4" /> Security
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Update your account password.
                  </p>
                  <form className="mt-4 space-y-3" onSubmit={handlePasswordChange}>
                    <PasswordField
                      id="current-password"
                      label="Current password"
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                    />
                    <PasswordField
                      id="new-password"
                      label="New password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      autoComplete="new-password"
                    />
                    <PasswordField
                      id="confirm-new-password"
                      label="Confirm new password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      autoComplete="new-password"
                    />
                    {passwordMessage ? (
                      <p
                        className={cn(
                          "rounded-xl border px-3 py-2 text-xs font-semibold",
                          passwordMessage.tone === "rose"
                            ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                            : "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300"
                        )}
                      >
                        {passwordMessage.text}
                      </p>
                    ) : null}
                    <button type="submit" disabled={passwordBusy} className="btn btn-primary w-full">
                      {passwordBusy ? <Spinner /> : <KeyRound className="h-4 w-4" />} Update password
                    </button>
                  </form>
                </div>
              ) : null}

              {demoMode ? (
                <div className="card border-amber-200 bg-amber-50/70 p-6 dark:border-amber-500/30 dark:bg-amber-500/10">
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                    <Sparkles className="h-4 w-4" />
                    <h3 className="text-sm font-bold uppercase tracking-wider">Demo mode</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-amber-900/80 dark:text-amber-200/80">
                    Running offline with local demo storage and heuristic reports.
                  </p>
                </div>
              ) : (
                <div className="card p-6">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Connected services
                  </h3>
                  <div className="mt-3 space-y-2 text-sm">
                    <p className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-400">
                        {authProvider === "backend" ? "Database & Auth" : "Firebase"}
                      </span>
                      <StatusPill tone="teal">Connected</StatusPill>
                    </p>
                    <p className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-400">Gemini AI</span>
                      <StatusPill tone={aiStatus?.llmEnabled ? "teal" : "amber"}>
                        {aiStatus?.llmEnabled ? "Active" : "Rule-based"}
                      </StatusPill>
                    </p>
                    <p className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-400">Voice Coach</span>
                      <StatusPill tone={aiStatus?.voice?.tts === "sarvam" ? "teal" : "slate"}>
                        {aiStatus?.voice?.tts === "sarvam" ? "Sarvam Voice" : "Browser Speech"}
                      </StatusPill>
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {QUICK_LINKS.map((link) => (
            <button
              key={link.to}
              type="button"
              onClick={() => navigate(link.to)}
              className="card group flex items-center gap-3 p-5 text-left transition hover:-translate-y-0.5 hover:border-teal-300 dark:hover:border-teal-500/40"
            >
              <span className="rounded-xl bg-teal-50 p-2.5 text-teal-700 transition group-hover:bg-teal-100 dark:bg-teal-500/10 dark:text-teal-300">
                <link.icon className="h-5 w-5" />
              </span>
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {link.label}
              </span>
            </button>
          ))}
        </div>
      </main>
      <AppFooter />
    </div>
  );
};

export default Profile;

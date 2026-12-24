import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, ShieldCheck, Sparkles } from "lucide-react";
import Logo from "../../pictures/Logo2.png";
import { ThemeToggle, cn } from "../ui/Primitives";
import { useState } from "react";

export const AuthShell = ({ title, subtitle, children, footer, sideTitle, sideCopy, points }) => (
  <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-slate-900 p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(40rem_28rem_at_20%_0%,rgba(45,212,191,0.25),transparent),radial-gradient(30rem_24rem_at_90%_80%,rgba(56,189,248,0.18),transparent)]" />
        <div className="relative">
          <Link to="/" className="inline-flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-black ring-1 ring-white/10">
              <img src={Logo} alt="" className="h-full w-full object-cover" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-base font-bold">Parikshak AI</span>
              <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-400">
                Teaching intelligence
              </span>
            </span>
          </Link>

          <div className="mt-20 max-w-md">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-teal-200">
              <Sparkles className="h-3.5 w-3.5" /> Pedagogical coach
            </span>
            <h2 className="mt-5 text-4xl font-black leading-tight tracking-tight">
              {sideTitle || "Feedback that helps teachers grow."}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              {sideCopy ||
                "Turn any classroom recording into a clear, multimodal evaluation with practical next steps."}
            </p>
            <ul className="mt-8 space-y-3">
              {(points || [
                "Video, audio and content analysis in one report",
                "Specific coaching tips, not just a score",
                "Instructor dashboards that update live",
              ]).map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm text-slate-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="relative mt-12 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-400 text-sm font-black text-slate-950">
              87
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-teal-200">Sample report</p>
              <p className="text-sm text-slate-300">Engagement 89 · Clarity 91 · Coverage 80%</p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-400">
            "Add a three-second pause after questions to invite more student responses."
          </p>
        </div>
      </aside>

      <main className="relative flex min-h-screen items-center justify-center px-4 py-14 sm:px-8">
        <div className="absolute right-4 top-4 flex items-center gap-2 sm:right-6 sm:top-6">
          <ThemeToggle />
          <Link to="/" className="btn btn-ghost h-10 px-3 py-0">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>

        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-slate-950">
              <img src={Logo} alt="" className="h-full w-full object-cover" />
            </span>
            <span className="text-base font-bold text-slate-900 dark:text-white">Parikshak AI</span>
          </div>

          <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {title}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>

          <div className="mt-8">{children}</div>

          {footer ? <div className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">{footer}</div> : null}

          <p className="mt-8 flex items-center justify-center gap-2 text-center text-xs text-slate-500 dark:text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5" /> Video stays private in your browser; reports sync securely.
          </p>
        </div>
      </main>
    </div>
  </div>
);

export const RoleTabs = ({ role, onChange, roles = ["student", "teacher", "admin"] }) => (
  <div
    className={cn(
      "grid gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900",
      roles.length === 2 ? "grid-cols-2" : "grid-cols-3"
    )}
  >
    {roles.map((value) => (
      <button
        key={value}
        type="button"
        onClick={() => onChange(value)}
        className={cn(
          "rounded-lg px-2 py-2 text-xs font-bold capitalize transition",
          role === value
            ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
            : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        )}
      >
        {value}
      </button>
    ))}
  </div>
);

export const PasswordField = ({ id, label, value, onChange, placeholder = "••••••••", autoComplete = "current-password" }) => {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          required
          minLength={6}
          autoComplete={autoComplete}
          placeholder={placeholder}
          className="input pr-11"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
};

export const GoogleButton = ({ onClick, label = "Continue with Google", disabled }) => (
  <button type="button" onClick={onClick} disabled={disabled} className="btn btn-secondary w-full">
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.91h5.38a4.6 4.6 0 0 1-2 3.02v2.54h3.24c1.9-1.75 2.98-4.33 2.98-7.4Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.24-2.54c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.06v2.62A9.99 9.99 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.41 13.87a6 6 0 0 1 0-3.74V7.51H3.06a10 10 0 0 0 0 8.98l3.35-2.62Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.98c1.47 0 2.79.5 3.82 1.5l2.87-2.87A9.6 9.6 0 0 0 12 2a9.99 9.99 0 0 0-8.94 5.51l3.35 2.62C7.2 7.77 9.4 5.98 12 5.98Z"
      />
    </svg>
    {label}
  </button>
);

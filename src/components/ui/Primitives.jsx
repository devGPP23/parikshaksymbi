import { Moon, Sun } from "lucide-react";
import { motion } from "motion/react";
import { useTheme } from "../../context/ThemeContext";

export const cn = (...classes) => classes.filter(Boolean).join(" ");

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const TONES = {
  teal: "bg-teal-500",
  sky: "bg-sky-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  violet: "bg-violet-500",
  emerald: "bg-emerald-500",
  slate: "bg-slate-400",
};

export const ThemeToggle = ({ className = "" }) => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Light mode" : "Dark mode"}
      className={cn(
        "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white",
        className
      )}
    >
      {isDark ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
    </button>
  );
};

export const Spinner = ({ className = "h-4 w-4" }) => (
  <span
    className={cn(
      "inline-block animate-spin rounded-full border-2 border-current border-t-transparent",
      className
    )}
    aria-hidden="true"
  />
);

export const PageHeader = ({ eyebrow, title, description, actions, children }) => (
  <motion.div
    initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
    transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
    className="flex flex-col gap-6 pb-8 pt-10 sm:pt-12 lg:flex-row lg:items-end lg:justify-between"
  >
    <div className="max-w-2xl">
      {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
      <h1 className="font-editorial mt-4 text-4xl font-normal leading-[1.08] tracking-tight text-slate-900 sm:text-5xl dark:text-white">
        {title}
      </h1>
      {description ? (
        <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-400">
          {description}
        </p>
      ) : null}
      {children}
    </div>
    {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
  </motion.div>
);

export const ScoreRing = ({
  value,
  max = 100,
  label,
  sublabel,
  size = 132,
  stroke = 10,
  tone = "stroke-teal-500 dark:stroke-teal-300",
}) => {
  const safeValue = Number.isFinite(Number(value)) ? Number(value) : 0;
  const ratio = clamp(safeValue / max, 0, 1);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * ratio;
  const numberClass = size <= 64 ? "text-sm" : size <= 96 ? "text-xl" : "text-3xl";
  const maxClass = size <= 64 ? "text-[9px]" : "text-xs";

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" role="img" aria-label={label}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={stroke}
            className="stroke-slate-200 dark:stroke-slate-800"
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            whileInView={{ strokeDashoffset: circumference - dash }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
            className={tone}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={cn("font-black tracking-tight text-slate-900 dark:text-white", numberClass)}>
            {Number.isInteger(safeValue) ? safeValue : safeValue.toFixed(1)}
          </span>
          {max !== 100 ? (
            <span className={cn("font-semibold text-slate-400 dark:text-slate-500", maxClass)}>
              / {max}
            </span>
          ) : null}
        </div>
      </div>
      {label ? (
        <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</p>
      ) : null}
      {sublabel ? <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{sublabel}</p> : null}
    </div>
  );
};

export const ProgressBar = ({ value, tone = "teal", className = "" }) => {
  const safe = clamp(Number(value) || 0, 0, 100);
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800", className)}>
      <div
        className={cn("h-full rounded-full transition-all duration-500", TONES[tone] || TONES.teal)}
        style={{ width: `${safe}%` }}
      />
    </div>
  );
};

export const MetricCard = ({ label, value, hint, tone = "teal", suffix = "" }) => (
  <div className="card-muted p-4">
    <div className="flex items-start justify-between gap-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", TONES[tone] || TONES.teal)} />
    </div>
    <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">
      {value}
      {suffix ? <span className="text-sm font-medium text-slate-400">{suffix}</span> : null}
    </p>
    {hint ? <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p> : null}
  </div>
);

export const EmptyState = ({ icon: Icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900/40">
    {Icon ? (
      <div className="mb-4 rounded-2xl bg-teal-50 p-3 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
        <Icon className="h-6 w-6" />
      </div>
    ) : null}
    <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
    {description ? (
      <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">{description}</p>
    ) : null}
    {action ? <div className="mt-5">{action}</div> : null}
  </div>
);

export const StatusPill = ({ tone = "slate", children, className = "" }) => {
  const map = {
    slate:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
    teal: "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300",
    amber:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
    rose: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300",
    sky: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300",
  };
  return <span className={cn("badge", map[tone] || map.slate, className)}>{children}</span>;
};

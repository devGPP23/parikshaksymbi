import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, LogIn, Menu, UserRound, X } from "lucide-react";
import { useFirebase } from "../../context/Firebase";
import { ThemeToggle, cn } from "../ui/Primitives";
import { AWWWARDS_EASE } from "../ui/MotionPrimitives";
import Logo from "../../pictures/Logo2.png";

const Brand = ({ demoMode, overHero }) => (
  <NavLink to="/" className="group flex items-center gap-2.5" aria-label="Parikshak AI home">
    <span
      className={cn(
        "flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-slate-950 transition duration-300 group-hover:scale-105",
        overHero
          ? "ring-1 ring-white/25 shadow-[0_4px_20px_rgba(0,0,0,0.4)]"
          : "ring-1 ring-slate-900/10 dark:ring-white/15"
      )}
    >
      <img src={Logo} alt="" className="h-full w-full object-cover" />
    </span>
    <span className="flex flex-col leading-none">
      <span
        className={cn(
          "text-sm font-bold tracking-tight transition",
          overHero ? "text-white" : "text-slate-900 dark:text-white"
        )}
      >
        Parikshak<span className="font-editorial ml-1 text-base font-normal italic opacity-90">AI</span>
      </span>
    </span>
    {demoMode ? (
      <span className="ml-1 hidden rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200 sm:inline">
        Demo
      </span>
    ) : null}
  </NavLink>
);

const Avatar = ({ user }) => {
  if (user?.photoURL) {
    return (
      <img
        src={user.photoURL}
        alt=""
        className="h-7 w-7 rounded-full object-cover ring-1 ring-white/40"
      />
    );
  }
  const name = user?.displayName || user?.email || "Guest";
  const initials = name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-teal-300 text-[11px] font-bold text-slate-950">
      {initials || <UserRound className="h-3.5 w-3.5" />}
    </span>
  );
};

const NAV_SPRING = { type: "spring", stiffness: 400, damping: 32 };

const Navbar = ({ userRole, floating = false }) => {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { isUserLoggedIn, currentUser, demoMode } = useFirebase();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const overHero = floating && pathname === "/" && !scrolled;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const links = useMemo(
    () => [
      { to: "/", label: "Home" },
      { to: "/dashboard", label: "Dashboard" },
      { to: "/insights", label: "Insights" },
      { to: "/feedback", label: userRole === "admin" ? "Instructors" : "Feedback" },
      { to: "/live", label: "Live Studio" },
    ],
    [userRole]
  );

  return (
    <motion.header
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: AWWWARDS_EASE }}
      className={cn(
        "z-50 w-full transition-colors duration-300 print:hidden",
        floating ? "fixed inset-x-0 top-0" : "sticky top-0",
        overHero ? "bg-transparent py-5" : "py-3"
      )}
    >
      <div className="container-page flex items-center justify-between gap-4">
        <div
          className={cn(
            "flex items-center rounded-full px-3 py-1.5 transition-all duration-300",
            overHero
              ? "bg-transparent"
              : "border border-slate-200/80 bg-white/80 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/75"
          )}
        >
          <Brand demoMode={demoMode} overHero={overHero} />
        </div>

        {/* Floating frosted glass pill nav with shared-layout spring glider */}
        <nav
          aria-label="Primary"
          className={cn(
            "hidden items-center gap-1 rounded-full p-1.5 transition-all duration-300 lg:flex",
            overHero
              ? "border border-white/20 bg-slate-950/40 shadow-[0_8px_32px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-2xl"
              : "border border-slate-200/85 bg-white/85 shadow-[0_8px_28px_rgba(15,23,42,0.08)] backdrop-blur-2xl dark:border-white/12 dark:bg-slate-900/80 dark:shadow-[0_10px_36px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)]"
          )}
        >
          {links.map((link) => {
            const isActive = link.to === "/" ? pathname === "/" : pathname.startsWith(link.to);
            return (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === "/"}
                onClick={() => setOpen(false)}
                className={cn(
                  "relative whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors duration-200",
                  overHero
                    ? isActive
                      ? "text-white"
                      : "text-white/75 hover:text-white"
                    : isActive
                      ? "text-white dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                )}
              >
                {isActive ? (
                  <>
                    <motion.span
                      layoutId="parikshak-nav-pill"
                      transition={NAV_SPRING}
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none absolute inset-0 rounded-full",
                        overHero
                          ? "bg-white/[0.15] shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]"
                          : "bg-slate-900 shadow-sm dark:bg-white/[0.14]"
                      )}
                    />
                    <motion.span
                      layoutId="parikshak-nav-beam"
                      transition={NAV_SPRING}
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none absolute -top-[7px] left-1/2 h-[3px] w-7 -translate-x-1/2 rounded-full",
                        overHero
                          ? "bg-white shadow-[0_0_14px_rgba(255,255,255,0.95)]"
                          : "bg-teal-500 shadow-[0_0_10px_rgba(20,184,166,0.75)] dark:bg-amber-300 dark:shadow-[0_0_14px_rgba(252,211,77,0.9)]"
                      )}
                    />
                  </>
                ) : null}
                <span className="relative z-10">{link.label}</span>
              </NavLink>
            );
          })}

          <NavLink
            to="/textanalysis"
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              cn(
                "group ml-1 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] font-semibold transition-all duration-200",
                overHero
                  ? isActive
                    ? "border border-white/40 bg-white text-slate-950"
                    : "border border-white/25 bg-white/[0.14] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] hover:bg-white/[0.24]"
                  : isActive
                    ? "bg-teal-700 text-white dark:bg-amber-300 dark:text-slate-950"
                    : "border border-slate-900/10 bg-slate-900 text-white hover:bg-slate-800 dark:border-amber-300/30 dark:bg-amber-300/15 dark:text-amber-200 dark:hover:bg-amber-300/25"
              )
            }
          >
            Analyse Lecture
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </NavLink>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle
            className={cn(
              "h-9 w-9 rounded-full",
              overHero
                ? "border-white/20 bg-slate-950/40 text-white/90 backdrop-blur-xl hover:bg-white/15 hover:text-white"
                : ""
            )}
          />
          {isUserLoggedIn ? (
            <button
              type="button"
              onClick={() => navigate("/profile")}
              className={cn(
                "hidden items-center gap-2 rounded-full py-1 pl-1.5 pr-3.5 text-xs font-semibold transition sm:flex",
                overHero
                  ? "border border-white/20 bg-slate-950/40 text-white backdrop-blur-xl hover:bg-white/15"
                  : "border border-slate-200 bg-white/90 text-slate-700 shadow-sm hover:bg-slate-50 dark:border-white/12 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800"
              )}
            >
              <Avatar user={currentUser} />
              <span className="max-w-24 truncate">{currentUser?.displayName || "Account"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate("/login")}
              className={cn(
                "hidden h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition sm:inline-flex",
                overHero
                  ? "border border-white/25 bg-white/15 text-white backdrop-blur-xl hover:bg-white hover:text-slate-950"
                  : "bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-amber-200"
              )}
            >
              <LogIn className="h-3.5 w-3.5" /> Sign in
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label="Toggle navigation"
            aria-expanded={open}
            className={cn(
              "inline-flex h-9 w-9 items-center justify-center rounded-full border transition lg:hidden",
              overHero
                ? "border-white/20 bg-slate-950/45 text-white backdrop-blur-xl"
                : "border-slate-200 bg-white/90 text-slate-700 dark:border-white/12 dark:bg-slate-900/80 dark:text-slate-200"
            )}
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.22, ease: AWWWARDS_EASE }}
            className="container-page mt-3 lg:hidden"
          >
            <div className="rounded-3xl border border-slate-200/80 bg-white/95 p-4 shadow-2xl backdrop-blur-2xl dark:border-white/12 dark:bg-slate-950/95">
              <div className="flex flex-col gap-1">
                {[...links, { to: "/textanalysis", label: "Analyse Lecture" }].map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={link.to === "/"}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "rounded-xl px-4 py-2.5 text-sm font-medium transition",
                        isActive
                          ? "bg-slate-900 text-white dark:bg-white/12 dark:text-white"
                          : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                      )
                    }
                  >
                    {link.label}
                  </NavLink>
                ))}
              </div>
              <div className="mt-3 border-t border-slate-200 pt-3 dark:border-white/10">
                {isUserLoggedIn ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate("/profile");
                    }}
                    className="btn btn-secondary w-full"
                  >
                    <Avatar user={currentUser} /> My account
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate("/login");
                    }}
                    className="btn btn-primary w-full"
                  >
                    <LogIn className="h-4 w-4" /> Sign in
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.header>
  );
};

export const AppFooter = () => (
  <footer className="mt-20 border-t border-slate-200/80 bg-white/70 backdrop-blur-md print:hidden dark:border-white/[0.08] dark:bg-slate-950/70">
    <div className="container-page flex flex-col items-center justify-between gap-4 py-8 text-sm text-slate-500 sm:flex-row dark:text-slate-400">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 overflow-hidden rounded-lg bg-slate-950 ring-1 ring-white/10">
          <img src={Logo} alt="" className="h-full w-full object-cover" />
        </span>
        <span className="font-semibold text-slate-800 dark:text-slate-200">
          Parikshak<span className="font-editorial ml-1 text-base font-normal italic">AI</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium">
        <Link to="/textanalysis" className="transition hover:text-slate-900 dark:hover:text-amber-200">
          Analyse Lecture
        </Link>
        <Link to="/dashboard" className="transition hover:text-slate-900 dark:hover:text-amber-200">
          Dashboard
        </Link>
        <Link to="/insights" className="transition hover:text-slate-900 dark:hover:text-amber-200">
          Insights
        </Link>
        <Link to="/feedback" className="transition hover:text-slate-900 dark:hover:text-amber-200">
          Feedback
        </Link>
        <Link to="/live" className="transition hover:text-slate-900 dark:hover:text-amber-200">
          Live Studio
        </Link>
      </div>
      <p className="text-xs text-slate-400 dark:text-slate-500">Evaluate. Reflect. Elevate.</p>
    </div>
  </footer>
);

export default Navbar;

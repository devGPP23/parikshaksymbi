import { useMemo, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { LogIn, Menu, UserRound, X } from "lucide-react";
import { useFirebase } from "../../context/Firebase";
import { ThemeToggle, cn } from "../ui/Primitives";
import Logo from "../../pictures/Logo2.png";

const Brand = ({ demoMode }) => (
  <NavLink to="/" className="flex items-center gap-3" aria-label="Parikshak AI home">
    <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-slate-950 ring-1 ring-slate-900/10 dark:ring-white/10">
      <img src={Logo} alt="" className="h-full w-full object-cover" />
    </span>
    <span className="flex flex-col leading-tight">
      <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
        Parikshak AI
      </span>
      <span className="hidden whitespace-nowrap text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500 xl:block dark:text-slate-400">
        Teaching intelligence
      </span>
    </span>
    {demoMode ? (
      <span className="ml-1 hidden rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700 sm:inline dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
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
        className="h-9 w-9 rounded-full object-cover ring-2 ring-white dark:ring-slate-900"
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
    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
      {initials || <UserRound className="h-4 w-4" />}
    </span>
  );
};

const Navbar = ({ userRole }) => {
  const [open, setOpen] = useState(false);
  const { isUserLoggedIn, currentUser, demoMode } = useFirebase();
  const navigate = useNavigate();

  const links = useMemo(
    () => [
      { to: "/", label: "Home" },
      { to: "/dashboard", label: "Dashboard" },
      { to: "/textanalysis", label: "Upload" },
      { to: "/insights", label: "Insights" },
      { to: "/feedback", label: userRole === "admin" ? "Instructors" : "Feedback" },
      { to: "/live", label: "Live Studio" },
      { to: "/audio", label: "Audio" },
    ],
    [userRole]
  );

  const linkClass = ({ isActive }) =>
    cn(
      "whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition",
      isActive
        ? "bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
    );

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl print:hidden dark:border-slate-800/80 dark:bg-slate-950/85">
      <div className="container-page flex h-18 items-center justify-between gap-4 py-3">
        <Brand demoMode={demoMode} />

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={linkClass}
              onClick={() => setOpen(false)}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          {isUserLoggedIn ? (
            <button
              type="button"
              onClick={() => navigate("/profile")}
              className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5 transition hover:bg-slate-50 sm:flex dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
            >
              <Avatar user={currentUser} />
              <span className="max-w-28 truncate pr-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                {currentUser?.displayName || "My account"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="btn btn-primary hidden h-10 whitespace-nowrap px-4 py-0 sm:inline-flex"
            >
              <LogIn className="h-4 w-4" /> Sign in
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label="Toggle navigation"
            aria-expanded={open}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 lg:hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open ? (
        <div className="border-t border-slate-200 bg-white lg:hidden dark:border-slate-800 dark:bg-slate-950">
          <div className="container-page flex flex-col gap-1 py-4">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === "/"}
                className={linkClass}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </NavLink>
            ))}
            <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              {isUserLoggedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate("/profile");
                  }}
                  className="btn btn-secondary flex-1"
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
                  className="btn btn-primary flex-1"
                >
                  <LogIn className="h-4 w-4" /> Sign in
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
};

export const AppFooter = () => (
  <footer className="mt-16 border-t border-slate-200 bg-white print:hidden dark:border-slate-800 dark:bg-slate-950">
    <div className="container-page flex flex-col items-center justify-between gap-4 py-8 text-sm text-slate-500 sm:flex-row dark:text-slate-400">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 overflow-hidden rounded-lg bg-slate-950">
          <img src={Logo} alt="" className="h-full w-full object-cover" />
        </span>
        <span className="font-semibold text-slate-700 dark:text-slate-200">Parikshak AI</span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium">
        <Link to="/textanalysis" className="hover:text-teal-700 dark:hover:text-teal-300">
          Upload & Analyse
        </Link>
        <Link to="/insights" className="hover:text-teal-700 dark:hover:text-teal-300">
          Insights
        </Link>
        <Link to="/feedback" className="hover:text-teal-700 dark:hover:text-teal-300">
          Feedback
        </Link>
        <Link to="/live" className="hover:text-teal-700 dark:hover:text-teal-300">
          Live Studio
        </Link>
        <Link to="/audio" className="hover:text-teal-700 dark:hover:text-teal-300">
          Audio Check
        </Link>
      </div>
      <p className="text-xs text-slate-400 dark:text-slate-500">Evaluate. Reflect. Improve.</p>
    </div>
  </footer>
);

export default Navbar;

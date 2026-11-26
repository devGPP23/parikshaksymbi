import { useNavigate } from "react-router-dom";
import { Compass, Home } from "lucide-react";
import Navbar, { AppFooter } from "./layout/Navbar";

const NotFound = () => {
  const navigate = useNavigate();

  return (
    <div className="page page-glow">
      <Navbar userRole="student" />
      <main className="container-page flex min-h-[70vh] flex-col items-center justify-center py-20 text-center">
        <div className="rounded-3xl bg-teal-50 p-5 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
          <Compass className="h-10 w-10" />
        </div>
        <p className="mt-6 text-sm font-bold uppercase tracking-[0.25em] text-teal-700 dark:text-teal-300">
          404
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          This page is not part of the lesson
        </h1>
        <p className="mt-3 max-w-md text-sm text-slate-600 dark:text-slate-400">
          The link may be outdated or the feature has moved. Head back home and continue from the
          dashboard.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={() => navigate("/")} className="btn btn-primary">
            <Home className="h-4 w-4" /> Back home
          </button>
          <button type="button" onClick={() => navigate("/insights")} className="btn btn-secondary">
            Explore insights
          </button>
        </div>
      </main>
      <AppFooter />
    </div>
  );
};

export default NotFound;

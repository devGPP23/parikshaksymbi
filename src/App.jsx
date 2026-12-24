import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useFirebase } from "./context/Firebase";
import Navbar from "./components/layout/Navbar";
import { ScrollProgressBar } from "./components/ui/MotionPrimitives";
import Home from "./components/Home";
import Login from "./components/Login";
import Register from "./components/Register";
import Upload from "./components/Upload";
import Insights from "./components/Insights";
import Feedback from "./components/Feedback";
import Live from "./components/Live";
import Profile from "./components/Profile";
import Dashboard from "./components/Dashboard";
import ReportDetail from "./components/ReportDetail";
import NotFound from "./components/NotFound";

const VALID_ROLES = ["student", "teacher", "admin"];

const readRole = () => {
  const stored = window.localStorage.getItem("userRole");
  return VALID_ROLES.includes(stored) ? stored : "student";
};

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  return null;
};

const PageFade = ({ children, padTop = true }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -4 }}
    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
    className={padTop ? "pt-14 sm:pt-16" : undefined}
  >
    {children}
  </motion.div>
);

function App() {
  const [userRole, setUserRole] = useState(readRole);
  const { currentUser, backendMode } = useFirebase();
  const location = useLocation();

  const updateRole = (newRole) => {
    const role = VALID_ROLES.includes(newRole) ? newRole : "student";
    setUserRole(role);
    window.localStorage.setItem("userRole", role);
  };

  useEffect(() => {
    const handler = (event) => {
      if (VALID_ROLES.includes(event.detail)) updateRole(event.detail);
    };
    window.addEventListener("parikshak:role", handler);
    return () => window.removeEventListener("parikshak:role", handler);
  }, []);

  const effectiveRole =
    backendMode && currentUser?.role && VALID_ROLES.includes(currentUser.role)
      ? currentUser.role
      : userRole;

  const isAuthPage = location.pathname === "/login" || location.pathname === "/signup";
  const isHomePage = location.pathname === "/";

  return (
    <MotionConfig reducedMotion="user">
      <ScrollToTop />
      {!isAuthPage ? <ScrollProgressBar /> : null}
      {!isAuthPage ? <Navbar userRole={effectiveRole} floating /> : null}
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route
            path="/"
            element={
              <PageFade padTop={false}>
                <Home userRole={effectiveRole} />
              </PageFade>
            }
          />
          <Route
            path="/login"
            element={
              <PageFade padTop={false}>
                <Login setUserRole={updateRole} />
              </PageFade>
            }
          />
          <Route
            path="/signup"
            element={
              <PageFade padTop={false}>
                <Register setUserRole={updateRole} />
              </PageFade>
            }
          />
          <Route path="/dashboard" element={<PageFade><Dashboard userRole={effectiveRole} /></PageFade>} />
          <Route
            path="/reports/:teacherId/:reportId"
            element={<PageFade><ReportDetail userRole={effectiveRole} /></PageFade>}
          />
          <Route path="/textanalysis" element={<PageFade><Upload userRole={effectiveRole} /></PageFade>} />
          <Route path="/upload" element={<PageFade><Upload userRole={effectiveRole} /></PageFade>} />
          <Route path="/insights" element={<PageFade><Insights userRole={effectiveRole} /></PageFade>} />
          <Route path="/feedback" element={<PageFade><Feedback userRole={effectiveRole} /></PageFade>} />
          <Route path="/live" element={<PageFade><Live userRole={effectiveRole} /></PageFade>} />
          <Route path="/audio" element={<Navigate to="/textanalysis" replace />} />
          <Route path="/profile" element={<PageFade><Profile userRole={effectiveRole} /></PageFade>} />
          <Route
            path="*"
            element={
              <PageFade padTop={!isHomePage}>
                <NotFound />
              </PageFade>
            }
          />
        </Routes>
      </AnimatePresence>
    </MotionConfig>
  );
}

export default App;

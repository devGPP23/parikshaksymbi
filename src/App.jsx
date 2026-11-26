import { useEffect, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { useFirebase } from "./context/Firebase";
import Home from "./components/Home";
import Login from "./components/Login";
import Register from "./components/Register";
import Upload from "./components/Upload";
import Insights from "./components/Insights";
import Feedback from "./components/Feedback";
import Live from "./components/Live";
import Audio from "./components/Audio";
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

function App() {
  const [userRole, setUserRole] = useState(readRole);
  const { currentUser, backendMode } = useFirebase();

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

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home userRole={effectiveRole} />} />
        <Route path="/login" element={<Login setUserRole={updateRole} />} />
        <Route path="/signup" element={<Register setUserRole={updateRole} />} />
        <Route path="/dashboard" element={<Dashboard userRole={effectiveRole} />} />
        <Route
          path="/reports/:teacherId/:reportId"
          element={<ReportDetail userRole={effectiveRole} />}
        />
        <Route path="/textanalysis" element={<Upload userRole={effectiveRole} />} />
        <Route path="/upload" element={<Upload userRole={effectiveRole} />} />
        <Route path="/insights" element={<Insights userRole={effectiveRole} />} />
        <Route path="/feedback" element={<Feedback userRole={effectiveRole} />} />
        <Route path="/live" element={<Live userRole={effectiveRole} />} />
        <Route path="/audio" element={<Audio userRole={effectiveRole} />} />
        <Route path="/profile" element={<Profile userRole={effectiveRole} />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}

export default App;

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { auth, isFirebaseEnabled } from "../lib/firebase";
import { backendApi, isBackendEnabled } from "../lib/api";
import { addTeacher as addTeacherRecord } from "../services/db";

const FirebaseContext = createContext(null);
const DEMO_USER_KEY = "parikshak.demoUser";

const authProvider = isBackendEnabled ? "backend" : isFirebaseEnabled ? "firebase" : "demo";

const readDemoUser = () => {
  try {
    const raw = window.localStorage.getItem(DEMO_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const persistDemoUser = (user) => {
  if (user) window.localStorage.setItem(DEMO_USER_KEY, JSON.stringify(user));
  else window.localStorage.removeItem(DEMO_USER_KEY);
};

const buildDemoUser = (email, displayName, role = "student") => {
  const name = displayName || email.split("@")[0].replace(/[._-]+/g, " ");
  let hash = 0;
  for (let index = 0; index < email.length; index += 1) {
    hash = (hash * 31 + email.charCodeAt(index)) | 0;
  }
  return {
    uid: `demo-${Math.abs(hash).toString(36)}`,
    email,
    displayName: name.replace(/\b\w/g, (letter) => letter.toUpperCase()),
    role,
    photoURL: null,
    demo: true,
  };
};

export const FirebaseProvider = ({ children }) => {
  const [demoUser, setDemoUser] = useState(readDemoUser);
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [backendUser, setBackendUser] = useState(null);
  const [authReady, setAuthReady] = useState(!isFirebaseEnabled && !isBackendEnabled);

  useEffect(() => {
    if (!isBackendEnabled) return undefined;
    let cancelled = false;

    backendApi
      .me()
      .then((data) => {
        if (!cancelled) setBackendUser(data?.user || null);
      })
      .catch((error) => {
        console.warn("Backend session check failed:", error?.message);
      })
      .finally(() => {
        if (!cancelled) setAuthReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isBackendEnabled) return undefined;
    if (!isFirebaseEnabled || !auth) return undefined;

    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        setFirebaseUser(user);
        setAuthReady(true);
      },
      (error) => {
        console.warn("Firebase auth unavailable:", error?.message);
        setAuthReady(true);
      }
    );

    return () => unsubscribe();
  }, []);

  const setDemoSession = useCallback((user) => {
    setDemoUser(user);
    persistDemoUser(user);
  }, []);

  const signupuser = useCallback(
    async (email, password, role = "student", name) => {
      if (isBackendEnabled) {
        const result = await backendApi.register({ email, password, role, name });
        setBackendUser(result.user);
        return result;
      }

      if (isFirebaseEnabled && auth) {
        return createUserWithEmailAndPassword(auth, email, password);
      }

      if (!email || !password || password.length < 6) {
        throw new Error("Enter a valid email and a password with at least 6 characters.");
      }
      const user = buildDemoUser(email, name, role);
      setDemoSession(user);
      return { user };
    },
    [setDemoSession]
  );

  const loginuser = useCallback(
    async (email, password, fallbackRole = "student") => {
      if (isBackendEnabled) {
        const result = await backendApi.login(email, password);
        setBackendUser(result.user);
        return result;
      }

      if (isFirebaseEnabled && auth) {
        return signInWithEmailAndPassword(auth, email, password);
      }

      if (!email || !password) {
        throw new Error("Enter your email and password.");
      }
      if (password.length < 6) {
        throw new Error("Password must be at least 6 characters.");
      }
      const user = buildDemoUser(email, undefined, fallbackRole);
      setDemoSession(user);
      return { user };
    },
    [setDemoSession]
  );

  const loginWithGoogle = useCallback(async () => {
    if (isBackendEnabled) {
      throw new Error(
        "Google sign-in is not configured for the PostgreSQL backend. Use email and password, or add Google OAuth."
      );
    }

    if (isFirebaseEnabled && auth) {
      const provider = new GoogleAuthProvider();
      provider.addScope("profile");
      provider.addScope("email");
      return signInWithPopup(auth, provider);
    }

    const user = buildDemoUser("guest@parikshak.ai", "Demo Guest");
    setDemoSession(user);
    return { user };
  }, [setDemoSession]);

  const logout = useCallback(async () => {
    if (isBackendEnabled) {
      try {
        await backendApi.logout();
      } finally {
        setBackendUser(null);
      }
    } else if (isFirebaseEnabled && auth) {
      await signOut(auth);
    }
    setDemoSession(null);
    window.localStorage.removeItem("userRole");
  }, [setDemoSession]);

  const addTeacher = useCallback(async (teacherData) => addTeacherRecord(teacherData), []);

  const currentUser = isBackendEnabled ? backendUser : isFirebaseEnabled ? firebaseUser : demoUser;

  const updateDisplayName = useCallback(
    async (name) => {
      const clean = String(name || "").trim();
      if (!clean) throw new Error("Enter a valid name.");
      if (isBackendEnabled) {
        const result = await backendApi.updateProfile({ name: clean });
        setBackendUser(result.user);
        return result.user;
      }
      if (demoUser) {
        const next = { ...demoUser, displayName: clean };
        setDemoSession(next);
        return next;
      }
      return currentUser;
    },
    [demoUser, setDemoSession, currentUser]
  );

  const value = useMemo(
    () => ({
      currentUser,
      isUserLoggedIn: Boolean(currentUser),
      authReady,
      authProvider,
      backendMode: isBackendEnabled,
      demoMode: authProvider === "demo",
      signupuser,
      loginuser,
      loginWithGoogle,
      logout,
      addTeacher,
      updateDisplayName,
    }),
    [currentUser, authReady, signupuser, loginuser, loginWithGoogle, logout, addTeacher, updateDisplayName]
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
};

export const useFirebase = () => {
  const context = useContext(FirebaseContext);
  if (!context) {
    throw new Error("useFirebase must be used inside a FirebaseProvider");
  }
  return context;
};

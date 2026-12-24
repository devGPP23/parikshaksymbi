import jwt from "jsonwebtoken";
import { pool } from "./db.js";

export const COOKIE_NAME = "parikshak_token";
const TOKEN_TTL = "7d";
const isProd = process.env.NODE_ENV === "production";

const WEAK_SECRETS = new Set([
  "",
  "parikshak-dev-secret-change-me",
  "change-this-to-a-long-random-secret",
]);

const resolveJwtSecret = () => {
  const secret = (process.env.JWT_SECRET || "").trim();
  if (isProd && (WEAK_SECRETS.has(secret) || secret.length < 24)) {
    throw new Error(
      "JWT_SECRET must be set to a strong random string (at least 24 characters) in production."
    );
  }
  return secret || "parikshak-dev-secret-change-me";
};

const JWT_SECRET = resolveJwtSecret();

const getCookieOptions = () => {
  const rawSameSite = (process.env.COOKIE_SAME_SITE || "").trim().toLowerCase();
  const sameSite = ["lax", "strict", "none"].includes(rawSameSite) ? rawSameSite : "lax";
  const secure =
    sameSite === "none" ||
    process.env.COOKIE_SECURE === "true" ||
    (isProd && process.env.COOKIE_SECURE !== "false");
  return {
    httpOnly: true,
    sameSite,
    secure,
    path: "/",
  };
};

export const toClientUser = (row) => ({
  uid: row.id,
  id: row.id,
  email: row.email,
  displayName: row.full_name || row.fullName || row.email,
  role: row.role,
  photoURL: null,
  demo: false,
});

export const signToken = (user) =>
  jwt.sign({ sub: user.id, email: user.email, role: user.role }, JWT_SECRET, {
    expiresIn: TOKEN_TTL,
  });

export const setAuthCookie = (res, token) => {
  res.cookie(COOKIE_NAME, token, {
    ...getCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};

export const clearAuthCookie = (res) => {
  res.clearCookie(COOKIE_NAME, getCookieOptions());
};

export const optionalAuth = async (req, _res, next) => {
  try {
    const header = req.headers.authorization || "";
    const bearer = header.startsWith("Bearer ") ? header.slice(7) : null;
    const token = req.cookies?.[COOKIE_NAME] || bearer;
    if (!token) {
      req.user = null;
      return next();
    }

    const payload = jwt.verify(token, JWT_SECRET);
    const result = await pool.query(
      "SELECT id, email, full_name, role, created_at FROM users WHERE id = $1",
      [payload.sub]
    );
    req.user = result.rows[0] || null;
    return next();
  } catch {
    req.user = null;
    return next();
  }
};

export const requireAuth = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required. Please sign in to continue." });
  }
  return next();
};

export const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required." });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission for this action." });
    }
    return next();
  };

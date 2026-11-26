import jwt from "jsonwebtoken";
import { pool } from "./db.js";

export const COOKIE_NAME = "parikshak_token";
const JWT_SECRET = process.env.JWT_SECRET || "parikshak-dev-secret-change-me";
const TOKEN_TTL = "7d";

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
  jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: TOKEN_TTL }
  );

export const setAuthCookie = (res, token) => {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
};

export const clearAuthCookie = (res) => {
  res.clearCookie(COOKIE_NAME, { path: "/" });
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
    return res.status(401).json({ error: "Authentication required." });
  }
  return next();
};

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required." });
  }
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: "You do not have permission for this action." });
  }
  return next();
};

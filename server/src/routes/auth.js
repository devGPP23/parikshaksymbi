import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../db.js";
import {
  clearAuthCookie,
  optionalAuth,
  requireAuth,
  setAuthCookie,
  signToken,
  toClientUser,
} from "../auth.js";

const router = Router();

// Public signup is strictly restricted to student and teacher roles.
// Admin accounts are provisioned via ADMIN_EMAIL / ADMIN_PASSWORD env vars or DB.
const registerSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(254),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters.")
    .max(128, "Password must be at most 128 characters."),
  name: z.string().trim().min(2, "Enter your full name.").max(120).optional(),
  role: z.enum(["student", "teacher"]).default("student"),
});

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password.").max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: z
    .string()
    .min(6, "New password must be at least 6 characters.")
    .max(128, "New password must be at most 128 characters."),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(120),
});

const firstIssue = (error) =>
  error?.issues?.[0]?.message || "Please check the submitted values.";

const displayNameFor = (email, name) => {
  if (name?.trim()) return name.trim();
  const base = email.split("@")[0].replace(/[._-]+/g, " ");
  return base.replace(/\b\w/g, (letter) => letter.toUpperCase());
};

router.post("/register", async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    const { email, password, name, role } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const fullName = displayNameFor(normalizedEmail, name);
    const passwordHash = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, full_name, role, created_at`,
      [normalizedEmail, passwordHash, fullName, role]
    );

    const user = result.rows[0];
    setAuthCookie(res, signToken(user));
    return res.status(201).json({ user: toClientUser(user) });
  } catch (error) {
    if (error?.code === "23505") {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    const email = parsed.data.email.toLowerCase();
    const result = await pool.query(
      "SELECT id, email, full_name, role, password_hash, created_at FROM users WHERE email = $1",
      [email]
    );
    const user = result.rows[0];

    if (!user) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const valid = await bcrypt.compare(parsed.data.password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    setAuthCookie(res, signToken(user));
    return res.json({ user: toClientUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get("/me", optionalAuth, (req, res) => {
  res.json({ user: req.user ? toClientUser(req.user) : null });
});

router.patch("/me", requireAuth, async (req, res, next) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    const updated = await pool.query(
      `UPDATE users
       SET full_name = $1
       WHERE id = $2
       RETURNING id, email, full_name, role, created_at`,
      [parsed.data.name, req.user.id]
    );
    return res.json({ user: toClientUser(updated.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

router.post("/change-password", requireAuth, async (req, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    const { currentPassword, newPassword } = parsed.data;
    if (currentPassword === newPassword) {
      return res
        .status(400)
        .json({ error: "New password must be different from the current password." });
    }

    const result = await pool.query("SELECT password_hash FROM users WHERE id = $1", [
      req.user.id,
    ]);
    const user = result.rows[0];
    if (!user?.password_hash) {
      return res.status(400).json({ error: "This account does not use a password." });
    }

    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) {
      return res.status(400).json({ error: "Current password is incorrect." });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [hash, req.user.id]);
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

export default router;

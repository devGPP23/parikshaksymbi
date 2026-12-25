import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import authRouter from "./routes/auth.js";
import teachersRouter from "./routes/teachers.js";
import statsRouter from "./routes/stats.js";
import meRouter from "./routes/me.js";
import aiRouter from "./routes/ai.js";
import goalsRouter from "./routes/goals.js";
import { initDb, pool } from "./db.js";
import { optionalAuth } from "./auth.js";
import { AI_MODE } from "./ai/config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT) || 4000;

const allowedOrigins = (
  process.env.CORS_ORIGIN || (isProd ? "" : "http://localhost:5173,http://127.0.0.1:5173")
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const distDir = path.resolve(__dirname, "..", "..", "dist");
const serveFrontend =
  process.env.SERVE_FRONTEND !== "false" && fs.existsSync(path.join(distDir, "index.html"));

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: serveFrontend
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: [
              "'self'",
              "'unsafe-inline'",
              "'wasm-unsafe-eval'",
              "blob:",
              "https://cdn.jsdelivr.net",
            ],
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
            imgSrc: ["'self'", "data:", "blob:", "https:"],
            mediaSrc: ["'self'", "blob:", "data:"],
            workerSrc: ["'self'", "blob:"],
            connectSrc: [
              "'self'",
              "blob:",
              "data:",
              "https://cdn.jsdelivr.net",
              "https://storage.googleapis.com",
              ...allowedOrigins,
            ],
          },
        }
      : false,
  })
);

app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const isLocal = !isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
      return callback(null, isLocal || allowedOrigins.includes(origin));
    },
  })
);

app.use(express.json({ limit: "6mb" }));
app.use(cookieParser());
app.use(optionalAuth);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.API_RATE_LIMIT) || 400,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests. Please slow down and try again shortly." },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many auth attempts. Please try again later." },
});

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      status: "ok",
      database: "connected",
      aiMode: AI_MODE,
      uptimeSec: Math.round(process.uptime()),
    });
  } catch {
    res.status(503).json({ status: "degraded", database: "unavailable" });
  }
});

app.use("/api", apiLimiter);
app.use("/api/auth", authLimiter, authRouter);
app.use("/api/me", meRouter);
app.use("/api/stats", statsRouter);
app.use("/api/ai", aiRouter);
app.use("/api/goals", goalsRouter);
app.use("/api/teachers", teachersRouter);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found." });
});

if (serveFrontend) {
  app.use(
    "/assets",
    express.static(path.join(distDir, "assets"), {
      immutable: true,
      maxAge: "1y",
    })
  );
  app.use(express.static(distDir, { index: false }));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(distDir, "index.html"));
  });
} else {
  app.use((_req, res) => {
    res.status(404).json({ error: "Route not found." });
  });
}

// eslint-disable-next-line no-unused-vars
app.use((error, _req, res, _next) => {
  if (error?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON body." });
  }
  if (error?.code === "LIMIT_FILE_SIZE") {
    return res
      .status(413)
      .json({ error: "Uploaded file is too large. Keep uploads under 45 MB." });
  }
  if (error?.code === "22P02") {
    return res.status(400).json({ error: "Invalid identifier or parameter format." });
  }
  console.error("API error:", error);
  return res.status(500).json({ error: "Internal server error." });
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function start() {
  let ready = false;
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    try {
      await initDb();
      ready = true;
      break;
    } catch (error) {
      console.log(`Database not ready (attempt ${attempt}/20): ${error.message}`);
      await sleep(2000);
    }
  }

  if (!ready) {
    console.error("Could not initialise the database. Exiting.");
    process.exit(1);
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Parikshak API listening on http://localhost:${PORT}${
        serveFrontend ? " (serving built frontend)" : ""
      }`
    );
  });

  const shutdown = async () => {
    console.log("Shutting down API...");
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start();

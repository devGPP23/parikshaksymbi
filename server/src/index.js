import "dotenv/config";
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

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet());
app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
      return callback(null, isLocal || allowedOrigins.includes(origin));
    },
  })
);
app.use(express.json({ limit: "4mb" }));
app.use(cookieParser());
app.use(optionalAuth);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many auth attempts. Please try again later." },
});

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ status: "degraded", database: "unavailable" });
  }
});

app.use("/api/auth", authLimiter, authRouter);
app.use("/api/me", meRouter);
app.use("/api/stats", statsRouter);
app.use("/api/ai", aiRouter);
app.use("/api/goals", goalsRouter);
app.use("/api/teachers", teachersRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found." });
});

// eslint-disable-next-line no-unused-vars
app.use((error, _req, res, _next) => {
  if (error?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON body." });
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
    console.log(`Parikshak API listening on http://localhost:${PORT}`);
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

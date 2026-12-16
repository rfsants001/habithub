import { pathToFileURL } from "node:url";

import Fastify from "fastify";
import type { FastifyError } from "fastify";
import { ZodError } from "zod";
import { migrateDatabase } from "./db/migrate";
import { today, weekBounds } from "./db/date";
import { habitsRepository } from "./repositories/habits";
import { categoriesRepository } from "./repositories/categories";
import { exportBackup, importBackup, validateBackup } from "./db/backup";

import { db } from "./db/client";
import { habits } from "./db/schema";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { calendarDay } from "./schemas/habit";
import { formatDate } from "./db/date";
import { loggerOptions } from "./logger";
import { categoryRoutes } from "./routes/categories";
import { habitsRoutes } from "./routes/habits";
import { commitRoutes } from "./routes/commits";

export function createServer() {
  const app = Fastify({ logger: loggerOptions });

  app.addHook("onRequest", async (req, res) => {
    res.header("Cache-Control", "no-store");
    if (["same-site", "cross-site"].includes(String(req.headers["sec-fetch-site"]))) {
      return res.code(403).send({ error: "Abra o HabitHub em seu endereço habitual." });
    }
  });

  app.get("/overview", async () => ({
    today: today(),
    week: weekBounds(),
    categories: categoriesRepository.list(),
    habits: habitsRepository.list({ includeArchived: true }),
  }));

  app.get("/backup", async (_req, res) => {
    res.header("Content-Disposition", 'attachment; filename="habithub-backup.json"');
    return exportBackup();
  });

  app.post("/restore", { bodyLimit: 16 * 1024 * 1024 }, async (req, res) => {
    const { backup, confirm } = z.object({ backup: z.unknown(), confirm: z.boolean() }).parse(req.body);
    try {
      const data = validateBackup(backup);
      if (confirm) importBackup(data);
      return { habits: data.habits.length, categories: data.categories.length, entries: data.entries.length };
    } catch (error) {
      if (error instanceof Error && error.message.includes("banco vazio"))
        return res.code(409).send({ error: error.message });
      return res.code(400).send({ error: "Backup inválido ou incompleto." });
    }
  });

  app.post("/order", async (req) => {
    const ids = z
      .array(z.number().int().positive())
      .max(5000)
      .refine((a) => new Set(a).size === a.length)
      .parse(req.body);
    db.transaction((tx) => {
      ids.forEach((id, position) => tx.update(habits).set({ position }).where(eq(habits.id, id)).run());
    });
    return { ok: true };
  });

  app.post("/vacation", async (req) => {
    const { ids, end } = z
      .object({
        ids: z.array(z.number().int().positive()).min(1).max(5000),
        end: calendarDay.refine((d) => d >= today() && d <= "9999-12-31").nullable(),
      })
      .parse(req.body);
    const now = today();
    const yesterday = new Date(now + "T12:00:00");
    yesterday.setDate(yesterday.getDate() - 1);
    db.transaction(
      (tx) => {
        for (const h of tx.select().from(habits).where(inArray(habits.id, ids)).all()) {
          const vacations = h.vacations.filter(([, b]) => b < now);
          const first = h.vacations.find(([, b]) => b >= now)?.[0] ?? now;
          if (end) vacations.push([first, end]);
          else if (first < now) vacations.push([first, formatDate(yesterday)]);
          tx.update(habits).set({ vacations }).where(eq(habits.id, h.id)).run();
        }
      },
      { behavior: "immediate" },
    );
    return { ok: true };
  });

  app.get("/health", { logLevel: "silent" }, async () => {
    return { status: "ok" };
  });

  app.register(categoryRoutes, { prefix: "/categories" });
  app.register(habitsRoutes, { prefix: "/habits" });
  app.register(commitRoutes, { prefix: "/habits" });

  app.setErrorHandler((err, req, res) => {
    if (err instanceof ZodError) {
      req.log.warn(
        {
          fields: err.issues.map((issue) => ({
            field: issue.path.join("."),
            code: issue.code,
          })),
        },
        "validation.failed",
      );

      return res.code(400).send({
        error: err.issues[0]?.message ?? "Dados inválidos",
        fields: err.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const error = err as FastifyError;

    if (error.statusCode && error.statusCode < 500) {
      req.log.warn({ status: error.statusCode }, "request.rejected");
      return res.code(error.statusCode).send({ error: error.message });
    }

    req.log.error({ err: error }, "error.unhandled");

    return res.code(500).send({
      error: "Algo quebrou do nosso lado. Tenta de novo.",
      reqId: req.id,
    });
  });

  app.setNotFoundHandler((req, res) => {
    res.code(404).send({
      error: `Rota não encontrada: ${req.method} ${req.url}`,
    });
  });

  return app;
}

const executadoDireto = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (executadoDireto) {
  migrateDatabase();
  const app = createServer();
  const port = Number(process.env.PORT ?? 3000);

  app
    .listen({ port, host: process.env.SERVER_HOST ?? "127.0.0.1" })
    .then((address) => app.log.info({ address, pid: process.pid, node: process.version }, "api.started"))
    .catch((err) => {
      app.log.error(err, "api.start-failed");
      process.exit(1);
    });

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, async () => {
      app.log.info({ signal }, "api.shutting-down");
      await app.close();
      process.exit(0);
    });
  }
}

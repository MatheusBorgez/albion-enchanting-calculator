import type { NextFunction, Request, Response } from "express";

const DEV_DEFAULT_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  "http://localhost:8081",
  "http://127.0.0.1:8081",
];

/**
 * Em produção, CORS_ORIGIN é obrigatório e é uma lista de origens separadas
 * por vírgula. Fora de produção, a ausência da variável libera só localhost.
 * `*` nunca é aceito.
 */
export function resolveCorsOrigins(env: NodeJS.ProcessEnv): string[] {
  const raw = env.CORS_ORIGIN?.trim() ?? "";
  const nodeEnv = env.NODE_ENV ?? "development";
  if (raw.includes("*")) {
    throw new Error("CORS_ORIGIN não pode ser '*'.");
  }
  if (raw.length > 0) {
    const origins = raw
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean);
    if (origins.length === 0) {
      throw new Error("CORS_ORIGIN não pode ser vazio.");
    }
    for (const origin of origins) {
      let parsed: URL;
      try {
        parsed = new URL(origin);
      } catch {
        throw new Error("CORS_ORIGIN inválido.");
      }
      if (parsed.origin !== origin || parsed.username !== "" || parsed.password !== "") {
        throw new Error("CORS_ORIGIN deve ser só a origem, sem caminho nem credencial.");
      }
    }
    return origins;
  }
  if (nodeEnv === "production") {
    throw new Error("CORS_ORIGIN é obrigatório em produção.");
  }
  return [...DEV_DEFAULT_ORIGINS];
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  next();
}

export function rejectOversizedRequest(req: Request, res: Response, next: NextFunction): void {
  if (req.originalUrl.length > 2048) {
    res.status(414).json({ error: "URL grande demais." });
    return;
  }
  const length = Number(req.header("content-length") ?? "0");
  if (Number.isFinite(length) && length > 16 * 1024) {
    res.status(413).json({ error: "Pedido grande demais." });
    return;
  }
  next();
}

export function corsMiddleware(origins: readonly string[]) {
  const allowed = new Set(origins.filter((origin) => origin !== "*"));
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.header("origin");
    if (origin) {
      if (origin === "*" || !allowed.has(origin)) {
        res.status(403).json({ error: "Origem não permitida." });
        return;
      }
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  };
}

export interface RateLimitOptions {
  windowMs: number;
  max: number;
}

export function rateLimit(options: RateLimitOptions) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.path === "/api/health") {
      next();
      return;
    }
    const now = Date.now();
    if (hits.size > 5_000) {
      for (const [key, bucket] of hits) {
        if (bucket.resetAt <= now) {
          hits.delete(key);
        }
      }
    }
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    let bucket = hits.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      hits.set(ip, bucket);
    }
    bucket.count += 1;
    res.setHeader("RateLimit-Limit", String(options.max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, options.max - bucket.count)));
    if (bucket.count > options.max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      res.status(429).json({ error: "Muitas requisições. Tente de novo em instantes." });
      return;
    }
    next();
  };
}

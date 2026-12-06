import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { listOutputItems } from "@albion/core";
import { createApp } from "./app.js";
import { UpstreamError } from "./errors.js";
import type { MarketClient, MarketPriceRow } from "./market/types.js";
import { resolveCorsOrigins } from "./security.js";

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
});

function listen(app: ReturnType<typeof createApp>): Promise<number> {
  const server = app.listen(0, "127.0.0.1");
  servers.push(server);
  return new Promise((resolve) => {
    server.once("listening", () => {
      resolve((server.address() as AddressInfo).port);
    });
  });
}

function pricedMarket(): MarketClient {
  return {
    async getPrices(_region, itemIds) {
      const rows: MarketPriceRow[] = [];
      for (const itemId of itemIds) {
        rows.push({
          itemId,
          city: "Caerleon",
          quality: 1,
          sellPriceMin: 100,
          sellPriceMinDate: "2026-11-30T00:00:00",
          buyPriceMax: 10,
          buyPriceMaxDate: "2026-11-30T00:00:00",
        });
      }
      return rows;
    },
    async getHistory() {
      return [];
    },
  };
}

describe("CORS", () => {
  it("em desenvolvimento só reflete localhost e nunca *", async () => {
    const port = await listen(createApp({ market: pricedMarket() }));
    const allowed = await fetch(`http://127.0.0.1:${port}/api/health`, {
      headers: { Origin: "http://127.0.0.1:5173" },
    });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("access-control-allow-origin")).toBe("http://127.0.0.1:5173");

    const pages = await fetch(`http://127.0.0.1:${port}/api/health`, {
      headers: { Origin: "http://localhost:8081" },
    });
    expect(pages.headers.get("access-control-allow-origin")).toBe("http://localhost:8081");

    const denied = await fetch(`http://127.0.0.1:${port}/api/health`, {
      headers: { Origin: "https://evil.example" },
    });
    expect(denied.status).toBe(403);
    expect(denied.headers.get("access-control-allow-origin")).toBeNull();
    expect(JSON.stringify(await denied.json())).not.toContain("*");
  });

  it("em produção exige a lista e recusa *", () => {
    expect(() => resolveCorsOrigins({ NODE_ENV: "production" })).toThrow(/CORS_ORIGIN/);
    expect(() => resolveCorsOrigins({ NODE_ENV: "production", CORS_ORIGIN: "*" })).toThrow(/\*/);
    expect(() => resolveCorsOrigins({ NODE_ENV: "development", CORS_ORIGIN: "https://ok.example,*" })).toThrow(/\*/);
    expect(
      resolveCorsOrigins({
        NODE_ENV: "production",
        CORS_ORIGIN: "https://matheusborgez.github.io, http://127.0.0.1:8081",
      }),
    ).toEqual(["https://matheusborgez.github.io", "http://127.0.0.1:8081"]);
  });

  it("reflete só a origem da allowlist", async () => {
    const port = await listen(
      createApp({
        market: pricedMarket(),
        corsOrigins: ["https://matheusborgez.github.io"],
      }),
    );
    const ok = await fetch(`http://127.0.0.1:${port}/api/meta`, {
      headers: { Origin: "https://matheusborgez.github.io" },
    });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("access-control-allow-origin")).toBe("https://matheusborgez.github.io");
    const blocked = await fetch(`http://127.0.0.1:${port}/api/meta`, {
      headers: { Origin: "https://matheusborgez.github.io.evil.example" },
    });
    expect(blocked.status).toBe(403);
    expect(blocked.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("validação de /api/prices", () => {
  it("aceita o catálogo e @4, e recusa o resto e região fora do enum", async () => {
    const port = await listen(createApp({ market: pricedMarket() }));
    const base = `http://127.0.0.1:${port}`;

    const ok = await fetch(`${base}/api/prices?items=T4_BAG,T4_BAG@4,T4_CLOTH,T4_CLOTH_LEVEL1@1&region=europe`);
    expect(ok.status).toBe(200);

    const alias = await fetch(`${base}/api/prices?items=T4_BAG&region=asia`);
    expect(alias.status).toBe(200);
    const body = (await alias.json()) as { region: string };
    expect(body.region).toBe("east");

    expect((await fetch(`${base}/api/prices?items=T4_BAG@5&region=west`)).status).toBe(400);
    expect((await fetch(`${base}/api/prices?items=T4_CLOTH@1&region=west`)).status).toBe(400);
    expect((await fetch(`${base}/api/prices?items=T4_NOT_A_REAL_ITEM&region=west`)).status).toBe(400);
    expect((await fetch(`${base}/api/prices?items=T4_BAG&region=mars`)).status).toBe(400);

    const ids = listOutputItems().map((item) => item.itemId);
    expect(ids.length).toBeGreaterThan(20);
    expect((await fetch(`${base}/api/prices?items=${ids.slice(0, 20).join(",")}&region=west`)).status).toBe(200);
    expect((await fetch(`${base}/api/prices?items=${ids.slice(0, 21).join(",")}&region=west`)).status).toBe(400);
  });
});

describe("limite por IP", () => {
  it("responde 429 depois do máximo e usa só o hop do proxy", async () => {
    const port = await listen(
      createApp({
        market: pricedMarket(),
        rateLimit: { windowMs: 60_000, max: 1 },
      }),
    );
    const url = `http://127.0.0.1:${port}/api/meta`;
    const health = await fetch(`http://127.0.0.1:${port}/api/health`);
    expect(health.status).toBe(200);

    const first = await fetch(url, { headers: { "X-Forwarded-For": "1.1.1.1, 203.0.113.10" } });
    const spoofedAgain = await fetch(url, { headers: { "X-Forwarded-For": "9.9.9.9, 203.0.113.10" } });
    const otherClient = await fetch(url, { headers: { "X-Forwarded-For": "203.0.113.10, 198.51.100.20" } });

    expect(first.status).toBe(200);
    expect(spoofedAgain.status).toBe(429);
    expect(otherClient.status).toBe(200);
    const limited = (await spoofedAgain.json()) as { error: string };
    expect(limited.error).toBe("Muitas requisições. Tente de novo em instantes.");
  });
});

describe("erros e cabeçalhos", () => {
  it("não devolve detalhe interno e manda cabeçalhos restritivos", async () => {
    const market: MarketClient = {
      async getPrices() {
        throw new Error("AODP respondeu 500: token-secreto-xyz");
      },
      async getHistory() {
        throw new Error("volume-secreto-abc");
      },
    };
    const port = await listen(createApp({ market }));
    const prices = await fetch(`http://127.0.0.1:${port}/api/prices?items=T4_BAG&region=west`);
    expect(prices.status).toBe(500);
    const priceBody = await prices.json();
    expect(priceBody).toEqual({ error: "Erro interno." });
    expect(JSON.stringify(priceBody)).not.toContain("token-secreto");
    expect(prices.headers.get("x-content-type-options")).toBe("nosniff");
    expect(prices.headers.get("referrer-policy")).toBe("no-referrer");
    expect(prices.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(prices.headers.get("strict-transport-security")).toContain("max-age=31536000");

    const upstream: MarketClient = {
      async getPrices() {
        throw new UpstreamError();
      },
      async getHistory() {
        return [];
      },
    };
    const upstreamPort = await listen(createApp({ market: upstream }));
    const unavailable = await fetch(`http://127.0.0.1:${upstreamPort}/api/prices?items=T4_BAG&region=west`);
    expect(unavailable.status).toBe(502);
    expect(await unavailable.json()).toEqual({ error: "Mercado indisponível." });

    const volumeMarket: MarketClient = {
      ...pricedMarket(),
      async getHistory() {
        throw new Error("volume-secreto-abc");
      },
    };
    const volumePort = await listen(createApp({ market: volumeMarket }));
    const crafts = await fetch(`http://127.0.0.1:${volumePort}/api/crafts?region=west&city=caerleon`);
    expect(crafts.status).toBe(200);
    const craftBody = (await crafts.json()) as { volumeWarning: string | null };
    expect(craftBody.volumeWarning).toBe("Volume diário indisponível.");
    expect(JSON.stringify(craftBody)).not.toContain("volume-secreto");

    const huge = await fetch(`http://127.0.0.1:${port}/api/health?x=${"a".repeat(3000)}`);
    expect(huge.status).toBe(414);
  });

  it("importa o cliente do Firestore", async () => {
    const firestore = await import("@google-cloud/firestore");
    expect(typeof firestore.Firestore).toBe("function");
  });
});

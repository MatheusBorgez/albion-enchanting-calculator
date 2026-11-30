import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { CITIES } from "@albion/core";
import { createApp } from "./app.js";
import { MemoryCache } from "./cache/memory.js";
import { rowsToPriceBook, rowsToVolumeBook } from "./market/map.js";
import type { MarketClient, MarketHistoryRow, MarketPriceRow } from "./market/types.js";

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
});

function listen(app: ReturnType<typeof createApp>): Promise<number> {
  const server = app.listen(0);
  servers.push(server);
  return new Promise((resolve) => {
    server.once("listening", () => {
      resolve((server.address() as AddressInfo).port);
    });
  });
}

function fakeMarket(): MarketClient {
  return {
    async getPrices(_region, itemIds) {
      const rows: MarketPriceRow[] = [];
      for (const itemId of itemIds) {
        for (const city of CITIES) {
          const material = /CLOTH|LEATHER|METALBAR|PLANKS|RUNE|SOUL|RELIC/.test(itemId);
          const cheap = city.id === "thetford";
          const rich = city.id === "caerleon";
          rows.push({
            itemId,
            city: city.apiName,
            quality: 1,
            sellPriceMin: material ? (cheap ? 20 : 50) : rich ? 20_000 : 4_000,
            sellPriceMinDate: "2026-11-30T00:00:00",
            buyPriceMax: material ? 5 : 1_000,
            buyPriceMaxDate: "2026-11-30T00:00:00",
          });
        }
      }
      return rows;
    },
    async getHistory(_region, itemIds) {
      return itemIds.map((itemId) => ({
        itemId,
        location: "Caerleon",
        quality: 1,
        data: [
          { itemCount: 10, avgPrice: 100, timestamp: "2026-11-29T00:00:00" },
          { itemCount: 42, avgPrice: 110, timestamp: "2026-11-30T00:00:00" },
        ],
      }));
    },
  };
}

describe("API", () => {
  it("responde saúde, catálogo e um ranking ordenado por lucro", async () => {
    const port = await listen(createApp({ market: fakeMarket(), defaultStationFee: 500 }));
    const health = await fetch(`http://127.0.0.1:${port}/api/health`);
    expect(health.status).toBe(200);

    const items = await fetch(`http://127.0.0.1:${port}/api/items`);
    const itemBody = (await items.json()) as { items: { itemId: string }[] };
    expect(itemBody.items.some((item) => item.itemId === "T4_BAG")).toBe(true);

    const response = await fetch(
      `http://127.0.0.1:${port}/api/crafts?region=europe&city=brecilien&premium=true&focus=true&kind=craft`,
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      count: number;
      results: { profit: number; kind: string; sellCity: string; dailyVolume: number; resourceReturnRate: number }[];
    };
    expect(body.count).toBeGreaterThan(0);
    expect(body.results.every((row) => row.kind === "craft")).toBe(true);
    expect(body.results[0]?.sellCity).toBe("caerleon");
    expect(body.results[0]?.dailyVolume).toBe(42);
    for (let index = 1; index < body.results.length; index += 1) {
      expect(body.results[index - 1]!.profit).toBeGreaterThanOrEqual(body.results[index]!.profit);
    }
    const bag = body.results.find((row) => row.resourceReturnRate > 0.4);
    expect(bag).toBeTruthy();
  });

  it("aponta a cidade com o maior preço de venda", async () => {
    const port = await listen(createApp({ market: fakeMarket() }));
    const response = await fetch(`http://127.0.0.1:${port}/api/prices?items=T4_BAG,T4_BAG@1&region=west`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      items: { itemId: string; bestSellCity: string; bestSellPrice: number }[];
    };
    expect(body.items).toHaveLength(2);
    expect(body.items[0]).toMatchObject({ itemId: "T4_BAG", bestSellCity: "caerleon", bestSellPrice: 20_000 });
  });

  it("rejeita cidade ausente", async () => {
    const port = await listen(createApp({ market: fakeMarket() }));
    const response = await fetch(`http://127.0.0.1:${port}/api/crafts?city=BlackMarket`);
    expect(response.status).toBe(400);
  });
});

describe("mapas de mercado", () => {
  it("ignora cidade desconhecida e fica com o dia mais recente do volume", () => {
    const prices = rowsToPriceBook([
      {
        itemId: "T4_BAG",
        city: "Fort Sterling",
        quality: 1,
        sellPriceMin: 10,
        sellPriceMinDate: "2026-11-30T00:00:00",
        buyPriceMax: 4,
        buyPriceMaxDate: "2026-11-30T00:00:00",
      },
      {
        itemId: "T4_BAG",
        city: "Black Market",
        quality: 1,
        sellPriceMin: 99,
        sellPriceMinDate: "",
        buyPriceMax: 0,
        buyPriceMaxDate: "",
      },
    ]);
    expect(prices.T4_BAG?.fortSterling?.sellPriceMin).toBe(10);
    expect(prices.T4_BAG?.caerleon).toBeUndefined();

    const history: MarketHistoryRow[] = [
      {
        itemId: "T4_BAG",
        location: "Martlock",
        quality: 1,
        data: [
          { itemCount: 5, avgPrice: 1, timestamp: "2026-11-01T00:00:00" },
          { itemCount: 9, avgPrice: 1, timestamp: "2026-11-20T00:00:00" },
        ],
      },
    ];
    expect(rowsToVolumeBook(history).T4_BAG?.martlock).toEqual({
      itemCount: 9,
      timestamp: "2026-11-20T00:00:00",
    });
  });
});

describe("cache em memória", () => {
  it("expira a leitura e ainda permite espiar o valor antigo", async () => {
    const cache = new MemoryCache();
    await cache.set("preco", "1", 0);
    expect(await cache.get("preco")).toBeNull();
    expect(await cache.peek("preco")).toBe("1");
  });
});

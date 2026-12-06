import { regionById, type RegionId } from "@albion/core";
import { CITIES } from "@albion/core";
import type { CacheStore } from "../cache/store.js";
import { UpstreamError } from "../errors.js";
import type { MarketClient, MarketHistoryRow, MarketPriceRow } from "./types.js";

const LOCATIONS = CITIES.map((city) => city.apiName).join(",");
const BATCH_SIZE = 40;

interface RawPrice {
  item_id: string;
  city: string;
  quality: number;
  sell_price_min: number;
  sell_price_min_date: string;
  buy_price_max: number;
  buy_price_max_date: string;
}

interface RawHistory {
  location: string;
  item_id: string;
  quality: number;
  data: { item_count: number; avg_price: number; timestamp: string }[];
}

/**
 * Cliente do Albion Online Data Project.
 * Preços atuais: GET {host}/api/v2/stats/prices/{ids}.json?locations=&qualities=
 * Volume diário: GET {host}/api/v2/stats/history/{ids}.json?time-scale=24
 * time-scale=24 é o agregado diário (item_count = itens vendidos no dia).
 * https://github.com/broderickhyman/albion-data-website/blob/master/index.md
 */
export class AodpMarketClient implements MarketClient {
  constructor(
    private readonly cache: CacheStore,
    private readonly ttlSeconds: number,
    private readonly timeoutMs: number,
  ) {}

  async getPrices(region: RegionId, itemIds: string[], quality: number): Promise<MarketPriceRow[]> {
    const host = this.host(region);
    const rows: MarketPriceRow[] = [];
    for (const batch of chunks(uniqueSorted(itemIds), BATCH_SIZE)) {
      const key = `prices:v1:${region}:${quality}:${batch.join(",")}`;
      const payload = await this.cached(key, async () => {
        const url = `${host}/api/v2/stats/prices/${batch.join(",")}.json?locations=${encodeLocations()}&qualities=${quality}`;
        return this.fetchJson(url);
      });
      const parsed = JSON.parse(payload) as RawPrice[];
      for (const row of parsed) {
        rows.push({
          itemId: row.item_id,
          city: row.city,
          quality: row.quality,
          sellPriceMin: row.sell_price_min,
          sellPriceMinDate: row.sell_price_min_date,
          buyPriceMax: row.buy_price_max,
          buyPriceMaxDate: row.buy_price_max_date,
        });
      }
    }
    return rows;
  }

  async getHistory(region: RegionId, itemIds: string[], quality: number): Promise<MarketHistoryRow[]> {
    const host = this.host(region);
    const rows: MarketHistoryRow[] = [];
    for (const batch of chunks(uniqueSorted(itemIds), BATCH_SIZE)) {
      const key = `history:v1:${region}:${quality}:${batch.join(",")}`;
      const payload = await this.cached(key, async () => {
        const url =
          `${host}/api/v2/stats/history/${batch.join(",")}.json` +
          `?locations=${encodeLocations()}&qualities=${quality}&time-scale=24`;
        return this.fetchJson(url);
      });
      const parsed = JSON.parse(payload) as RawHistory[];
      for (const row of parsed) {
        rows.push({
          itemId: row.item_id,
          location: row.location,
          quality: row.quality,
          data: (row.data ?? []).map((point) => ({
            itemCount: point.item_count,
            avgPrice: point.avg_price,
            timestamp: point.timestamp,
          })),
        });
      }
    }
    return rows;
  }

  private host(region: RegionId): string {
    const found = regionById(region);
    if (!found) {
      throw new Error(`Região desconhecida: ${region}`);
    }
    return found.host;
  }

  private async cached(key: string, load: () => Promise<string>): Promise<string> {
    const hit = await this.cache.get(key);
    if (hit) {
      return hit;
    }
    try {
      const fresh = await load();
      await this.cache.set(key, fresh, this.ttlSeconds);
      return fresh;
    } catch (error) {
      const stale = await this.cache.peek(key);
      if (stale) {
        return stale;
      }
      throw error;
    }
  }

  private async fetchJson(url: string): Promise<string> {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip",
          "User-Agent": "albion-enchanting-calculator/0.1",
        },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const text = await response.text();
      if (!response.ok) {
        console.error(`AODP respondeu ${response.status}: ${text.slice(0, 180)}`);
        throw new UpstreamError();
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch (error) {
        console.error("AODP devolveu JSON inválido", error);
        throw new UpstreamError();
      }
      if (!Array.isArray(parsed)) {
        console.error(`AODP devolveu um corpo inesperado: ${text.slice(0, 180)}`);
        throw new UpstreamError();
      }
      return JSON.stringify(parsed);
    } catch (error) {
      if (error instanceof UpstreamError) {
        throw error;
      }
      console.error("Falha ao consultar o AODP", error);
      throw new UpstreamError();
    }
  }
}

function encodeLocations(): string {
  return encodeURIComponent(LOCATIONS).replace(/%2C/gi, ",");
}

function uniqueSorted(itemIds: readonly string[]): string[] {
  return [...new Set(itemIds)].sort();
}

function chunks<T>(values: readonly T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    batches.push(values.slice(index, index + size));
  }
  return batches;
}

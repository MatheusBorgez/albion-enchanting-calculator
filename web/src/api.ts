import type { CityId, CraftQuote, RegionId } from "@albion/core";

const STORAGE_KEY = "albion.apiBase";

export function initialApiBase(): string {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved !== null) {
    return saved;
  }
  return (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
}

export function rememberApiBase(base: string): void {
  localStorage.setItem(STORAGE_KEY, base.replace(/\/$/, ""));
}

export interface CraftResponse {
  count: number;
  skipped: number;
  volumeWarning: string | null;
  results: CraftQuote[];
}

export interface PriceCity {
  city: CityId;
  label: string;
  sellPriceMin: number;
  sellPriceMinDate: string | null;
  buyPriceMax: number;
  buyPriceMaxDate: string | null;
}

export interface PriceResponse {
  items: {
    itemId: string;
    cities: PriceCity[];
    bestSellCity: CityId | null;
    bestSellPrice: number | null;
  }[];
}

export interface CraftQuery {
  region: RegionId;
  city: CityId;
  premium: boolean;
  focus: boolean;
  dailyBonus: number;
  stationFee: number;
  kind: "all" | "craft" | "enchant";
}

async function getJson<T>(base: string, path: string): Promise<T> {
  const root = base.replace(/\/$/, "");
  let response: Response;
  try {
    response = await fetch(`${root}${path}`);
  } catch {
    throw new Error(
      "Não foi possível falar com a API. Em produção, informe a URL do Cloud Run no campo acima.",
    );
  }
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) {
    throw new Error(body?.error || `A API respondeu ${response.status}`);
  }
  return body as T;
}

export function fetchCrafts(base: string, query: CraftQuery): Promise<CraftResponse> {
  const params = new URLSearchParams({
    region: query.region,
    city: query.city,
    premium: String(query.premium),
    focus: String(query.focus),
    dailyBonus: String(query.dailyBonus),
    stationFee: String(query.stationFee),
    kind: query.kind,
  });
  return getJson(base, `/api/crafts?${params.toString()}`);
}

export function fetchPrices(base: string, region: RegionId, itemId: string): Promise<PriceResponse> {
  const params = new URLSearchParams({ region, items: itemId });
  return getJson(base, `/api/prices?${params.toString()}`);
}

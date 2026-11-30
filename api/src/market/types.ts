import type { RegionId } from "@albion/core";

export interface MarketPriceRow {
  itemId: string;
  city: string;
  quality: number;
  sellPriceMin: number;
  sellPriceMinDate: string;
  buyPriceMax: number;
  buyPriceMaxDate: string;
}

export interface MarketHistoryPoint {
  itemCount: number;
  avgPrice: number;
  timestamp: string;
}

export interface MarketHistoryRow {
  itemId: string;
  location: string;
  quality: number;
  data: MarketHistoryPoint[];
}

export interface MarketClient {
  getPrices(region: RegionId, itemIds: string[], quality: number): Promise<MarketPriceRow[]>;
  getHistory(region: RegionId, itemIds: string[], quality: number): Promise<MarketHistoryRow[]>;
}

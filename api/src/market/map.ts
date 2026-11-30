import { cityFromApiName, type PriceBook, type VolumeBook } from "@albion/core";
import type { MarketHistoryRow, MarketPriceRow } from "./types.js";

export function rowsToPriceBook(rows: readonly MarketPriceRow[]): PriceBook {
  const book: PriceBook = {};
  for (const row of rows) {
    const city = cityFromApiName(row.city);
    if (!city) {
      continue;
    }
    const item = book[row.itemId] ?? {};
    item[city.id] = {
      sellPriceMin: row.sellPriceMin,
      sellPriceMinDate: row.sellPriceMinDate || null,
      buyPriceMax: row.buyPriceMax,
      buyPriceMaxDate: row.buyPriceMaxDate || null,
    };
    book[row.itemId] = item;
  }
  return book;
}

export function rowsToVolumeBook(rows: readonly MarketHistoryRow[]): VolumeBook {
  const book: VolumeBook = {};
  for (const row of rows) {
    const city = cityFromApiName(row.location);
    if (!city || row.data.length === 0) {
      continue;
    }
    const latest = row.data.reduce((best, point) =>
      point.timestamp > best.timestamp ? point : best,
    );
    const item = book[row.itemId] ?? {};
    item[city.id] = { itemCount: latest.itemCount, timestamp: latest.timestamp };
    book[row.itemId] = item;
  }
  return book;
}

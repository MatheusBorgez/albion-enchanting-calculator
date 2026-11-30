import { citySpecializes, type CityId, CITY_IDS } from "./cities.js";
import type { CraftAction } from "./catalog.js";
import {
  DEFAULT_ECONOMY,
  type EconomyConfig,
  productionBonus,
  resourceReturnRate,
} from "./economy.js";
import { calculateProfit, effectiveMaterialCount } from "./profit.js";

export interface PricedCity {
  sellPriceMin: number;
  sellPriceMinDate: string | null;
  buyPriceMax: number;
  buyPriceMaxDate: string | null;
}

/** itemId -> cidade -> preço. Preço 0 significa "sem dado" e deve ser omitido. */
export type PriceBook = Record<string, Partial<Record<CityId, PricedCity>>>;

export interface VolumePoint {
  itemCount: number;
  timestamp: string;
}

export type VolumeBook = Record<string, Partial<Record<CityId, VolumePoint>>>;

export interface QuoteOptions {
  city: CityId;
  premium: boolean;
  focus: boolean;
  dailyBonus?: number;
  stationRatePer100Nutrition: number;
  kind?: "craft" | "enchant" | "all";
  economy?: EconomyConfig;
}

export interface MaterialQuote {
  itemId: string;
  name: CraftAction["name"];
  count: number;
  returnable: boolean;
  effectiveCount: number;
  city: CityId;
  unitPrice: number;
  lineCost: number;
}

export interface CraftQuote {
  id: string;
  kind: CraftAction["kind"];
  itemId: string;
  baseItemId: string;
  name: CraftAction["name"];
  tier: number;
  enchantment: number;
  fromEnchantment: number | null;
  category: string;
  craftCity: CityId;
  specializationApplied: boolean;
  productionBonus: number;
  resourceReturnRate: number;
  focusCost: number;
  sellCity: CityId;
  sellPrice: number;
  sellPriceDate: string | null;
  salesTax: number;
  setupFee: number;
  netSale: number;
  materialCost: number;
  stationFee: number;
  recipeSilver: number;
  totalCost: number;
  profit: number;
  margin: number | null;
  dailyVolume: number | null;
  volumeDate: string | null;
  materials: MaterialQuote[];
}

export interface QuoteBatch {
  quotes: CraftQuote[];
  /** Ações do filtro sem preço de venda ou de algum material. */
  skipped: number;
}

interface CityPrice {
  city: CityId;
  price: number;
  date: string | null;
}

export function sellOffers(book: PriceBook, itemId: string): CityPrice[] {
  const row = book[itemId] ?? {};
  const offers: CityPrice[] = [];
  for (const city of CITY_IDS) {
    const priced = row[city];
    if (priced && priced.sellPriceMin > 0) {
      offers.push({ city, price: priced.sellPriceMin, date: priced.sellPriceMinDate });
    }
  }
  return offers;
}

export function cheapestCity(book: PriceBook, itemId: string): CityPrice | null {
  const offers = sellOffers(book, itemId);
  if (offers.length === 0) {
    return null;
  }
  return offers.reduce((best, offer) => (offer.price < best.price ? offer : best));
}

export function bestSellCity(book: PriceBook, itemId: string): CityPrice | null {
  const offers = sellOffers(book, itemId);
  if (offers.length === 0) {
    return null;
  }
  return offers.reduce((best, offer) => (offer.price > best.price ? offer : best));
}

/**
 * Compra instantânea no menor sell order e venda por sell order no maior
 * sell_price_min. Transporte não entra. Ações sem preço ficam de fora.
 */
export function quoteActions(
  actions: readonly CraftAction[],
  prices: PriceBook,
  volumes: VolumeBook,
  options: QuoteOptions,
): QuoteBatch {
  const economy = options.economy ?? DEFAULT_ECONOMY;
  const kind = options.kind ?? "all";
  const considered = actions.filter((action) => kind === "all" || action.kind === kind);
  const quotes: CraftQuote[] = [];

  for (const action of considered) {
    const sell = bestSellCity(prices, action.outputItemId);
    if (!sell) {
      continue;
    }
    const materialQuotes: MaterialQuote[] = [];
    let complete = true;
    for (const material of action.materials) {
      const buy = cheapestCity(prices, material.itemId);
      if (!buy) {
        complete = false;
        break;
      }
      materialQuotes.push({
        itemId: material.itemId,
        name: material.name,
        count: material.count,
        returnable: material.returnable,
        effectiveCount: material.count,
        city: buy.city,
        unitPrice: buy.price,
        lineCost: 0,
      });
    }
    if (!complete) {
      continue;
    }

    const specializationApplied = citySpecializes(options.city, action.category, action.bonusKind);
    const bonus = productionBonus(
      {
        specialization: specializationApplied,
        kind: action.bonusKind,
        focus: options.focus,
        dailyBonus: options.dailyBonus ?? 0,
      },
      economy,
    );
    const rrr = resourceReturnRate(bonus);
    const profit = calculateProfit({
      sellPrice: sell.price,
      premium: options.premium,
      materials: materialQuotes.map((material) => ({
        count: material.count,
        unitPrice: material.unitPrice,
        returnable: material.returnable,
      })),
      resourceReturnRate: rrr,
      itemValue: action.itemValue,
      stationRatePer100Nutrition: options.stationRatePer100Nutrition,
      recipeSilver: action.recipeSilver,
      quantity: action.amountCrafted,
      config: economy,
    });

    for (const material of materialQuotes) {
      const effective = effectiveMaterialCount(material.count, material.returnable, rrr);
      material.effectiveCount = effective;
      material.lineCost = effective * material.unitPrice;
    }

    const volume = volumes[action.outputItemId]?.[sell.city] ?? null;
    quotes.push({
      id: action.id,
      kind: action.kind,
      itemId: action.outputItemId,
      baseItemId: action.baseItemId,
      name: action.name,
      tier: action.tier,
      enchantment: action.enchantment,
      fromEnchantment: action.fromEnchantment,
      category: action.category,
      craftCity: options.city,
      specializationApplied,
      productionBonus: bonus,
      resourceReturnRate: rrr,
      focusCost: action.focusCost,
      sellCity: sell.city,
      sellPrice: sell.price,
      sellPriceDate: sell.date,
      salesTax: profit.salesTax,
      setupFee: profit.setupFee,
      netSale: profit.netSale,
      materialCost: profit.materialCost,
      stationFee: profit.stationFee,
      recipeSilver: profit.recipeSilver,
      totalCost: profit.totalCost,
      profit: profit.profit,
      margin: profit.margin,
      dailyVolume: volume ? volume.itemCount : null,
      volumeDate: volume ? volume.timestamp : null,
      materials: materialQuotes,
    });
  }

  quotes.sort((left, right) => right.profit - left.profit || (right.margin ?? 0) - (left.margin ?? 0));
  return { quotes, skipped: considered.length - quotes.length };
}

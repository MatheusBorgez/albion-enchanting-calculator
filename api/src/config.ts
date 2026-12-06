import { DEFAULT_ECONOMY, type EconomyConfig } from "@albion/core";

export type CacheDriver = "memory" | "redis" | "firestore";

export interface AppConfig {
  port: number;
  driver: CacheDriver;
  redisUrl: string;
  cacheTtlSeconds: number;
  firestoreCollection: string;
  firestoreProjectId: string | undefined;
  aodpTimeoutMs: number;
  defaultStationFee: number;
  economy: EconomyConfig;
  rateLimitWindowMs: number;
  rateLimitMax: number;
}

function numberFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`${name} precisa ser numérico`);
  }
  return value;
}

function rateFromEnv(name: string, fallback: number): number {
  const value = numberFromEnv(name, fallback);
  if (value < 0 || value > 1) {
    throw new Error(`${name} precisa estar entre 0 e 1`);
  }
  return value;
}

export function economyFromEnv(): EconomyConfig {
  return {
    salesTaxPremium: rateFromEnv("SALES_TAX_PREMIUM", DEFAULT_ECONOMY.salesTaxPremium),
    salesTaxNonPremium: rateFromEnv("SALES_TAX_NON_PREMIUM", DEFAULT_ECONOMY.salesTaxNonPremium),
    sellOrderSetupFee: rateFromEnv("SELL_ORDER_SETUP_FEE", DEFAULT_ECONOMY.sellOrderSetupFee),
    nutritionPerItemValue: numberFromEnv(
      "NUTRITION_PER_ITEM_VALUE",
      DEFAULT_ECONOMY.nutritionPerItemValue,
    ),
    royalCityBaseBonus: numberFromEnv("CITY_BASE_BONUS", DEFAULT_ECONOMY.royalCityBaseBonus),
    craftingSpecializationBonus: numberFromEnv(
      "CRAFT_SPEC_BONUS",
      DEFAULT_ECONOMY.craftingSpecializationBonus,
    ),
    refiningSpecializationBonus: numberFromEnv(
      "REFINE_SPEC_BONUS",
      DEFAULT_ECONOMY.refiningSpecializationBonus,
    ),
    focusBonus: numberFromEnv("FOCUS_BONUS", DEFAULT_ECONOMY.focusBonus),
  };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const driver = env.CACHE_DRIVER ?? "memory";
  if (driver !== "memory" && driver !== "redis" && driver !== "firestore") {
    throw new Error(`CACHE_DRIVER inválido: ${driver}. Use memory, redis ou firestore.`);
  }
  return {
    port: numberFromEnv("PORT", 8080),
    driver,
    redisUrl: env.REDIS_URL ?? "redis://127.0.0.1:6379",
    cacheTtlSeconds: numberFromEnv("CACHE_TTL_SECONDS", 300),
    firestoreCollection: env.FIRESTORE_COLLECTION ?? "market_prices",
    firestoreProjectId: env.GOOGLE_CLOUD_PROJECT || env.GCLOUD_PROJECT || undefined,
    aodpTimeoutMs: numberFromEnv("AODP_TIMEOUT_MS", 15_000),
    defaultStationFee: numberFromEnv("DEFAULT_STATION_FEE", 500),
    economy: economyFromEnv(),
    rateLimitWindowMs: numberFromEnv("RATE_LIMIT_WINDOW_MS", 60_000),
    rateLimitMax: numberFromEnv("RATE_LIMIT_MAX", 60),
  };
}

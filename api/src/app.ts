import express, { type Express, type NextFunction, type Request, type Response } from "express";
import {
  CATALOG_SOURCE,
  CITIES,
  DEFAULT_ECONOMY,
  REGIONS,
  isAllowedPriceItemId,
  listCraftActions,
  listOutputItems,
  parseCity,
  quoteActions,
  regionById,
  type EconomyConfig,
  type RegionId,
} from "@albion/core";
import { HttpError, UpstreamError } from "./errors.js";
import { rowsToPriceBook, rowsToVolumeBook } from "./market/map.js";
import type { MarketClient } from "./market/types.js";
import {
  corsMiddleware,
  rateLimit,
  rejectOversizedRequest,
  resolveCorsOrigins,
  securityHeaders,
  type RateLimitOptions,
} from "./security.js";

export interface AppDependencies {
  market: MarketClient;
  economy?: EconomyConfig;
  defaultStationFee?: number;
  corsOrigins?: readonly string[];
  rateLimit?: RateLimitOptions;
}

export function createApp(deps: AppDependencies): Express {
  const economy = deps.economy ?? DEFAULT_ECONOMY;
  const defaultStationFee = deps.defaultStationFee ?? 500;
  const corsOrigins = deps.corsOrigins ?? resolveCorsOrigins(process.env);
  const limit = deps.rateLimit ?? { windowMs: 60_000, max: 60 };
  const app = express();
  app.disable("x-powered-by");
  // Cloud Run acrescenta um hop no X-Forwarded-For. Confiar em mais do que
  // esse hop deixaria o cliente escolher o IP do limite.
  app.set("trust proxy", 1);
  app.use(securityHeaders);
  app.use(rejectOversizedRequest);
  app.use(rateLimit(limit));
  app.use(corsMiddleware(corsOrigins));
  app.use(express.json({ limit: "16kb" }));
  app.use(express.urlencoded({ extended: false, limit: "16kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/meta", (_req, res) => {
    res.json({
      economy,
      defaultStationFee,
      cities: CITIES,
      regions: REGIONS.map(({ id, label }) => ({ id, label })),
      catalog: CATALOG_SOURCE,
      assumptions: [
        "Compra instantânea pelo menor sell order de cada material. Não há taxa de buy order.",
        "Venda por sell order no maior sell_price_min entre as cidades. Entram a taxa de criação e o imposto.",
        "Transporte entre cidades não entra no custo.",
        "Foco só altera o retorno de recursos. Ele não é convertido em prata.",
        "Encantar consome o item e as runas, almas ou relíquias por inteiro e não gasta foco.",
        "A taxa da estação usa o item value do produto e a prata por 100 de nutrição informada.",
      ],
    });
  });

  app.get("/api/items", (_req, res) => {
    res.json({ items: listOutputItems() });
  });

  app.get("/api/prices", async (req, res, next) => {
    try {
      const region = readRegion(req.query.region);
      const quality = readQuality(req.query.quality);
      const itemIds = readItemIds(req.query.items ?? req.query.item);
      const rows = await deps.market.getPrices(region, itemIds, quality);
      const book = rowsToPriceBook(rows);
      res.json({
        region,
        quality,
        items: itemIds.map((itemId) => {
          const cities = CITIES.map((city) => {
            const priced = book[itemId]?.[city.id];
            return {
              city: city.id,
              label: city.label,
              sellPriceMin: priced?.sellPriceMin ?? 0,
              sellPriceMinDate: priced?.sellPriceMinDate ?? null,
              buyPriceMax: priced?.buyPriceMax ?? 0,
              buyPriceMaxDate: priced?.buyPriceMaxDate ?? null,
            };
          }).filter((city) => city.sellPriceMin > 0 || city.buyPriceMax > 0);
          const best = cities.reduce<(typeof cities)[number] | null>((winner, city) => {
            if (city.sellPriceMin <= 0) {
              return winner;
            }
            if (!winner || city.sellPriceMin > winner.sellPriceMin) {
              return city;
            }
            return winner;
          }, null);
          return {
            itemId,
            cities,
            bestSellCity: best?.city ?? null,
            bestSellPrice: best?.sellPriceMin ?? null,
          };
        }),
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/crafts", async (req, res, next) => {
    try {
      const region = readRegion(req.query.region);
      const quality = readQuality(req.query.quality);
      const city = readCity(req.query.city);
      const premium = readBool(req.query.premium, true);
      const focus = readBool(req.query.focus, false);
      const dailyBonus = readDailyBonus(req.query.dailyBonus);
      const stationFee = readStationFee(req.query.stationFee, defaultStationFee);
      const kind = readKind(req.query.kind);
      const actions = listCraftActions().filter((action) => kind === "all" || action.kind === kind);
      const itemIds = [
        ...new Set(actions.flatMap((action) => [action.outputItemId, ...action.materials.map((material) => material.itemId)])),
      ];
      const priceRows = await deps.market.getPrices(region, itemIds, quality);
      const prices = rowsToPriceBook(priceRows);
      const preliminary = quoteActions(actions, prices, {}, {
        city,
        premium,
        focus,
        dailyBonus,
        stationRatePer100Nutrition: stationFee,
        kind,
        economy,
      });
      let volumeWarning: string | null = null;
      let volumes = {};
      const outputIds = [...new Set(preliminary.quotes.map((quote) => quote.itemId))];
      if (outputIds.length > 0) {
        try {
          const history = await deps.market.getHistory(region, outputIds, quality);
          volumes = rowsToVolumeBook(history);
        } catch (error) {
          console.error(error);
          volumeWarning = "Volume diário indisponível.";
        }
      }
      const ranked = quoteActions(actions, prices, volumes, {
        city,
        premium,
        focus,
        dailyBonus,
        stationRatePer100Nutrition: stationFee,
        kind,
        economy,
      });
      res.json({
        filters: { region, quality, city, premium, focus, dailyBonus, stationFee, kind },
        economy,
        count: ranked.quotes.length,
        skipped: ranked.skipped,
        volumeWarning,
        results: ranked.quotes,
      });
    } catch (error) {
      next(error);
    }
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error(error);
    if (error instanceof UpstreamError) {
      res.status(502).json({ error: "Mercado indisponível." });
      return;
    }
    if (httpStatus(error) === 413) {
      res.status(413).json({ error: "Pedido grande demais." });
      return;
    }
    res.status(500).json({ error: "Erro interno." });
  });

  return app;
}

function readRegion(value: unknown): RegionId {
  const raw = typeof value === "string" && value.length > 0 ? value : "west";
  const aliases: Record<string, RegionId> = {
    west: "west",
    americas: "west",
    america: "west",
    europe: "europe",
    eu: "europe",
    east: "east",
    asia: "east",
  };
  const region = aliases[raw.toLowerCase()];
  if (!region || !regionById(region)) {
    throw new HttpError(400, "Região inválida. Use west, europe ou east.");
  }
  return region;
}

function readQuality(value: unknown): number {
  if (value === undefined || value === "") {
    return 1;
  }
  const quality = Number(value);
  if (!Number.isInteger(quality) || quality < 1 || quality > 5) {
    throw new HttpError(400, "Qualidade inválida. Use um inteiro de 1 a 5.");
  }
  return quality;
}

function readCity(value: unknown): ReturnType<typeof parseCity> & string {
  if (typeof value !== "string" || value.length === 0) {
    throw new HttpError(400, "Informe a cidade de craft no parâmetro city.");
  }
  const city = parseCity(value);
  if (!city) {
    throw new HttpError(400, "Cidade inválida.");
  }
  return city;
}

function readBool(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === "") {
    return fallback;
  }
  const raw = String(value).toLowerCase();
  if (raw === "true" || raw === "1") {
    return true;
  }
  if (raw === "false" || raw === "0") {
    return false;
  }
  throw new HttpError(400, "Use true ou false.");
}

function readDailyBonus(value: unknown): number {
  if (value === undefined || value === "") {
    return 0;
  }
  const bonus = Number(value);
  if (bonus !== 0 && bonus !== 10 && bonus !== 20) {
    throw new HttpError(400, "Bônus diário inválido. Use 0, 10 ou 20.");
  }
  return bonus;
}

function readStationFee(value: unknown, fallback: number): number {
  if (value === undefined || value === "") {
    return fallback;
  }
  const fee = Number(value);
  if (!Number.isFinite(fee) || fee < 0 || fee > 100_000) {
    throw new HttpError(400, "Taxa da estação inválida.");
  }
  return fee;
}

function readKind(value: unknown): "craft" | "enchant" | "all" {
  if (value === undefined || value === "" || value === "all") {
    return "all";
  }
  if (value === "craft" || value === "enchant") {
    return value;
  }
  throw new HttpError(400, "Tipo inválido. Use craft, enchant ou all.");
}

const ITEM_ID = /^[A-Za-z0-9_]+(?:@[1-4])?$/;

function readItemIds(value: unknown): string[] {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new HttpError(400, "Informe items com um ou mais ids separados por vírgula.");
  }
  if (value.length > 2000) {
    throw new HttpError(400, "Lista de itens grande demais.");
  }
  const itemIds = [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))];
  if (itemIds.length === 0 || itemIds.length > 20) {
    throw new HttpError(400, "Consulte de 1 a 20 itens por vez.");
  }
  for (const itemId of itemIds) {
    if (!ITEM_ID.test(itemId) || !isAllowedPriceItemId(itemId)) {
      throw new HttpError(400, "Id de item fora do catálogo.");
    }
  }
  return itemIds;
}

function httpStatus(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status: unknown }).status;
    if (typeof status === "number") {
      return status;
    }
  }
  return undefined;
}

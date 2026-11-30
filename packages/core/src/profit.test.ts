import { describe, expect, it } from "vitest";
import { listCraftActions } from "./catalog.js";
import { citySpecializes } from "./cities.js";
import { calculateProfit } from "./profit.js";
import { bestSellCity, cheapestCity, quoteActions, type PriceBook } from "./quote.js";
import type { CraftAction } from "./catalog.js";

function action(partial: Partial<CraftAction> & Pick<CraftAction, "id" | "kind" | "outputItemId">): CraftAction {
  return {
    baseItemId: "T4_BAG",
    name: { en: "Adept's Bag", pt: "Bolsa do Adepto" },
    tier: 4,
    enchantment: partial.kind === "enchant" ? 1 : 0,
    fromEnchantment: partial.kind === "enchant" ? 0 : null,
    category: "bag",
    bonusKind: "craft",
    focusCost: 0,
    amountCrafted: 1,
    recipeSilver: 0,
    itemValue: 256,
    materials: [],
    ...partial,
  };
}

describe("catálogo extraído do dump", () => {
  it("deriva o item value da broadsword T4 como 16*16 + 8*16", () => {
    const sword = listCraftActions().find((entry) => entry.id === "craft:T4_MAIN_SWORD");
    expect(sword?.itemValue).toBe(384);
    expect(sword?.materials.map((material) => [material.gameId, material.count])).toEqual([
      ["T4_METALBAR", 16],
      ["T4_LEATHER", 8],
    ]);
  });

  it("usa as quantidades de runa, alma e relíquia do dump", () => {
    const byId = new Map(listCraftActions().map((entry) => [entry.id, entry]));
    const runeCount = (id: string) =>
      byId.get(id)?.materials.find((material) => material.gameId.endsWith("RUNE"))?.count;
    expect(runeCount("enchant:T4_2H_BOW@1")).toBe(384);
    expect(runeCount("enchant:T4_MAIN_SWORD@1")).toBe(288);
    expect(runeCount("enchant:T4_BAG@1")).toBe(192);
    expect(runeCount("enchant:T4_CAPE@1")).toBe(96);
    expect(byId.get("enchant:T4_BAG@1")?.focusCost).toBe(0);
    expect(byId.get("craft:T4_BAG")?.focusCost).toBe(858);
  });
});

describe("lucro", () => {
  it("reduz só os materiais retornáveis pelo RRR", () => {
    const rrr = 18 / 118;
    const result = calculateProfit({
      sellPrice: 10_000,
      premium: true,
      resourceReturnRate: rrr,
      itemValue: 256,
      stationRatePer100Nutrition: 0,
      materials: [
        { count: 8, unitPrice: 100, returnable: true },
        { count: 8, unitPrice: 100, returnable: true },
      ],
    });
    expect(result.materialCost).toBe(Math.round(1600 * (1 - rrr)));
    expect(result.netSale).toBe(10_000 - 400 - 250);
    expect(result.profit).toBe(result.netSale - result.materialCost);
    expect(result.margin).toBeCloseTo(result.profit / result.totalCost, 10);
  });

  it("não devolve o item nem as runas no encantamento", () => {
    const result = calculateProfit({
      sellPrice: 20_000,
      premium: false,
      resourceReturnRate: 92 / 192,
      itemValue: 512,
      stationRatePer100Nutrition: 500,
      materials: [
        { count: 1, unitPrice: 5_000, returnable: false },
        { count: 192, unitPrice: 10, returnable: false },
      ],
    });
    expect(result.materialCost).toBe(5_000 + 1_920);
    expect(result.stationFee).toBe(Math.round(512 * 0.1125 * 5));
    expect(result.salesTax).toBe(1_600);
    expect(result.setupFee).toBe(500);
  });
});

describe("especialidade da cidade", () => {
  it("aplica o bônus só na categoria da cidade", () => {
    expect(citySpecializes("brecilien", "bag", "craft")).toBe(true);
    expect(citySpecializes("martlock", "bag", "craft")).toBe(false);
    expect(citySpecializes("lymhurst", "bow", "craft")).toBe(true);
    expect(citySpecializes("thetford", "ore", "refine")).toBe(true);
    expect(citySpecializes("caerleon", "ore", "refine")).toBe(false);
  });
});

describe("cotação", () => {
  const prices: PriceBook = {
    T4_BAG: {
      caerleon: { sellPriceMin: 8_000, sellPriceMinDate: "2026-11-30T00:00:00", buyPriceMax: 1, buyPriceMaxDate: null },
      martlock: { sellPriceMin: 3_000, sellPriceMinDate: "2026-11-30T00:00:00", buyPriceMax: 1, buyPriceMaxDate: null },
      thetford: { sellPriceMin: 0, sellPriceMinDate: null, buyPriceMax: 0, buyPriceMaxDate: null },
    },
    "T4_BAG@1": {
      fortSterling: { sellPriceMin: 12_000, sellPriceMinDate: "2026-11-30T01:00:00", buyPriceMax: 2, buyPriceMaxDate: null },
    },
    T4_CLOTH: {
      thetford: { sellPriceMin: 40, sellPriceMinDate: null, buyPriceMax: 0, buyPriceMaxDate: null },
      martlock: { sellPriceMin: 90, sellPriceMinDate: null, buyPriceMax: 0, buyPriceMaxDate: null },
    },
    T4_LEATHER: {
      bridgewatch: { sellPriceMin: 50, sellPriceMinDate: null, buyPriceMax: 0, buyPriceMaxDate: null },
    },
    T4_RUNE: {
      lymhurst: { sellPriceMin: 8, sellPriceMinDate: null, buyPriceMax: 0, buyPriceMaxDate: null },
    },
  };

  it("escolhe a cidade mais barata para comprar e a mais cara para vender", () => {
    expect(cheapestCity(prices, "T4_CLOTH")?.city).toBe("thetford");
    expect(bestSellCity(prices, "T4_BAG")?.city).toBe("caerleon");
    expect(bestSellCity(prices, "T4_BAG")?.price).toBe(8_000);
  });

  it("ranqueia por lucro e muda o RRR com cidade e foco", () => {
    const craft = action({
      id: "craft:T4_BAG",
      kind: "craft",
      outputItemId: "T4_BAG",
      itemValue: 256,
      focusCost: 858,
      materials: [
        { itemId: "T4_CLOTH", gameId: "T4_CLOTH", name: { en: "Fine Cloth", pt: "Tecido Fino" }, count: 8, returnable: true, itemValue: 16 },
        { itemId: "T4_LEATHER", gameId: "T4_LEATHER", name: { en: "Worked Leather", pt: "Couro Trabalhado" }, count: 8, returnable: true, itemValue: 16 },
      ],
    });
    const enchant = action({
      id: "enchant:T4_BAG@1",
      kind: "enchant",
      outputItemId: "T4_BAG@1",
      enchantment: 1,
      fromEnchantment: 0,
      materials: [
        { itemId: "T4_BAG", gameId: "T4_BAG", name: { en: "Adept's Bag", pt: "Bolsa do Adepto" }, count: 1, returnable: false, itemValue: null },
        { itemId: "T4_RUNE", gameId: "T4_RUNE", name: { en: "Adept's Rune", pt: "Runa do Adepto" }, count: 192, returnable: false, itemValue: 1 },
      ],
    });
    const volumes = {
      T4_BAG: { caerleon: { itemCount: 120, timestamp: "2026-11-30T00:00:00" } },
      "T4_BAG@1": { fortSterling: { itemCount: 15, timestamp: "2026-11-30T00:00:00" } },
    };

    const withoutFocus = quoteActions([craft, enchant], prices, volumes, {
      city: "martlock",
      premium: true,
      focus: false,
      stationRatePer100Nutrition: 500,
    });
    expect(withoutFocus.skipped).toBe(0);
    expect(withoutFocus.quotes.map((quote) => quote.id)).toEqual(["craft:T4_BAG", "enchant:T4_BAG@1"]);
    const crafted = withoutFocus.quotes[0];
    expect(crafted?.sellCity).toBe("caerleon");
    expect(crafted?.specializationApplied).toBe(false);
    expect(crafted?.productionBonus).toBe(18);
    expect(crafted?.resourceReturnRate).toBeCloseTo(18 / 118, 10);
    expect(crafted?.materials.find((material) => material.itemId === "T4_CLOTH")?.city).toBe("thetford");
    expect(crafted?.dailyVolume).toBe(120);
    const enchanted = withoutFocus.quotes[1];
    expect(enchanted?.materialCost).toBe(3_000 + 192 * 8);
    expect(enchanted?.dailyVolume).toBe(15);

    const withFocus = quoteActions([craft], prices, {}, {
      city: "brecilien",
      premium: true,
      focus: true,
      dailyBonus: 0,
      stationRatePer100Nutrition: 500,
    });
    expect(withFocus.quotes[0]?.specializationApplied).toBe(true);
    expect(withFocus.quotes[0]?.productionBonus).toBe(92);
    expect(withFocus.quotes[0]?.profit).toBeGreaterThan(crafted?.profit ?? 0);
  });

  it("pula a ação quando falta preço", () => {
    const lonely = action({
      id: "craft:missing",
      kind: "craft",
      outputItemId: "T8_MISSING",
      materials: [],
    });
    const batch = quoteActions([lonely], prices, {}, {
      city: "caerleon",
      premium: false,
      focus: false,
      stationRatePer100Nutrition: 0,
    });
    expect(batch.quotes).toHaveLength(0);
    expect(batch.skipped).toBe(1);
  });
});

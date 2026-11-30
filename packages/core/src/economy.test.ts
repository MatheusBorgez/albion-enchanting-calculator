import { describe, expect, it } from "vitest";
import {
  netSale,
  productionBonus,
  resourceReturnRate,
  salesTax,
  sellOrderFee,
  stationUsageFee,
} from "./economy.js";

describe("taxas de mercado", () => {
  it("reproduz o exemplo da wiki para uma venda de 100000", () => {
    // Marketplace: setup 2,5% e imposto 4% / 8%.
    expect(sellOrderFee(100_000)).toBe(2_500);
    expect(salesTax(100_000, true)).toBe(4_000);
    expect(salesTax(100_000, false)).toBe(8_000);
    expect(netSale(100_000, true)).toBe(93_500);
    expect(netSale(100_000, false)).toBe(89_500);
  });

  it("arredonda imposto e taxa de criação para cima", () => {
    expect(sellOrderFee(1001)).toBe(26);
    expect(salesTax(1001, true)).toBe(41);
    expect(salesTax(1001, false)).toBe(81);
  });
});

describe("resource return rate", () => {
  it("converte o bônus somado pela fórmula da wiki", () => {
    expect(resourceReturnRate(18)).toBeCloseTo(18 / 118, 10);
    expect(resourceReturnRate(33)).toBeCloseTo(33 / 133, 10);
    expect(resourceReturnRate(92)).toBeCloseTo(92 / 192, 10);
    expect(resourceReturnRate(0)).toBe(0);
  });

  it("soma base, especialidade, foco e bônus diário antes de converter", () => {
    expect(
      productionBonus({ specialization: false, kind: "craft", focus: false }),
    ).toBe(18);
    expect(
      productionBonus({ specialization: true, kind: "craft", focus: false }),
    ).toBe(33);
    expect(
      productionBonus({ specialization: true, kind: "craft", focus: true }),
    ).toBe(92);
    expect(
      productionBonus({
        specialization: true,
        kind: "refine",
        focus: true,
        dailyBonus: 10,
      }),
    ).toBe(18 + 40 + 59 + 10);
    expect(
      resourceReturnRate(
        productionBonus({ specialization: true, kind: "craft", focus: true }),
      ),
    ).toBeCloseTo(0.4791666667, 8);
  });
});

describe("taxa da estação", () => {
  it("cobra nutrição * taxa / 100 e arredonda para o inteiro mais próximo", () => {
    // Broadsword T4 do artigo: item value 384, nutrição 43,2.
    expect(stationUsageFee(384, 500)).toBe(216);
    expect(stationUsageFee(384, 100)).toBe(43);
    expect(stationUsageFee(384, 1000)).toBe(432);
  });
});

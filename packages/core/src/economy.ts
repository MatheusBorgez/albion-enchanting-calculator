/**
 * Taxas de mercado e taxa de retorno de recursos (RRR).
 *
 * Imposto de venda e taxa de criação de sell order, conforme a wiki do
 * Albion Online (consultada em 2026-11-30):
 * - https://wiki.albiononline.com/wiki/Marketplace
 * - https://wiki.albiononline.com/wiki/Margin
 * A taxa de criação é 2,5% do valor da ordem, cobrada ao criá-la. Premium
 * não a reduz. O imposto de venda é 4% com Premium e 8% sem Premium, cobrado
 * do vendedor quando a venda acontece. A página Margin diz que as duas
 * cobranças são arredondadas para cima. O exemplo da wiki, uma sell order de
 * 100.000 de prata, fica em 93.500 com Premium e 89.500 sem Premium
 * (2.500 de taxa de criação + 4.000 ou 8.000 de imposto).
 *
 * Resource return rate, wiki (consultada em 2026-11-30):
 * https://wiki.albiononline.com/wiki/Resource_return_rate
 * RRR = 1 - 1 / (1 + bônus/100) = bônus / (100 + bônus).
 * Os bônus são somados antes da conversão:
 * - 18 de base em cidade real (crafting e refino)
 * - +15 na especialidade de crafting da cidade, ou +40 na de refino
 * - +59 quando se usa foco
 * - +10 ou +20 no bônus diário de produção, quando vale para o item
 * A mesma tabela está em
 * https://albionoutpost.com/guides/focus-and-resource-return-rate
 * Runas, almas, relíquias e o item que está sendo encantado não voltam.
 * Artefatos também não voltam.
 *
 * Taxa de uso da estação, patch Lands Awakened (24 nov 2021)
 * https://albiononline.com/changelog/LANDS%20AWAKENED%20UPDATE
 * e o exemplo numérico de
 * https://albionfreemarket.com/articles/view/how-crafting-station-fees-are-calculated-in-albion-online
 * (atualizado em 2026-09-19):
 * nutrição = itemValue * 0,1125 * quantidade
 * taxa = nutrição * (prata por 100 de nutrição) / 100
 * A prata final é arredondada para o inteiro mais próximo (43,2 de nutrição
 * a uma taxa de 100 vira 43). O retorno de recursos não reduz a taxa.
 * Itens T1 e T2 são isentos; o catálogo desta fatia começa no T4.
 * A taxa por 100 de nutrição é definida pelo dono do plot e entra como
 * parâmetro da calculadora.
 */

export interface EconomyConfig {
  salesTaxPremium: number;
  salesTaxNonPremium: number;
  sellOrderSetupFee: number;
  nutritionPerItemValue: number;
  royalCityBaseBonus: number;
  craftingSpecializationBonus: number;
  refiningSpecializationBonus: number;
  focusBonus: number;
}

export const DEFAULT_ECONOMY: EconomyConfig = {
  salesTaxPremium: 0.04,
  salesTaxNonPremium: 0.08,
  sellOrderSetupFee: 0.025,
  nutritionPerItemValue: 0.1125,
  royalCityBaseBonus: 18,
  craftingSpecializationBonus: 15,
  refiningSpecializationBonus: 40,
  focusBonus: 59,
};

/** Ceil, but collapse binary-float dust onto an exact integer first. */
export function roundSilverUp(value: number): number {
  const nearest = Math.round(value);
  if (Math.abs(value - nearest) < 1e-6) {
    return nearest;
  }
  return Math.ceil(value);
}

export function roundSilverNearest(value: number): number {
  return Math.round(value);
}

export function salesTax(
  sellPrice: number,
  premium: boolean,
  config: EconomyConfig = DEFAULT_ECONOMY,
): number {
  const rate = premium ? config.salesTaxPremium : config.salesTaxNonPremium;
  return roundSilverUp(sellPrice * rate);
}

export function sellOrderFee(
  sellPrice: number,
  config: EconomyConfig = DEFAULT_ECONOMY,
): number {
  return roundSilverUp(sellPrice * config.sellOrderSetupFee);
}

export function netSale(
  sellPrice: number,
  premium: boolean,
  config: EconomyConfig = DEFAULT_ECONOMY,
): number {
  return sellPrice - salesTax(sellPrice, premium, config) - sellOrderFee(sellPrice, config);
}

export interface ProductionBonusInput {
  specialization: boolean;
  kind: "craft" | "refine";
  focus: boolean;
  /** 0, 10 or 20. Added before the RRR conversion. */
  dailyBonus?: number;
  cityBaseBonus?: number;
}

export function productionBonus(
  input: ProductionBonusInput,
  config: EconomyConfig = DEFAULT_ECONOMY,
): number {
  let bonus = input.cityBaseBonus ?? config.royalCityBaseBonus;
  if (input.specialization) {
    bonus +=
      input.kind === "refine"
        ? config.refiningSpecializationBonus
        : config.craftingSpecializationBonus;
  }
  if (input.focus) {
    bonus += config.focusBonus;
  }
  bonus += input.dailyBonus ?? 0;
  return bonus;
}

/** RRR = bonus / (100 + bonus). A bonus of 0 returns nothing. */
export function resourceReturnRate(bonus: number): number {
  if (bonus <= 0) {
    return 0;
  }
  return bonus / (100 + bonus);
}

export function stationUsageFee(
  itemValue: number,
  stationRatePer100Nutrition: number,
  quantity = 1,
  config: EconomyConfig = DEFAULT_ECONOMY,
): number {
  const nutrition = itemValue * config.nutritionPerItemValue * quantity;
  const fee = (nutrition * stationRatePer100Nutrition) / 100;
  return roundSilverNearest(fee);
}

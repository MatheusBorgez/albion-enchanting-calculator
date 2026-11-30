import {
  type EconomyConfig,
  DEFAULT_ECONOMY,
  roundSilverNearest,
  salesTax,
  sellOrderFee,
  stationUsageFee,
} from "./economy.js";

export interface MaterialCostInput {
  count: number;
  unitPrice: number;
  returnable: boolean;
}

/** Quantidade esperada depois do retorno. Materiais não retornáveis ficam inteiros. */
export function effectiveMaterialCount(count: number, returnable: boolean, rrr: number): number {
  if (!returnable || rrr <= 0) {
    return count;
  }
  return count * (1 - rrr);
}

export function exactMaterialCost(materials: readonly MaterialCostInput[], rrr: number): number {
  return materials.reduce((sum, material) => {
    const count = effectiveMaterialCount(material.count, material.returnable, rrr);
    return sum + count * material.unitPrice;
  }, 0);
}

export interface ProfitInput {
  sellPrice: number;
  premium: boolean;
  materials: readonly MaterialCostInput[];
  resourceReturnRate: number;
  itemValue: number;
  stationRatePer100Nutrition: number;
  recipeSilver?: number;
  quantity?: number;
  config?: EconomyConfig;
}

export interface ProfitBreakdown {
  salesTax: number;
  setupFee: number;
  netSale: number;
  materialCost: number;
  stationFee: number;
  recipeSilver: number;
  totalCost: number;
  profit: number;
  /** Lucro / custo. Nulo quando o custo é zero. */
  margin: number | null;
}

/**
 * lucro = venda líquida - custo efetivo dos materiais - taxa da estação - prata da receita
 * venda líquida = preço de venda - imposto - taxa de criação da sell order
 * custo efetivo = soma(quantidade * preço * (1 - RRR)) para materiais retornáveis
 * margem = lucro / custo
 */
export function calculateProfit(input: ProfitInput): ProfitBreakdown {
  const config = input.config ?? DEFAULT_ECONOMY;
  const quantity = input.quantity ?? 1;
  const tax = salesTax(input.sellPrice, input.premium, config);
  const setupFee = sellOrderFee(input.sellPrice, config);
  const sale = input.sellPrice * quantity - tax - setupFee;
  const materialCost = roundSilverNearest(
    exactMaterialCost(input.materials, input.resourceReturnRate) * quantity,
  );
  const stationFee = stationUsageFee(
    input.itemValue,
    input.stationRatePer100Nutrition,
    quantity,
    config,
  );
  const recipeSilver = (input.recipeSilver ?? 0) * quantity;
  const totalCost = materialCost + stationFee + recipeSilver;
  const profit = sale - totalCost;
  return {
    salesTax: tax,
    setupFee,
    netSale: sale,
    materialCost,
    stationFee,
    recipeSilver,
    totalCost,
    profit,
    margin: totalCost > 0 ? profit / totalCost : null,
  };
}

import catalogJson from "./data/catalog.json" with { type: "json" };
import { equipmentMarketId, marketItemId } from "./items.js";

/**
 * Receitas, custos de foco, requisitos da Artifact Foundry, item value e
 * nomes EN/PT-BR. Extraídos em 2026-11-30 de
 * https://github.com/ao-data/ao-bin-dumps/blob/master/items.json
 * e formatted/items.json. Atualize com scripts/extract-catalog.py.
 *
 * O item value de equipamento não vem num atributo próprio: é a soma do
 * item value dos materiais da receita de craft daquele encantamento
 * (exemplo público da broadsword T4: 16*16 + 8*16 = 384).
 * Runas, almas e relíquias T5 não têm @itemvalue no dump; elas só entram
 * como material de encantamento, que não compõe o item value da taxa.
 */

export interface LocalizedName {
  en: string;
  pt: string;
}

interface CatalogMaterial {
  name: LocalizedName;
  itemValue: number | null;
}

interface CatalogResource {
  id: string;
  count: number;
}

interface CatalogVariant {
  enchantment: number;
  focus: number;
  amountCrafted: number;
  silver: number;
  resources: CatalogResource[];
  upgrade: CatalogResource | null;
}

interface CatalogRecipe {
  id: string;
  tier: number;
  category: string;
  slot: string;
  name: LocalizedName;
  variants: CatalogVariant[];
}

export interface ActionMaterial {
  itemId: string;
  gameId: string;
  name: LocalizedName;
  count: number;
  returnable: boolean;
  itemValue: number | null;
}

export interface CraftAction {
  id: string;
  kind: "craft" | "enchant";
  outputItemId: string;
  baseItemId: string;
  name: LocalizedName;
  tier: number;
  enchantment: number;
  fromEnchantment: number | null;
  category: string;
  bonusKind: "craft" | "refine";
  focusCost: number;
  amountCrafted: number;
  recipeSilver: number;
  /** Item value do produto, usado na taxa da estação. */
  itemValue: number;
  materials: ActionMaterial[];
}

const materials = catalogJson.materials as Record<string, CatalogMaterial>;
const recipes = catalogJson.recipes as CatalogRecipe[];

function materialRecord(gameId: string): CatalogMaterial {
  const material = materials[gameId];
  if (!material) {
    throw new Error(`Material ausente no catálogo: ${gameId}`);
  }
  return material;
}

function itemValueOf(gameId: string): number {
  const value = materialRecord(gameId).itemValue;
  if (value == null) {
    throw new Error(`Item value ausente no dump para ${gameId}`);
  }
  return value;
}

function toMaterial(gameId: string, count: number, returnable: boolean): ActionMaterial {
  const material = materialRecord(gameId);
  return {
    itemId: marketItemId(gameId),
    gameId,
    name: material.name,
    count,
    returnable,
    itemValue: material.itemValue,
  };
}

function derivedItemValue(resources: CatalogResource[], amountCrafted: number): number {
  const total = resources.reduce((sum, resource) => sum + resource.count * itemValueOf(resource.id), 0);
  return total / amountCrafted;
}

function buildActions(): CraftAction[] {
  const actions: CraftAction[] = [];
  for (const recipe of recipes) {
    for (const variant of recipe.variants) {
      const outputItemId = equipmentMarketId(recipe.id, variant.enchantment);
      const itemValue = derivedItemValue(variant.resources, variant.amountCrafted);
      const craftMaterials = variant.resources.map((resource) =>
        toMaterial(resource.id, resource.count, true),
      );
      actions.push({
        id: `craft:${outputItemId}`,
        kind: "craft",
        outputItemId,
        baseItemId: recipe.id,
        name: recipe.name,
        tier: recipe.tier,
        enchantment: variant.enchantment,
        fromEnchantment: null,
        category: recipe.category,
        bonusKind: "craft",
        focusCost: variant.focus,
        amountCrafted: variant.amountCrafted,
        recipeSilver: variant.silver,
        itemValue,
        materials: craftMaterials,
      });

      if (!variant.upgrade || variant.enchantment <= 0) {
        continue;
      }
      const fromEnchantment = variant.enchantment - 1;
      const inputId = equipmentMarketId(recipe.id, fromEnchantment);
      actions.push({
        id: `enchant:${outputItemId}`,
        kind: "enchant",
        outputItemId,
        baseItemId: recipe.id,
        name: recipe.name,
        tier: recipe.tier,
        enchantment: variant.enchantment,
        fromEnchantment,
        category: recipe.category,
        bonusKind: "craft",
        // A Artifact Foundry não gasta foco. O número de foco do dump
        // pertence à receita de craft daquele encantamento, não ao upgrade.
        focusCost: 0,
        amountCrafted: 1,
        recipeSilver: 0,
        itemValue,
        materials: [
          {
            itemId: inputId,
            gameId: inputId,
            name: recipe.name,
            count: 1,
            returnable: false,
            itemValue: null,
          },
          toMaterial(variant.upgrade.id, variant.upgrade.count, false),
        ],
      });
    }
  }
  return actions;
}

export const CRAFT_ACTIONS: readonly CraftAction[] = buildActions();

export function listCraftActions(): readonly CraftAction[] {
  return CRAFT_ACTIONS;
}

export interface CatalogItemOption {
  itemId: string;
  baseItemId: string;
  name: LocalizedName;
  tier: number;
  enchantment: number;
}

/** Um registro por item de saída (encantamentos 0 a 3) para a consulta de preço. */
export function listOutputItems(): CatalogItemOption[] {
  const seen = new Set<string>();
  const options: CatalogItemOption[] = [];
  for (const action of CRAFT_ACTIONS) {
    if (action.kind !== "craft" || seen.has(action.outputItemId)) {
      continue;
    }
    seen.add(action.outputItemId);
    options.push({
      itemId: action.outputItemId,
      baseItemId: action.baseItemId,
      name: action.name,
      tier: action.tier,
      enchantment: action.enchantment,
    });
  }
  return options;
}

const ENCHANT_LEVELS = [1, 2, 3, 4] as const;

let allowedPriceItemIds: Set<string> | undefined;

function priceItemAllowlist(): Set<string> {
  if (allowedPriceItemIds) {
    return allowedPriceItemIds;
  }
  const ids = new Set<string>();
  const enchantableBases = new Set<string>();
  for (const action of CRAFT_ACTIONS) {
    ids.add(action.outputItemId);
    if (action.enchantment > 0) {
      enchantableBases.add(action.baseItemId);
    }
    for (const material of action.materials) {
      ids.add(material.itemId);
    }
  }
  for (const baseId of enchantableBases) {
    for (const level of ENCHANT_LEVELS) {
      ids.add(`${baseId}@${level}`);
    }
  }
  allowedPriceItemIds = ids;
  return ids;
}

/**
 * Id de mercado presente no catálogo. Item que já tem encantamento no
 * catálogo também aceita o sufixo @1, @2, @3 ou @4.
 */
export function isAllowedPriceItemId(itemId: string): boolean {
  return priceItemAllowlist().has(itemId);
}

export const CATALOG_SOURCE = {
  items: catalogJson.source,
  names: catalogJson.formattedNames,
  extractedOn: catalogJson.extractedOn,
};

/**
 * Item ids da API do Albion Online Data Project.
 *
 * Equipamento encantado usa o id base mais "@nível": T4_BAG@2.
 * Documentado em https://west.albion-online-data.com/api e no guia
 * https://albionfreemarket.com/articles/view/albion-online-api-guide
 * (exemplos testados em 2026-11-29).
 *
 * Recurso refinado encantado no dump do jogo já traz o nível no UniqueName
 * (T4_CLOTH_LEVEL1, @enchantmentlevel 1). A API pede esse nome com o sufixo
 * @nível: T4_CLOTH_LEVEL1@1. O host aceita o id e o devolve no campo item_id
 * (verificado em 2026-11-30 contra west.albion-online-data.com).
 */

const LEVEL_SUFFIX = /_LEVEL(\d+)$/;

export function marketItemId(gameId: string): string {
  const match = LEVEL_SUFFIX.exec(gameId);
  if (!match) {
    return gameId;
  }
  return `${gameId}@${match[1]}`;
}

export function equipmentMarketId(baseId: string, enchantment: number): string {
  if (enchantment <= 0) {
    return baseId;
  }
  return `${baseId}@${enchantment}`;
}

export function formatSilver(value: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(
    Math.round(value),
  );
}

export function formatPercent(ratio: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(ratio);
}

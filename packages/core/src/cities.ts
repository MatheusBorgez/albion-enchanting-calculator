/**
 * Cidades usadas pela API pública do Albion Online Data Project.
 * Nomes e IDs publicados em https://west.albion-online-data.com/api
 * (consultado em 2026-11-30): Bridgewatch 2004, Brecilien 5003, Caerleon 3005,
 * Fort Sterling 4002, Lymhurst 1002, Martlock 3008, Thetford 7.
 *
 * Especialidades: wiki Resource return rate, mesma data.
 * As strings de categoria são o atributo @craftingcategory do items.json
 * em https://github.com/ao-data/ao-bin-dumps (extraído em 2026-11-30).
 * A pedra refinada usa a categoria "rock" (T4_STONEBLOCK), não "stone".
 * Luvas de guerra usam "knuckles".
 */

export const CITIES = [
  { id: "bridgewatch", apiName: "Bridgewatch", label: "Bridgewatch" },
  { id: "brecilien", apiName: "Brecilien", label: "Brecilien" },
  { id: "caerleon", apiName: "Caerleon", label: "Caerleon" },
  { id: "fortSterling", apiName: "Fort Sterling", label: "Fort Sterling" },
  { id: "lymhurst", apiName: "Lymhurst", label: "Lymhurst" },
  { id: "martlock", apiName: "Martlock", label: "Martlock" },
  { id: "thetford", apiName: "Thetford", label: "Thetford" },
] as const;

export type CityId = (typeof CITIES)[number]["id"];

export const CITY_IDS: readonly CityId[] = CITIES.map((city) => city.id);

const BY_ID = new Map(CITIES.map((city) => [city.id, city]));
const BY_API_NAME = new Map(CITIES.map((city) => [city.apiName.toLowerCase(), city]));

export function cityById(id: string): (typeof CITIES)[number] | undefined {
  return BY_ID.get(id as CityId);
}

export function cityFromApiName(apiName: string): (typeof CITIES)[number] | undefined {
  return BY_API_NAME.get(apiName.toLowerCase());
}

export function parseCity(value: string): CityId | undefined {
  return cityById(value)?.id ?? cityFromApiName(value)?.id;
}

/**
 * Hosts regionais do Albion Online Data Project.
 * https://www.albion-online-data.com/api/ e o guia testado em 2026-11-29
 * https://albionfreemarket.com/articles/view/albion-online-api-guide
 */
export const REGIONS = [
  {
    id: "west",
    host: "https://west.albion-online-data.com",
    label: "Américas (West)",
  },
  {
    id: "europe",
    host: "https://europe.albion-online-data.com",
    label: "Europa",
  },
  {
    id: "east",
    host: "https://east.albion-online-data.com",
    label: "Ásia (East)",
  },
] as const;

export type RegionId = (typeof REGIONS)[number]["id"];

export function regionById(id: string): (typeof REGIONS)[number] | undefined {
  return REGIONS.find((region) => region.id === id);
}

/** @craftingcategory values that receive the city's +15 crafting bonus. */
export const CRAFT_SPECIALIZATION: Record<CityId, readonly string[]> = {
  martlock: ["axe", "quarterstaff", "froststaff", "plate_shoes", "offhand"],
  bridgewatch: ["crossbow", "dagger", "cursestaff", "plate_armor", "cloth_shoes"],
  lymhurst: ["sword", "bow", "arcanestaff", "leather_helmet", "leather_shoes"],
  fortSterling: ["hammer", "spear", "holystaff", "plate_helmet", "cloth_armor"],
  thetford: ["mace", "naturestaff", "firestaff", "leather_armor", "cloth_helmet"],
  caerleon: ["knuckles", "shapeshifterstaff", "gatherergear", "tools", "food"],
  brecilien: ["cape", "bag", "potion"],
};

/** @craftingcategory of the refined resource that receives the +40 bonus. */
export const REFINE_SPECIALIZATION: Record<CityId, string | null> = {
  martlock: "hide",
  bridgewatch: "rock",
  lymhurst: "fiber",
  fortSterling: "wood",
  thetford: "ore",
  caerleon: null,
  brecilien: null,
};

export function citySpecializes(
  city: CityId,
  category: string,
  kind: "craft" | "refine",
): boolean {
  if (kind === "refine") {
    return REFINE_SPECIALIZATION[city] === category;
  }
  return CRAFT_SPECIALIZATION[city].includes(category);
}

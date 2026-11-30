#!/usr/bin/env python3
"""Refresh the committed recipe subset from ao-bin-dumps.

The raw dump is not committed (it is a multi-megabyte export of the game
files). Download the two inputs and rerun:

  curl -fsSL -o /tmp/items.json \\
    https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master/items.json
  curl -fsSL -o /tmp/formatted-items.json \\
    https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master/formatted/items.json
  python3 scripts/extract-catalog.py /tmp/items.json /tmp/formatted-items.json

Writes packages/core/src/data/catalog.json.
"""

from __future__ import annotations

import json
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "packages" / "core" / "src" / "data" / "catalog.json"

SUBSET = [
    "T4_BAG",
    "T5_BAG",
    "T4_CAPE",
    "T4_OFF_SHIELD",
    "T4_ARMOR_LEATHER_SET1",
    "T4_HEAD_LEATHER_SET1",
    "T4_SHOES_LEATHER_SET1",
    "T4_ARMOR_PLATE_SET1",
    "T4_HEAD_PLATE_SET1",
    "T4_SHOES_PLATE_SET1",
    "T4_ARMOR_CLOTH_SET1",
    "T4_2H_BOW",
    "T4_MAIN_SWORD",
    "T4_MAIN_AXE",
    "T4_2H_FIRESTAFF",
]


def as_list(value):
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def find_primary(data, name: str):
    for collection in ("equipmentitem", "weapon", "simpleitem"):
        nodes = data["items"].get(collection)
        if isinstance(nodes, dict):
            nodes = [nodes]
        if not isinstance(nodes, list):
            continue
        for node in nodes:
            if (
                isinstance(node, dict)
                and node.get("@uniquename") == name
                and "craftingrequirements" in node
            ):
                return node
    raise SystemExit(f"recipe not found for {name}")


def resources(crafting):
    if isinstance(crafting, list):
        crafting = crafting[0]
    mats = as_list(crafting.get("craftresource"))
    return {
        "silver": int(float(crafting.get("@silver") or 0)),
        "focus": int(float(crafting.get("@craftingfocus") or 0)),
        "amount": int(float(crafting.get("@amountcrafted") or 1)),
        "resources": [
            {"id": row["@uniquename"], "count": int(row["@count"])} for row in mats
        ],
    }


def collect_item_values(data) -> dict[str, int]:
    found: dict[str, int] = {}

    def walk(node):
        if isinstance(node, dict):
            if "@uniquename" in node and "@itemvalue" in node:
                found.setdefault(
                    node["@uniquename"], int(round(float(node["@itemvalue"])))
                )
            for child in node.values():
                walk(child)
        elif isinstance(node, list):
            for child in node:
                walk(child)

    walk(data)
    return found


def localized_names(formatted) -> dict[str, dict[str, str]]:
    names = {}
    for item in formatted:
        loc = item.get("LocalizedNames") or {}
        unique = item["UniqueName"]
        english = loc.get("EN-US") or unique
        names[unique] = {"en": english, "pt": loc.get("PT-BR") or english}
    return names


def material_name(names, game_id: str) -> dict[str, str]:
    match = re.match(r"^(.*)_LEVEL(\d+)$", game_id)
    if match:
        base, level = match.group(1), match.group(2)
        base_name = names.get(base)
        if not base_name:
            raise SystemExit(f"missing localized name for {base}")
        return {
            "en": f"{base_name['en']} .{level}",
            "pt": f"{base_name['pt']} .{level}",
        }
    if game_id not in names:
        raise SystemExit(f"missing localized name for {game_id}")
    return names[game_id]


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit(
            "usage: extract-catalog.py <items.json> <formatted/items.json>"
        )
    data = json.loads(Path(sys.argv[1]).read_text())
    formatted = json.loads(Path(sys.argv[2]).read_text())
    names = localized_names(formatted)
    item_values = collect_item_values(data)

    recipes = []
    material_ids: set[str] = set()
    for item_id in SUBSET:
        node = find_primary(data, item_id)
        base = resources(node["craftingrequirements"])
        variants = [
            {
                "enchantment": 0,
                "focus": base["focus"],
                "amountCrafted": base["amount"],
                "silver": base["silver"],
                "resources": base["resources"],
                "upgrade": None,
            }
        ]
        enchantments = as_list((node.get("enchantments") or {}).get("enchantment"))
        for enchantment in enchantments:
            level = int(enchantment["@enchantmentlevel"])
            if level > 3:
                continue
            crafted = resources(enchantment["craftingrequirements"])
            upgrades = as_list(
                (enchantment.get("upgraderequirements") or {}).get("upgraderesource")
            )
            upgrade = None
            if upgrades:
                upgrade = {
                    "id": upgrades[0]["@uniquename"],
                    "count": int(upgrades[0]["@count"]),
                }
                material_ids.add(upgrade["id"])
            for row in crafted["resources"]:
                material_ids.add(row["id"])
            variants.append(
                {
                    "enchantment": level,
                    "focus": crafted["focus"],
                    "amountCrafted": crafted["amount"],
                    "silver": crafted["silver"],
                    "resources": crafted["resources"],
                    "upgrade": upgrade,
                }
            )
        for row in base["resources"]:
            material_ids.add(row["id"])
        recipes.append(
            {
                "id": item_id,
                "tier": int(node["@tier"]),
                "category": node["@craftingcategory"],
                "slot": node.get("@slottype"),
                "name": names[item_id],
                "variants": variants,
            }
        )

    materials = {}
    for game_id in sorted(material_ids):
        materials[game_id] = {
            "name": material_name(names, game_id),
            "itemValue": item_values.get(game_id),
        }

    payload = {
        "source": "https://github.com/ao-data/ao-bin-dumps/blob/master/items.json",
        "formattedNames": "https://github.com/ao-data/ao-bin-dumps/blob/master/formatted/items.json",
        "extractedOn": date.today().isoformat(),
        "note": (
            "Subset of crafting recipes, Artifact Foundry upgrade requirements, "
            "item values and localized names extracted from ao-bin-dumps."
        ),
        "materials": materials,
        "recipes": recipes,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    print(f"wrote {OUTPUT} ({OUTPUT.stat().st_size} bytes, {len(recipes)} recipes)")


if __name__ == "__main__":
    main()

"""Project the vanilla Steam client's character creation data into the site."""

import argparse
import json
import re
from pathlib import Path
from xml.etree import ElementTree

from refresh_preview import write_preview


SKILLS = {
    "Physical": {
        "Fitness": "Fitness", "Strength": "Strength", "Sprinting": "Running",
        "Lightfoot": "Lightfooted", "Nimble": "Nimble", "Sneak": "Sneaking",
    },
    "Melee": {
        "Axe": "Axe", "Blunt": "Long Blunt", "SmallBlunt": "Short Blunt",
        "LongBlade": "Long Blade", "SmallBlade": "Short Blade", "Spear": "Spear",
        "Maintenance": "Maintenance",
    },
    "Firearms": {"Aiming": "Aiming", "Reloading": "Reloading"},
    "Crafting": {
        "Woodwork": "Carpentry", "Carving": "Carving", "Cooking": "Cooking",
        "Electricity": "Electrical", "Glassmaking": "Glassmaking", "FlintKnapping": "Knapping",
        "Masonry": "Masonry", "Blacksmith": "Blacksmithing", "Mechanics": "Mechanics",
        "Pottery": "Pottery", "Tailoring": "Tailoring", "MetalWelding": "Welding",
    },
    "Survival": {
        "Doctor": "First Aid", "Fishing": "Fishing", "PlantScavenging": "Foraging",
        "Tracking": "Tracking", "Trapping": "Trapping",
    },
    "Farming": {"Farming": "Agriculture", "Husbandry": "Animal Care", "Butchering": "Butchering"},
}


def read(path):
    return path.read_text(encoding="utf-8-sig")


def fields(block):
    return dict(re.findall(r"^\s*(\w+)[ \t]*=[ \t]*(.+?),[ \t]*$", block, re.M))


def script_rows(path, definition):
    pattern = rf"^\s*{definition}[ \t]+([^\n]+?)\s*\{{([^}}]*)\}}"
    for name, block in re.findall(pattern, read(path), re.M):
        yield name.removeprefix("base:"), fields(block)


def id_list(row, field):
    return [key.removeprefix("base:") for key in row.get(field, "").split(";") if key]


def recipe_details(grants, translations):
    knowledge_names = {
        "Basic Mechanics": "Basic Mechanics (standard vehicles)",
        "Intermediate Mechanics": "Intermediate Mechanics (commercial vehicles)",
        "Herbalist": "Recognize medicinal herbs and identify poisonous berries and mushrooms",
        "Nutritionist": "See nutrition information for all food",
    }
    recipes, knowledge, crops = [], [], []
    for grant in grants:
        if grant.endswith(" growing season"):
            crops.append(grant.removesuffix(" growing season").title())
        elif grant in knowledge_names:
            knowledge.append(knowledge_names[grant])
        else:
            recipes.append(translations[grant])
    if crops:
        knowledge.append("Growing seasons for " + ", ".join(sorted(crops)))
    return {key: values for key, values in (("recipes", recipes), ("knowledge", knowledge)) if values}


def creation_rows(media, ui, kind, recipe_names=None):
    path = media / f"scripts/generated/characters/character_{kind}s.txt"
    for key, row in script_rows(path, f"character_{kind}_definition"):
        skills = {
            skill: int(level) for skill, level in
            (pair.split("=") for pair in row.get("XPBoosts", "").split(";") if pair)
        }
        result = {"id": key, "name": ui[row["UIName"]], "cost": int(row["Cost"])}
        if skills:
            result["skills"] = skills
        if kind == "profession":
            grants = id_list(row, "GrantedTraits")
            if grants:
                result["grants"] = grants
        else:
            conflicts = id_list(row, "MutuallyExclusiveTraits")
            if conflicts:
                result["conflicts"] = conflicts
            if row["IsProfessionTrait"] == "true":
                result["free"] = True
            if row["DisabledInMultiplayer"] == "true":
                result["soloOnly"] = True
            if recipes := id_list(row, "GrantedRecipes"):
                result.update(recipe_details(recipes, recipe_names))
        yield result


def lua_tables(source, keys):
    for match in re.finditer(keys + r"[ \t]*=[ \t]*\{", source):
        depth = 1
        for end in range(match.end(), len(source)):
            if source[end] == "{":
                depth += 1
            elif source[end] == "}":
                depth -= 1
                if depth == 0:
                    yield match[1], source[match.end():end]
                    break


def foraging_bonuses(media, ig):
    # shortcut: reads the vanilla Lua tables as literals, evaluate Lua if modifiers become computed.
    source = re.sub(r"--[^\n]*", "", read(media / "lua/shared/Foraging/forageSkills.lua"))
    definitions = next(lua_tables(source, r"\b(forageSkillDefinitions)"))[1]
    category_names = {"FishBait": ig["IGUI_ScavengeUI_FishBait"]}
    result = {}
    for _, body in lua_tables(definitions, r"(?m)^[ \t]*(\w+)"):
        row = fields(body)
        if row.get("type") != '"trait"':
            continue
        trait = row["name"].strip('"').lower()
        bonuses = []
        if radius := float(row["visionBonus"]):
            unit = "tile" if abs(radius) == 1 else "tiles"
            condition = " without corrective glasses" if "doGlassesCheck" in body else ""
            bonuses.append(f"{radius:+g} {unit} to search radius{condition}".replace("-", "−"))
        for field, label in (("weatherEffect", "weather"), ("darknessEffect", "darkness")):
            if value := int(row[field]):
                bonuses.append(f"{value}% less {label} penalty")
        categories = {}
        for category, value in re.findall(r'\["(\w+)"\]\s*=\s*(-?\d+)', body):
            label = category_names.get(category) or ig[f"IGUI_SearchMode_Categories_{category}"]
            categories.setdefault(int(value), []).append(label)
        for value, labels in categories.items():
            bonuses.append(f"{value:+d}% detection range for " + ", ".join(labels))
        result[trait] = bonuses
    return result


def wardrobe_source(path, keys):
    code = re.sub(r"--[^\n]*", "", read(path))
    return {
        name: {
            sex.lower(): {
                slot: re.findall(r'"([^"]+)"', items)
                for slot, items in re.findall(r"\b(\w+)\s*=\s*\{[^{}]*?\bitems\s*=\s*\{([^{}]*)\}", body)
            }
            for sex, body in lua_tables(definition, r"\b(Female|Male)")
        }
        for name, definition in lua_tables(code, keys)
    }


def wardrobe(media, translations, occupations, traits):
    definitions = media / "lua/shared/Definitions"
    profession = wardrobe_source(
        definitions / "ClothingSelectionDefinitions.lua", r"\bClothingSelectionDefinitions\.(\w+)",
    )
    default = profession.pop("default")
    ids = {job["id"] for job in occupations}
    # The game looks up clothing by the exact profession name.
    profession = {name: slots for name, slots in profession.items() if name in ids}
    trait = wardrobe_source(
        definitions / "TraitClothingSelectionDefinitions.lua",
        r"\bTraitClothingSelectionDefinitions\[CharacterTrait\.(\w+)\]",
    )
    trait["WILDERNESS_KNOWLEDGE"] = trait["HUNTER"]
    trait = {name.lower().replace("_", ""): slots for name, slots in trait.items()}
    assert trait.keys() <= {record["id"] for record in traits}
    starter_items = {
        item for entries in [default, *profession.values(), *trait.values()]
        for gender in entries.values() for choices in gender.values() for item in choices
    }
    index = {
        "Base." + name: row for path in (media / "scripts/generated/items").glob("*.txt")
        for name, row in script_rows(path, "item")
        if name in starter_items or "Base." + name in starter_items
    }
    garments = {}
    clothing = {}
    for item in sorted(starter_items):
        full_id = item if "." in item else "Base." + item
        row = index[full_id]
        xml = media / "clothing/clothingItems" / (row["ClothingItem"] + ".xml")
        definition = ElementTree.parse(xml).getroot()
        clothing[item] = definition
        model = any(definition.findtext(key) not in (None, "", "null") for key in ("m_MaleModel", "m_FemaleModel"))
        variants = len(definition.findall("textureChoices" if model else "m_BaseTextures"))
        garment = {"name": translations[full_id], "body": row["BodyLocation"].removeprefix("base:")}
        if definition.findtext("m_AllowRandomTint") == "true":
            garment["tint"] = True
        if variants > 1:
            garment["variants"] = variants
        garments[item] = garment

    body_names = {g["body"].replace("_", ""): g["body"] for g in garments.values()}
    body_code = re.sub(r"--[^\n]*", "", read(media / "lua/shared/NPCs/BodyLocations.lua"))
    pairs = re.findall(r"setExclusive\(ItemBodyLocation\.(\w+),\s*ItemBodyLocation\.(\w+)\)", body_code)
    exclusions = {
        tuple(sorted((body_names[first], body_names[second])))
        for a, b in pairs
        if (first := a.lower().replace("_", "")) in body_names
        and (second := b.lower().replace("_", "")) in body_names
    }
    return {"default": default, "occupations": profession, "traits": trait}, garments, sorted(exclusions), clothing


def appearance(media, ig, translations, occupations, traits):
    hair = ElementTree.parse(media / "hairStyles/hairStyles.xml").getroot()
    beards = ElementTree.parse(media / "hairStyles/beardStyles.xml").getroot()
    voices = ElementTree.parse(media / "voiceStyles/voiceStyles.xml").getroot()
    options, garments, conflicts, clothing = wardrobe(media, translations, occupations, traits)
    menu = read(media / "lua/client/OptionScreens/CharacterCreationMain.lua")
    palette = re.search(r"self\.skinColors = \{(.*?)\}\s*\n", menu, re.S)[1]
    skin = [
        [float(r), float(g), float(b)] for r, g, b in
        re.findall(r"\{r=([\d.]+),g=([\d.]+),b=([\d.]+)\}", palette)
    ]
    creation = read(media / "lua/shared/NPCs/MainCreationMethods.lua")
    hair_colors = [
        [int(r), int(g), int(b)] for r, g, b in
        re.findall(r"addHairColor\(ColorInfo\.new\((\d+)/255,\s*(\d+)/255,\s*(\d+)/255,", creation)
    ]
    def style_rows(nodes, prefix):
        return [
            {"id": key, "name": ig.get(f"IGUI_{prefix}_{key}", key)}
            for node in nodes if node.findtext("noChoose") != "true"
            and (key := node.findtext("name"))
        ]

    return {
        "skin": skin, "hairColors": hair_colors,
        "hair": {sex: style_rows(hair.findall(sex), "Hair") for sex in ("female", "male")},
        "beards": [{"id": "", "name": "None"}, *style_rows(beards.findall("style"), "Beard")],
        "voices": style_rows(voices.findall("style"), "Voice"),
        "wardrobe": options, "garments": garments, "exclusions": conflicts,
    }, clothing


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("install", type=Path)
    parser.add_argument("--version", required=True)
    parser.add_argument("--steam-build", required=True)
    args = parser.parse_args()
    media = args.install / "media"
    english = media / "lua/shared/Translate/EN"
    ui, ig, items = (json.loads(read(english / f"{file}.json")) for file in ("UI", "IG_UI", "ItemName"))
    recipes = json.loads(read(english / "Recipes.json"))
    recipes["Dome_Kiln"] = ig["IGUI_CraftingWindow_DomeKiln"]
    jobs = list(creation_rows(media, ui, "profession"))
    traits = list(creation_rows(media, ui, "trait", recipes))
    foraging = foraging_bonuses(media, ig)
    for trait in traits:
        if bonuses := foraging.pop(trait["id"], []):
            trait["foraging"] = bonuses
    assert not foraging, foraging.keys()
    skills = [
        {"id": key, "name": name, "group": group}
        for group, rows in SKILLS.items() for key, name in rows.items()
    ]
    skill_ids = {record["id"] for record in skills}
    trait_ids = {record["id"] for record in traits}
    assert all(record.get("skills", {}).keys() <= skill_ids for record in jobs + traits)
    assert all(set(record.get("grants", [])) <= trait_ids for record in jobs)
    assert all(set(record.get("conflicts", [])) <= trait_ids for record in traits)
    look, clothing = appearance(media, ig, items, jobs, traits)
    assert len(look["skin"]) == 5 and look["hairColors"]

    def json_text(data):
        return json.dumps(data, ensure_ascii=False)

    output = "// Game facts generated by scripts/refresh_data.py. See docs/game-data.md.\n"
    output += f"export const gameVersion = {json_text(args.version)};\n"
    output += f"export const steamBuild = {json_text(args.steam_build)};\n"
    for name, records in (("skills", skills), ("occupations", jobs), ("traits", traits)):
        output += f"\nexport const {name} = [\n"
        output += "".join(f"  {json_text(row)},\n" for row in records)
        output += "];\n"
    output += "\nexport const appearanceCatalog = {\n"
    for name, value in look.items():
        if isinstance(value, dict):
            output += f"  {name}: {{\n"
            output += "".join(f"    {json_text(key)}: {json_text(row)},\n" for key, row in value.items())
            output += "  },\n"
        else:
            output += f"  {name}: {json_text(value)},\n"
    output += "};\n"
    target = Path(__file__).resolve().parents[1] / "site/catalog.mjs"
    target.parent.mkdir(exist_ok=True)
    write_preview(media, target.parent, look, clothing)
    target.write_text(output, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()

import { appearanceCatalog, occupations, skills, traits } from "./catalog.mjs";
import { mods } from "./mods.mjs";

const vanillaCatalog = {
  occupations: new Map(occupations.map(job => [job.id, job])),
  traits: new Map(traits.map(trait => [trait.id, trait])),
};
export const skillById = new Map(skills.map(skill => [skill.id, skill]));
export const sleepTraits = new Set(["insomniac", "needslesssleep", "needsmoresleep"]);
export const defaultRules = Object.freeze({ freePoints: 0, penalty: 1, sleepAllowed: false, sleepNeeded: false });
export const defaultTint = "#575d45";

const defaultOccupation = "unemployed";
const { hair, hairColors, skin, voices, beards, garments, wardrobe, exclusions } = appearanceCatalog;
const excludedBodies = new Set(exclusions.map(pair => pair.join("|")));

export function characterCatalog(character) {
  if (!character.mods?.length) return vanillaCatalog;
  const catalog = {
    occupations: new Map(vanillaCatalog.occupations),
    traits: new Map(vanillaCatalog.traits),
  };
  for (const id of character.mods) {
    const mod = mods.get(id);
    for (const kind of ["occupations", "traits"]) {
      const entries = catalog[kind];
      for (const row of mod[kind] ?? []) {
        entries.set(row.id, { ...entries.get(row.id), ...row, mod: mod.name });
      }
    }
  }
  return catalog;
}

export function createCharacter() {
  return {
    mods: [],
    occupation: defaultOccupation,
    traits: [],
    levels: {},
    appearance: {
      body: "female",
      skin: 1,
      hair: "Long",
      hairColor: 11,
      stubble: false,
      beard: "",
      beardStubble: false,
      chestHair: false,
      firstName: "",
      lastName: "",
      voice: "Kate",
      pitch: 0,
      clothes: {
        Tshirt: { item: "Base.Tshirt_DefaultTEXTURE_TINT", tint: defaultTint },
        Pants: { item: "Base.Trousers_DefaultTEXTURE_TINT", tint: "#41494d" },
        Shoes: { item: "Base.Shoes_Random", variant: 1 },
      },
    },
  };
}

export function traitConflict(id, other, entries = vanillaCatalog.traits) {
  return id === other
    || Boolean(entries.get(id)?.conflicts?.includes(other) || entries.get(other)?.conflicts?.includes(id));
}

export function traitAvailable(id, rules, entries = vanillaCatalog.traits) {
  if (!rules) return true;
  if (entries.get(id)?.soloOnly) return false;
  return !sleepTraits.has(id) || (rules.sleepAllowed && rules.sleepNeeded);
}

export function changeOccupation(character, id) {
  const catalog = characterCatalog(character);
  const job = catalog.occupations.get(id);
  if (!job) return [];
  const removed = character.traits.filter(trait => job.grants?.some(grant => traitConflict(trait, grant, catalog.traits)));
  character.occupation = id;
  character.traits = character.traits.filter(trait => !removed.includes(trait));
  return removed;
}

function validMods(ids) {
  return Array.isArray(ids) && new Set(ids).size === ids.length && ids.every(id => mods.has(id));
}

export function changeMods(character, ids) {
  if (!validMods(ids)) throw new Error("Choose only supported mods.");
  const previous = characterCatalog(character);
  const catalog = characterCatalog({ mods: ids });
  const removed = [];
  if (!catalog.occupations.has(character.occupation)) {
    removed.push(previous.occupations.get(character.occupation).name);
    character.occupation = defaultOccupation;
  }
  character.traits = character.traits.filter(id => {
    const trait = catalog.traits.get(id);
    if (trait && !trait.free) return true;
    removed.push(previous.traits.get(id).name);
    return false;
  });
  character.mods = ids.slice();
  return removed.concat(fitAppearance(character));
}

function traitPenalty(setting, count) {
  if (setting === 2) return Math.floor(count / 3);
  if (setting === 3) return Math.floor(count / 2);
  if (setting === 4) return Math.max(count - 1, 0);
  return 0;
}

export function evaluate(character, rules = null) {
  const catalog = characterCatalog(character);
  const occupation = catalog.occupations.get(character.occupation);
  const traits = character.traits.map(id => catalog.traits.get(id));
  const grants = (occupation.grants ?? []).map(id => catalog.traits.get(id));
  const starting = Object.fromEntries(skills.map(({ id }) => [
    id,
    id === "Fitness" || id === "Strength" ? 5 : 0,
  ]));
  for (const source of [occupation, ...traits, ...grants]) {
    for (const [id, delta] of Object.entries(source.skills ?? {})) {
      starting[id] += delta;
    }
  }
  for (const id of Object.keys(starting)) starting[id] = Math.max(0, Math.min(10, starting[id]));

  const traitCost = traits.reduce((sum, trait) => sum + trait.cost, 0);
  const negativeCount = traits.filter(trait => trait.cost < 0).length;
  const penalty = traitPenalty(rules?.penalty, negativeCount);
  const points = occupation.cost + (rules?.freePoints ?? 0) - traitCost - penalty;
  const unavailable = traits.filter(trait => !traitAvailable(trait.id, rules, catalog.traits));
  const conflicts = traits.filter((trait, index) =>
    [...traits.slice(0, index), ...grants].some(other => traitConflict(trait.id, other.id, catalog.traits)));
  return {
    catalog, occupation, traits, grants, points, penalty, unavailable, conflicts, starting,
    levels: { ...starting, ...character.levels },
    valid: points >= 0 && unavailable.length === 0 && conflicts.length === 0,
  };
}

export function coverage(players, rules) {
  const members = players.map(player => ({ ...player, build: evaluate(player.character, rules) }));
  const rows = skills.map(skill => {
    const level = Math.max(0, ...members.map(member => member.build.levels[skill.id]));
    return {
      ...skill,
      level,
      leaders: level === 0 ? [] : members.filter(member => member.build.levels[skill.id] === level),
    };
  });
  return { members, rows, covered: rows.filter(row => row.level > 0).length };
}

export function clothingOptions(character, job = characterCatalog(character).occupations.get(character.occupation)) {
  const { body } = character.appearance;
  const sources = [
    wardrobe.default,
    wardrobe.occupations[job.id],
    ...[...character.traits, ...(job.grants ?? [])].map(id => wardrobe.traits[id]),
  ];
  const options = {};
  for (const source of sources) {
    for (const [slot, items] of Object.entries(source?.[body] ?? source?.female ?? {})) {
      const choices = options[slot] ?? [];
      const names = new Set(choices.map(item => garments[item].name));
      for (const item of items) {
        if (names.has(garments[item].name)) continue;
        choices.push(item);
        names.add(garments[item].name);
      }
      options[slot] = choices;
    }
  }
  return options;
}

function clothingConflict(first, second) {
  const a = garments[first].body;
  const b = garments[second].body;
  return a === b || excludedBodies.has([a, b].sort().join("|"));
}

export function chooseClothing(character, slot, item) {
  const clothes = character.appearance.clothes;
  if (!item) {
    delete clothes[slot];
    return;
  }
  for (const [other, piece] of Object.entries(clothes)) {
    if (clothingConflict(item, piece.item)) delete clothes[other];
  }
  const garment = garments[item];
  const piece = { item };
  if (garment.tint) piece.tint = defaultTint;
  if (garment.variants) piece.variant = 1;
  clothes[slot] = piece;
}

export function fitAppearance(character) {
  const look = character.appearance;
  const options = clothingOptions(character);
  if (!hair[look.body].some(style => style.id === look.hair)) look.hair = "Bald";
  if (look.body === "female") {
    look.beard = "";
    look.beardStubble = false;
    look.chestHair = false;
  }
  const removed = [];
  for (const [slot, piece] of Object.entries(look.clothes)) {
    if (options[slot]?.includes(piece.item)) continue;
    removed.push(garments[piece.item].name);
    delete look.clothes[slot];
  }
  return removed;
}

export function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function integerIn(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

export function isRules(rules) {
  return record(rules) && integerIn(rules.freePoints, -100, 100) && integerIn(rules.penalty, 1, 4)
    && typeof rules.sleepAllowed === "boolean" && typeof rules.sleepNeeded === "boolean";
}

function isAppearance(look) {
  if (!record(look) || (look.body !== "female" && look.body !== "male")) return false;
  return integerIn(look.skin, 0, skin.length - 1)
    && hair[look.body].some(option => option.id === look.hair)
    && integerIn(look.hairColor, 0, hairColors.length - 1)
    && beards.some(option => option.id === look.beard)
    && voices.some(option => option.id === look.voice)
    && integerIn(look.pitch, -100, 100)
    && ["stubble", "beardStubble", "chestHair"].every(key => typeof look[key] === "boolean")
    && ["firstName", "lastName"].every(key => typeof look[key] === "string" && look[key].length <= 40)
    && (look.body === "male" || (!look.beard && !look.beardStubble && !look.chestHair))
    && record(look.clothes);
}

export function isCharacter(character) {
  if (!record(character) || (character.mods !== undefined && !validMods(character.mods))
    || !Array.isArray(character.traits) || new Set(character.traits).size !== character.traits.length
    || !record(character.levels)
    || !Object.entries(character.levels).every(([id, level]) => skillById.has(id) && integerIn(level, 0, 10))
    || !isAppearance(character.appearance)) return false;

  const catalog = characterCatalog(character);
  const job = catalog.occupations.get(character.occupation);
  if (!job || !character.traits.every(id => catalog.traits.has(id) && !catalog.traits.get(id).free)) return false;

  const options = clothingOptions(character, job);
  const worn = [];
  for (const [slot, piece] of Object.entries(character.appearance.clothes)) {
    if (!record(piece) || !Object.hasOwn(options, slot) || !options[slot].includes(piece.item)) return false;
    const garment = garments[piece.item];
    if (garment.tint && (typeof piece.tint !== "string" || !/^#[\da-f]{6}$/i.test(piece.tint))) return false;
    if (garment.variants && !integerIn(piece.variant, 1, garment.variants)) return false;
    if (worn.some(item => clothingConflict(item, piece.item))) return false;
    worn.push(piece.item);
  }
  return true;
}

export function createState() {
  return { version: 1, draft: createCharacter(), presets: [], players: [], rules: { ...defaultRules } };
}

function isSavedList(list) {
  return Array.isArray(list) && list.every(item => record(item)
    && typeof item.id === "string" && /^[\w-]{1,75}$/.test(item.id)
    && typeof item.name === "string" && item.name.trim().length > 0 && item.name.length <= 64
    && isCharacter(item.character))
    && new Set(list.map(item => item.id)).size === list.length;
}

export function readState(text) {
  if (text === null) return createState();
  const state = JSON.parse(text);
  if (!record(state) || state.version !== 1 || !isCharacter(state.draft)
    || !isRules(state.rules) || !isSavedList(state.players) || !isSavedList(state.presets)) {
    throw new Error("Saved planner data could not be read.");
  }
  return state;
}

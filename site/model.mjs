import { appearanceCatalog, occupations, skills, traits } from "./catalog.mjs";

export const occupationById = new Map(occupations.map(job => [job.id, job]));
export const traitById = new Map(traits.map(trait => [trait.id, trait]));
export const skillById = new Map(skills.map(skill => [skill.id, skill]));
export const sleepTraits = new Set(["insomniac", "needslesssleep", "needsmoresleep"]);
export const defaultRules = Object.freeze({ freePoints: 0, penalty: 1, sleepAllowed: false, sleepNeeded: false });
export const defaultTint = "#575d45";

const { hair, hairColors, skin, voices, beards, garments, wardrobe, exclusions } = appearanceCatalog;
const excludedBodies = new Set(exclusions.map(pair => pair.join("|")));

export function createCharacter() {
  return {
    occupation: "unemployed",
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

export function traitConflict(id, other) {
  return id === other
    || Boolean(traitById.get(id)?.conflicts?.includes(other) || traitById.get(other)?.conflicts?.includes(id));
}

export function traitAvailable(id, rules) {
  if (!rules) return true;
  if (traitById.get(id)?.soloOnly) return false;
  return !sleepTraits.has(id) || (rules.sleepAllowed && rules.sleepNeeded);
}

export function changeOccupation(character, id) {
  const job = occupationById.get(id);
  const removed = character.traits.filter(trait => job.grants?.some(grant => traitConflict(trait, grant)));
  character.occupation = id;
  character.traits = character.traits.filter(trait => !removed.includes(trait));
  return removed;
}

function traitPenalty(setting, count) {
  if (setting === 2) return Math.floor(count / 3);
  if (setting === 3) return Math.floor(count / 2);
  if (setting === 4) return Math.max(count - 1, 0);
  return 0;
}

export function evaluate(character, rules = null) {
  const occupation = occupationById.get(character.occupation);
  const traits = character.traits.map(id => traitById.get(id));
  const grants = (occupation.grants ?? []).map(id => traitById.get(id));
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
  const unavailable = traits.filter(trait => !traitAvailable(trait.id, rules));
  const conflicts = traits.filter((trait, index) =>
    [...traits.slice(0, index), ...grants].some(other => traitConflict(trait.id, other.id)));
  return {
    occupation, traits, grants, points, penalty, unavailable, conflicts, starting,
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

export function clothingOptions(character) {
  const { body } = character.appearance;
  const job = occupationById.get(character.occupation);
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
  if (!record(character) || !occupationById.has(character.occupation)
    || !Array.isArray(character.traits) || new Set(character.traits).size !== character.traits.length
    || !character.traits.every(id => traitById.has(id) && !traitById.get(id).free)
    || !record(character.levels)
    || !Object.entries(character.levels).every(([id, level]) => skillById.has(id) && integerIn(level, 0, 10))
    || !isAppearance(character.appearance)) return false;

  const options = clothingOptions(character);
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

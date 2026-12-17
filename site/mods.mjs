import { skills } from "./catalog.mjs";

// Steam Workshop 3498347699, manifest 4680465023363315204, using the 42.15 mod folder.
const somewhatTraits = [
  { id: "swtraits:swadaptivemetabolism", name: "Adaptive Metabolism", cost: 5, note: "Adjusts calorie usage near unhealthy weights.", conflicts: ["weightgain", "weightloss"] },
  { id: "swtraits:swbouncer", name: "Bouncer", cost: 4, note: "Fighting drains less endurance." },
  { id: "swtraits:swcompanion", name: "Companion", cost: 3, note: "Carrying a companion frog, slug or snail relieves stress and unhappiness." },
  { id: "swtraits:swcompetitiveeater", name: "Competitive Eater", cost: 4, note: "Eating and drinking actions take half as long." },
  { id: "swtraits:swcouchdweller", name: "Couch Dweller", cost: 2, note: "Indoors, unhappiness falls and boredom builds more slowly.", conflicts: ["claustrophobic"] },
  { id: "swtraits:swimmuneresponse", name: "Immune Response", cost: 4, note: "Endurance recovers faster during a Knox infection, scaling with sickness.", conflicts: ["pronetoillness"] },
  { id: "swtraits:swironliver", name: "Iron Liver", cost: 3, note: "Alcohol wears off faster and causes no fatigue.", conflicts: ["swtraits:swdrunkard"] },
  { id: "swtraits:swmaniac", name: "Maniac", cost: 4, note: "Blood on the character relieves stress and unhappiness.", conflicts: ["hemophobic"] },
  { id: "swtraits:swpacer", name: "Pacer", cost: 4, note: "Running and sprinting use less endurance." },
  { id: "swtraits:swparamedic", name: "Paramedic", cost: 5, note: "First aid actions take half as long.", conflicts: ["hemophobic"] },
  { id: "swtraits:swpitcrew", name: "Pit Crew", cost: 5, note: "Vehicle work and refueling take half as long." },
  { id: "swtraits:swproductive", name: "Productive", cost: 5, note: "Crafting, tailoring and consolidation take half as long." },
  { id: "swtraits:swsloth", name: "Sloth", cost: 2, note: "Fatigue builds more slowly while walking or standing.",
    conflicts: ["swtraits:swsquirrel"], effects: ["Wakeful or Sleepyhead cuts this fatigue reduction in half."] },
  { id: "swtraits:swsprintdemon", name: "Sprint Demon", cost: 1, note: "Sprinting relieves stress and unhappiness.", conflicts: ["swtraits:swsundayrunner"] },
  { id: "swtraits:swsquirrel", name: "Squirrel", cost: 2, note: "Fatigue builds more slowly while running or sprinting.",
    effects: ["Wakeful or Sleepyhead cuts this fatigue reduction in half."] },
  { id: "swtraits:swtrekker", name: "Trekker", cost: 4, note: "Endurance recovers faster while walking or standing." },
  { id: "swtraits:swacrophobic", name: "Acrophobic", cost: -3, note: "High floors cause stress, especially outdoors." },
  { id: "swtraits:swbrittle", name: "Brittle", cost: -6, note: "Falls can fracture a hand or foot. Higher Nimble reduces the risk." },
  { id: "swtraits:swcoldsensitive", name: "Cold Sensitive", cost: -2, note: "Cold increases stress as hypothermia worsens." },
  { id: "swtraits:swdrunkard", name: "Drunkard", cost: -3, note: "Alcohol lasts longer without tiring you. Fighting sober can make you drop your weapon, depending on endurance." },
  { id: "swtraits:swflailer", name: "Flailer", cost: -4, note: "Panic can make you trip and scream while running.", conflicts: ["swtraits:swlurcher", "swtraits:swscaredycat", "desensitized"] },
  { id: "swtraits:swflatearther", name: "Flat-earther", cost: -4, note: "Disables the world map and minimap. Physical maps still work." },
  { id: "swtraits:swflimsy", name: "Flimsy", cost: -4, note: "Heavy backpacks cause arm pain that can slow attacks." },
  { id: "swtraits:swheatsensitive", name: "Heat Sensitive", cost: -2, note: "Heat increases stress as hyperthermia worsens." },
  { id: "swtraits:swinjured", name: "Injured", cost: -4, note: "Start with a fracture in a randomly chosen lower-body part.",
    effects: ["Fast Healer lowers the starting fracture severity. Slow Healer can raise it."] },
  { id: "swtraits:swluddite", name: "Luddite", cost: -4, note: "Holding a gun causes stress, depending on Aiming level." },
  { id: "swtraits:swlurcher", name: "Lurcher", cost: -5, note: "Running while exhausted can cause a fall. Nimble and endurance affect the risk." },
  { id: "swtraits:swonetrickpony", name: "One Trick Pony", cost: -4, note: "Swinging a weapon outside your highest-XP melee skill makes you drop it.", conflicts: ["brawler"] },
  { id: "swtraits:swravenous", name: "Ravenous", cost: -2, note: "Hunger causes pain as it worsens." },
  { id: "swtraits:swscaredycat", name: "Scaredy-cat", cost: -3, note: "Zombies close to you can trigger a scream.", conflicts: ["desensitized"] },
  { id: "swtraits:swsundayrunner", name: "Sunday Runner", cost: -1, note: "Sprinting causes stress and unhappiness." },
  { id: "swtraits:swvehophobic", name: "Vehophobic", cost: -6, note: "Prevents entering vehicles.", conflicts: ["speeddemon", "sundaydriver"] },
  { id: "adrenalinejunkie", effects: ["Nearby zombies improve endurance recovery and slow fatigue buildup."] },
  { id: "gardener", effects: [
    "Watering actions take half as long.",
    "Filling, emptying and transferring water containers also take half as long, along with drinking directly from a source.",
  ] },
  { id: "handy", effects: [
    "Building, barricading and removing barricades take half as long.",
    "The same applies to demolition, painting, plastering and plumbing.",
  ] },
  { id: "hemophobic", note: "Blood raises stress. First aid can cause panic, and you can treat other players.",
    effects: ["Medical checks on other players are available."] },
  { id: "insomniac", effects: ["Interrupted sleep adds stress based on how tired you are."] },
  { id: "nightowl", effects: ["Night or surroundings too dark to read reduce stress and fatigue."] },
].map(trait => {
  const prefix = "swtraits:";
  if (!trait.id.startsWith(prefix)) return trait;
  return { ...trait, icon: "SomewhatTraits/trait_" + trait.id.slice(prefix.length) + ".png" };
});

const skillCosts = {
  Lightfoot: 2, Nimble: 4, Sneak: 2, Sprinting: 4,
  Axe: 4, Blunt: 4, LongBlade: 4, Maintenance: 4, SmallBlade: 3, SmallBlunt: 3, Spear: 4,
  Blacksmith: 2, Butchering: 2, Carving: 2, Cooking: 2, Doctor: 2, Electricity: 3, Farming: 2,
  FlintKnapping: 3, Glassmaking: 2, Husbandry: 3, Masonry: 2, Mechanics: 3, MetalWelding: 3,
  Pottery: 2, Tailoring: 4, Woodwork: 3, Aiming: 5, Reloading: 3,
  Fishing: 4, PlantScavenging: 4, Tracking: 3, Trapping: 3, Fitness: 3, Strength: 3,
};

export const mods = new Map([
  ["SomewhatTraits", {
    name: "Somewhat Traits",
    requires: ["Somewhat Traits Core"],
    traits: somewhatTraits,
  }],
  ["SomewhatTraitsSkills", {
    name: "Somewhat Traits Skills",
    traits: skills.filter(({ id }) => Object.hasOwn(skillCosts, id)).map(({ id, name }) => ({
      id: "swtraitsskills:sw" + id.toLowerCase() + "_skill",
      name: "+1 " + name,
      cost: skillCosts[id],
      skills: { [id]: 1 },
    })),
  }],
]);

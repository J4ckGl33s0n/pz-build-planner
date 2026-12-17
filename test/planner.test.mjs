import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { appearanceCatalog, gameVersion, occupations, skills, traits } from "../site/catalog.mjs";
import { mods } from "../site/mods.mjs";
import { traitIconIds } from "../site/trait-icons.mjs";
import {
  changeMods, changeOccupation, chooseClothing, clothingOptions, coverage, createCharacter, createState,
  defaultRules, evaluate, fitAppearance, isCharacter, readState, traitConflict,
} from "../site/model.mjs";
import { exportPreset, readShare, shareUrl } from "../site/transfer.mjs";
import { decodePreview } from "../site/preview.mjs";
import { renderEditor, renderRoster, renderSidebar, renderTraits } from "../site/render.mjs";

test("the pinned catalog contains the vanilla character creation options", () => {
  assert.equal(gameVersion, "42.23.0");
  assert.equal(new Set(skills.map(skill => skill.id)).size, 35);
  assert.equal(new Set(occupations.map(job => job.id)).size, 25);
  assert.equal(traits.filter(trait => !trait.free).length, 81);
  const skillIds = new Set(skills.map(skill => skill.id));
  const traitIds = new Set(traits.map(trait => trait.id));
  assert.equal(traitIconIds.length, traits.length);
  assert.deepEqual(new Set(traitIconIds), traitIds);
  for (const source of [...occupations, ...traits]) {
    assert.ok(Object.keys(source.skills ?? {}).every(id => skillIds.has(id)));
    assert.ok((source.grants ?? source.conflicts ?? []).every(id => traitIds.has(id)));
  }
  assert.equal(appearanceCatalog.hair.female.some(style => style.id === "Bald"), true);
  assert.equal(appearanceCatalog.hair.male.some(style => style.id === "Bald"), true);
  assert.equal(isCharacter(createCharacter()), true);
});

test("occupation, traits, physical baselines, and granted traits determine starting skills", () => {
  const character = createCharacter();
  assert.equal(evaluate(character).points, 8);
  assert.equal(evaluate(character).starting.Fitness, 5);
  assert.equal(evaluate(character).starting.Strength, 5);
  character.traits.push("nutritionist");
  assert.equal(evaluate(character).points, 6);
  assert.equal(evaluate(character).starting.Cooking, 1);
  assert.equal(evaluate(character).starting.PlantScavenging, 0);

  character.traits = ["handy"];
  changeOccupation(character, "carpenter");
  assert.equal(evaluate(character).starting.Woodwork, 5);
  assert.equal(evaluate(character).points, -10);

  character.traits = ["athletic"];
  changeOccupation(character, "fitnessinstructor");
  assert.equal(evaluate(character).starting.Fitness, 10);
  assert.equal(evaluate(character).starting.Strength, 6);

  character.traits = ["cook"];
  assert.deepEqual(changeOccupation(character, "chef"), ["cook"]);
  assert.deepEqual(evaluate(character).grants.map(trait => trait.id), ["cook2"]);
  assert.equal(evaluate(character).starting.Cooking, 4);
  assert.equal(traitConflict("weak", "strong"), true);
  assert.equal(traitConflict("strong", "weak"), true);
});

test("trait details expose effects, foraging, recipes and occupation-granted traits", () => {
  const character = createCharacter();
  changeOccupation(character, "parkranger");
  character.traits = ["allthumbs"];
  const build = evaluate(character);
  const choices = renderTraits(build, null, "", "all");
  assert.match(choices, /id="trait-dextrous"[^>]*aria-disabled="true"/);
  assert.match(choices, /id="choice-details-dextrous" popover[\s\S]*?Item transfers take half as long\./);
  assert.match(choices, /<h4>Foraging<\/h4><ul><li>−2 tiles to search radius without corrective glasses/);
  assert.match(choices, /<h4>Starting recipes<\/h4><ul><li>Make Glass Jar<\/li>/);
  assert.equal(traits.find(({ id }) => id === "blacksmith").recipes.length, 80);
  const sidebar = renderSidebar(build, character, [], "", "draft");
  assert.match(sidebar, /popovertarget="chosen-details-herbalist_prof"/);
  assert.match(sidebar, /<h4>Starting knowledge<\/h4><ul><li>Recognize medicinal herbs/);
});

test("the deployed page loads an icon for each Somewhat Traits entry with artwork", async () => {
  const [page, stylesheet] = await Promise.all([
    readFile(new URL("../site/index.html", import.meta.url), "utf8"),
    readFile(new URL("../site/mod-icons.css", import.meta.url), "utf8"),
  ]);
  assert.match(page, /href="\.\/mod-icons\.css"/);
  const iconNames = Array.from(stylesheet.matchAll(/\[data-mod-icon="([^"]+)"\]/g), match => match[1]);
  assert.deepEqual(iconNames, mods.get("SomewhatTraits").traits.flatMap(trait => trait.icon ?? []));
});

test("Somewhat Traits modules stack and follow characters into presets, links, roster coverage and game exports", () => {
  const state = createState();
  delete state.draft.mods;
  assert.ok(isCharacter(readState(JSON.stringify(state)).draft));

  const character = state.draft;
  const enabled = ["SomewhatTraits", "SomewhatTraitsSkills"];
  assert.deepEqual(changeMods(character, enabled), []);
  character.traits = ["swtraits:swbouncer", "swtraitsskills:swlongblade_skill", "swtraits:swbrittle"];
  const build = evaluate(character, defaultRules);
  assert.equal(build.points, 6);
  assert.equal(build.starting.LongBlade, 1);
  assert.equal(build.valid, true);
  assert.equal(build.catalog.traits.size, traits.length + 32 + 35);

  const afraid = evaluate({ ...character, traits: ["hemophobic"] });
  const choices = renderTraits(afraid, null, "somewhat", "all");
  assert.match(choices, /id="trait-swtraits%3Aswparamedic"[^>]*aria-disabled="true"/);
  assert.match(choices, /data-mod-icon="SomewhatTraits\/trait_swparamedic\.png"/);
  assert.match(renderSidebar(build, character, [], "", "draft"), /data-mod-icon="SomewhatTraits\/trait_swbouncer\.png"/);
  assert.match(choices, /\+1 Long Blade/);
  assert.match(renderTraits(build, null, "gardener", "all"), /Watering actions take half as long.*transferring water containers/);
  assert.match(renderTraits(build, null, "handy", "all"), /demolition, painting, plastering and plumbing/);
  assert.match(renderTraits(build, null, "squirrel", "all"), /Wakeful or Sleepyhead cuts this fatigue reduction in half/);
  assert.match(renderTraits(build, null, "injured", "all"), /Fast Healer lowers the starting fracture severity/);
  assert.doesNotMatch(renderTraits(evaluate(createCharacter()), null, "", "all"), /Somewhat Traits|Watering actions take half as long/);

  state.presets.push({ id: "saved-mods", name: "Swordsman", character: structuredClone(character) });
  state.players.push({ id: "member-mods", name: "Shawn", character: structuredClone(character) });
  const restored = readState(JSON.stringify(state));
  assert.deepEqual(restored, state);
  assert.equal(coverage(restored.players, defaultRules).rows.find(row => row.id === "LongBlade").level, 1);
  const link = shareUrl("https://example.com/planner/", "Swordsman", character, defaultRules);
  assert.deepEqual(readShare(new URL(link).hash).character, character);
  assert.equal(exportPreset("build", "Modded", character).entry, "Modded:unemployed;swbouncer;swlongblade_skill;swbrittle;");
  for (const badMods of [null, ["Unknown"], ["SomewhatTraits", "SomewhatTraits"], ["SomewhatTraits"]]) {
    assert.equal(isCharacter({ ...character, mods: badMods }), false);
  }

  assert.deepEqual(changeMods(character, ["SomewhatTraitsSkills"]), ["Bouncer", "Brittle"]);
  assert.deepEqual(character.traits, ["swtraitsskills:swlongblade_skill"]);
  const skillsOnly = evaluate(character);
  assert.equal(skillsOnly.starting.LongBlade, 1);
  assert.doesNotMatch(renderTraits(skillsOnly, null, "gardener", "all"), /Watering actions take half as long/);
  assert.doesNotMatch(renderTraits(skillsOnly, null, "", "all"), /data-mod-icon/);
  assert.ok(isCharacter(character));
  assert.deepEqual(state.presets[0].character.mods, enabled);
});

test("modded occupations use the same selection, grants and validation as vanilla occupations", () => {
  mods.set("TestOccupations", {
    name: "Test Occupations",
    occupations: [{ id: "testoccupations:scout", name: "Scout", cost: 1, skills: { Nimble: 2 }, grants: ["desensitized"] }],
  });
  try {
    const character = createCharacter();
    changeMods(character, ["SomewhatTraits", "TestOccupations"]);
    character.traits = ["swtraits:swflailer", "swtraits:swacrophobic"];
    assert.deepEqual(changeOccupation(character, "testoccupations:scout"), ["swtraits:swflailer"]);
    assert.equal(evaluate(character).starting.Nimble, 2);
    assert.equal(evaluate(character).points, 4);
    assert.ok(isCharacter(character));
    const editor = renderEditor({ character, rules: null, presets: [], tab: "traits", query: "", filter: "all" });
    assert.match(editor, /value="testoccupations:scout" checked/);
    assert.match(editor, /Scout · Test Occupations/);
    assert.equal(exportPreset("build", "Scout", character).entry, "Scout:scout;swacrophobic;");
    assert.deepEqual(changeMods(character, ["SomewhatTraits"]), ["Scout"]);
    assert.equal(character.occupation, "unemployed");
    assert.deepEqual(character.traits, ["swtraits:swacrophobic"]);
    assert.ok(isCharacter(character));
  } finally {
    mods.delete("TestOccupations");
  }
});

test("server settings apply free points, each trait penalty and both sleep flags", () => {
  const character = createCharacter();
  character.traits = ["allthumbs", "asthmatic", "clumsy", "conspicuous", "insomniac"];
  const base = evaluate(character, defaultRules);
  assert.deepEqual(base.unavailable.map(trait => trait.id), ["insomniac"]);
  assert.equal(evaluate(character).unavailable.length, 0);
  for (const [penalty, deduction] of [[1, 0], [2, 1], [3, 2], [4, 4]]) {
    const result = evaluate(character, { ...defaultRules, freePoints: 7, penalty, sleepAllowed: true });
    assert.equal(result.points, base.points + 7 - deduction);
    assert.equal(result.unavailable.length, 1);
  }
  assert.equal(evaluate(character, { ...defaultRules, sleepAllowed: true, sleepNeeded: true }).valid, true);
});

test("coverage includes every skill and handles ties, explicit zero, drafts, and player removal", () => {
  assert.equal(coverage([], defaultRules).rows.length, 35);
  assert.equal(coverage([], defaultRules).covered, 0);
  const first = createCharacter();
  first.levels = { Woodwork: 5, Fitness: 0 };
  first.traits = ["athletic"];
  const second = structuredClone(first);
  second.levels.Spear = 1;
  const players = [
    { id: "one", name: "Maya", character: first },
    { id: "two", name: "Morgan", character: second },
  ];
  const summary = coverage(players, defaultRules);
  const roster = renderRoster(summary, "all");
  assert.match(roster, /data-action="remove-player" data-id="one"\s+aria-label="Remove Maya"/);
  assert.match(roster, /data-action="remove-player" data-id="two"\s+aria-label="Remove Morgan"/);
  const carpentry = summary.rows.find(row => row.id === "Woodwork");
  assert.equal(carpentry.level, 5);
  assert.deepEqual(carpentry.leaders.map(player => player.name), ["Maya", "Morgan"]);
  assert.equal(summary.rows.find(row => row.id === "Fitness").level, 0);
  assert.equal(summary.members[0].build.valid, false);
  assert.equal(summary.covered, 3);
  assert.equal(coverage(players.slice(0, 1), defaultRules).covered, 2);
});

test("the preview bundle covers the selectable bodies, hair, beards, and starter clothes", async () => {
  const binary = await readFile(new URL("../site/preview.bin", import.meta.url));
  const assets = decodePreview(binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.byteLength));
  for (const [body, styles] of Object.entries(appearanceCatalog.hair)) {
    const { mesh, skin } = assets.bodies[body];
    assert.ok(assets.models[mesh]);
    assert.equal(skin.length, appearanceCatalog.skin.length);
    for (const texture of skin) assert.ok(assets.textures[texture]);
    for (const { id } of styles) assert.ok(assets.hair[body][id], id);
  }
  for (const { id } of appearanceCatalog.beards) {
    if (id) assert.ok(assets.models[assets.beard[id].mesh], id);
  }
  for (const [id, garment] of Object.entries(appearanceCatalog.garments)) {
    const { meshes, textures, masks } = assets.garments[id];
    assert.equal(textures.length, garment.variants ?? 1, id);
    for (const texture of textures) assert.ok(assets.textures[texture], texture);
    for (const mask of masks ?? []) assert.ok(assets.textures[mask], mask);
    for (const mesh of Object.values(meshes ?? {})) assert.ok(assets.models[mesh], mesh);
  }
});

test("wardrobe options respond to traits and body type and remove overlapping clothes", () => {
  const character = createCharacter();
  assert.equal(clothingOptions(character).Hat.includes("Hat_SummerHat"), false);
  character.traits.push("gardener");
  assert.equal(clothingOptions(character).Hat.includes("Hat_SummerHat"), true);
  chooseClothing(character, "Hat", "Hat_SummerHat");
  chooseClothing(character, "Skirt", "Base.Skirt_Knees");
  assert.equal(character.appearance.clothes.Pants, undefined);
  assert.ok(isCharacter(character));
  character.appearance.body = "male";
  assert.ok(fitAppearance(character).length >= 2);
  assert.ok(isCharacter(character));
});

test("native exports match the game's separate preset records", () => {
  const character = createCharacter();
  character.occupation = "carpenter";
  character.traits = ["out of shape", "nutritionist"];
  character.levels = { Woodwork: 9 };
  character.appearance.firstName = "Élodie";
  character.appearance.lastName = "García";
  const build = exportPreset("build", "Supply Crew", character);
  assert.deepEqual(build, {
    filename: "saved_builds.txt",
    entry: "Supply Crew:carpenter;out of shape;nutritionist;",
    contents: "Supply Crew:carpenter;out of shape;nutritionist;\n",
  });

  const outfit = exportPreset("appearance", "Supply Crew", character);
  assert.equal(outfit.filename, "saved_outfits.txt");
  assert.equal(outfit.contents, "VERSION=1\n" + outfit.entry + "\n");
  assert.match(outfit.entry, /^Supply Crew:gender=1;skincolor=0.98,0.79,0.49;name=Élodie\|García;hair=Long\|/);
  assert.match(outfit.entry, /voiceStyle=Kate;voicePitch=0;Tshirt=Base\.Tshirt_DefaultTEXTURE_TINT\|[\d.,]+;/);
  assert.match(outfit.entry, /Shoes=Base\.Shoes_Random\|1;/);
  assert.throws(() => exportPreset("build", "invalid:preset", character), /preset name/);
  character.appearance.lastName = "broken|name";
  assert.throws(() => exportPreset("appearance", "Supply Crew", character), /character names/);
});

test("shared links round-trip at a project site path and validate incoming versions and values", () => {
  const character = createCharacter();
  character.levels.Nimble = 0;
  character.appearance.firstName = "Élodie";
  const rules = { ...defaultRules, freePoints: 3 };
  const link = shareUrl("https://example.github.io/pz-build-planner/index.html?old=1", "Team scout", character, rules);
  const url = new URL(link);
  assert.equal(url.pathname, "/pz-build-planner/");
  assert.equal(url.search, "");
  assert.deepEqual(readShare(url.hash), { version: 1, game: gameVersion, name: "Team scout", character, rules });
  assert.equal(readShare("#help"), null);
  assert.throws(() => readShare("#build=%%%"), /invalid/);
  const invalid = value => "#build=" + Buffer.from(JSON.stringify(value)).toString("base64url");
  assert.throws(() => readShare(invalid({ version: 2, game: gameVersion })), /version/);
  character.levels.Nimble = 11;
  assert.throws(() => readShare(invalid({ version: 1, game: gameVersion, name: "", character, rules })), /invalid character/);
});

test("stored copies survive reload and invalid snapshots fail as a unit", () => {
  const state = createState();
  state.presets.push({ id: "saved", name: "Builder", character: structuredClone(state.draft) });
  state.players.push({ id: "member", name: "Morgan", character: structuredClone(state.presets[0].character) });
  state.players[0].character.levels.Woodwork = 5;
  const restored = readState(JSON.stringify(state));
  assert.deepEqual(restored, state);
  assert.equal(restored.presets[0].character.levels.Woodwork, undefined);
  assert.equal(readState(null).players.length, 0);
  assert.throws(() => readState("{unfinished"), SyntaxError);
  assert.throws(() => readState(JSON.stringify({ ...state, version: 2 })), /could not be read/);
});

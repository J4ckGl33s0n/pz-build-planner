import { appearanceCatalog as catalog, skills } from "./catalog.mjs";
import { clothingOptions, evaluate, skillById, traitAvailable, traitConflict } from "./model.mjs";
import { traitIconIds } from "./trait-icons.mjs";
import { traitEffects, traitNotes } from "./trait-notes.mjs?v=trait-details";

const byName = (a, b) => a.name.localeCompare(b.name);
const jobIcons = [
  "unemployed", "fireofficer", "policeofficer", "parkranger", "constructionworker", "securityguard",
  "carpenter", "burglar", "chef", "repairman", "farmer", "fisherman", "doctor", "veteran", "nurse",
  "lumberjack", "fitnessinstructor", "burgerflipper", "electrician", "engineer", "metalworker",
  "mechanics", "rancher", "smither", "tailor",
];
const traitIcons = new Map(traitIconIds.map((id, index) => [id, index]));
const sections = [["traits", "Traits"], ["appearance", "Appearance"], ["skills", "Skill levels"]];
const groups = Map.groupBy(skills, skill => skill.group);
const slotNames = { Tshirt: "T-shirt", TankTop: "Tank top", TorsoExtraVest: "Overshirt vest" };
const slotOrder = [
  "Hat", "FullHat", "Eyes", "MaskEyes", "Mask", "Tshirt", "TankTop", "Shirt", "Sweater", "Jacket",
  "TorsoExtraVest", "Dress", "LongDress", "Belt", "Pants", "Skirt", "Socks", "Shoes",
];

export function html(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

const signed = number => number > 0 ? "+" + number : number < 0 ? "−" + Math.abs(number) : "0";
const selected = yes => yes ? " selected" : "";
const checked = yes => yes ? " checked" : "";
const pressed = yes => `aria-pressed="${Boolean(yes)}"`;
const score = (cost, type) => `<span class="score ${type}">${signed(cost)}</span>`;
const skillDeltas = source => Object.entries(source.skills ?? {})
  .map(([id, level]) => `${signed(level)} ${skillById.get(id).name}`);
function traitDescription(trait) {
  const bonuses = skillDeltas(trait).join(" · ");
  return [bonuses === trait.name ? "" : bonuses, trait.note ?? traitNotes[trait.id]].filter(Boolean).join(" · ");
}

function traitIcon(trait) {
  const index = traitIcons.get(trait.id);
  const position = index === undefined ? "" : ` style="--tile-x:${index % 12};--tile-y:${Math.floor(index / 12)}"`;
  const icon = trait.icon ? ` data-mod-icon="${html(trait.icon)}"` : "";
  return `<span class="trait-icon"${position}${icon} aria-hidden="true"></span>`;
}

function traitDetails(trait, context, reason = "") {
  const id = `${context}-details-${encodeURIComponent(trait.id)}`;
  const detail = traitDescription(trait);
  const sections = [
    ["Effects", [...(traitEffects[trait.id] ?? []), ...(trait.effects ?? [])]], ["Foraging", trait.foraging],
    ["Starting recipes", trait.recipes], ["Starting knowledge", trait.knowledge],
  ];
  return `<button type="button" class="trait-info" id="${id}-button" data-action="trait-info"
      popovertarget="${id}" popovertargetaction="show" aria-label="Details for ${html(trait.name)}">ⓘ</button>
    <div class="trait-detail" id="${id}" popover role="region" aria-labelledby="${id}-heading" tabindex="0">
      <h3 id="${id}-heading">${html(trait.name)}</h3>
      ${trait.mod ? `<p class="subtle small">${html(trait.mod)}</p>` : ""}
      ${detail ? `<p class="subtle">${html(detail)}</p>` : ""}
      ${reason ? `<p class="issue">${html(reason)}</p>` : ""}
      ${sections.filter(([, lines]) => lines?.length).map(([label, lines]) =>
        `<h4>${label}</h4><ul>${lines.map(line => `<li>${html(line)}</li>`).join("")}</ul>`).join("")}
    </div>`;
}

function traitButton(trait, build, rules) {
  const picked = build.traits.some(item => item.id === trait.id);
  const active = [...build.traits, ...build.grants];
  const conflicting = picked ? null : active.find(item => traitConflict(trait.id, item.id, build.catalog.traits));
  const available = traitAvailable(trait.id, rules, build.catalog.traits);
  const reason = !available
    ? (trait.soloOnly ? "Single-player trait" : "Requires sleep allowed and needed")
    : conflicting ? "Conflicts with " + conflicting.name : "";
  const detail = traitDescription(trait);
  return `<div class="trait-choice" data-trait-row>
    <button type="button" class="trait ${trait.cost > 0 ? "positive" : "negative"} ${picked ? "picked" : ""}" data-action="trait" data-id="${html(trait.id)}"
        id="trait-${encodeURIComponent(trait.id)}" ${pressed(picked)} aria-disabled="${Boolean(reason && !picked)}">
      ${traitIcon(trait)}
      <span class="trait-copy"><strong>${html(trait.name)}</strong>
        ${detail ? `<small>${html(detail)}</small>` : ""}
        ${reason ? `<small class="trait-reason">${html(reason)}</small>` : ""}
      </span>
      ${score(trait.cost, trait.cost > 0 ? "spend" : "earn")}
    </button>
    ${traitDetails(trait, "choice", reason)}
  </div>`;
}

export function renderTraits(build, rules, query, filter) {
  const words = query.toLowerCase().trim().split(/\s+/);
  const rows = Array.from(build.catalog.traits.values())
    .filter(trait => {
      if (trait.free) return false;
      const text = [trait.name, traitDescription(trait), trait.mod].join(" ").toLowerCase();
      return words.every(word => text.includes(word));
    })
    .sort((a, b) => Math.abs(a.cost) - Math.abs(b.cost) || byName(a, b));
  return [["positive", "Positive traits"], ["negative", "Negative traits"]]
    .filter(([kind]) => filter === "all" || filter === kind)
    .map(([kind, title]) => {
      const choices = rows.filter(trait => (trait.cost > 0) === (kind === "positive"));
      return `<section class="trait-section" aria-labelledby="${kind}-heading">
        <div class="pane-heading"><h2 id="${kind}-heading">${title}</h2><span class="column-label">Cost</span></div>
        <div class="trait-choices" data-menu-scroll="${kind}">
          ${choices.length ? choices.map(trait => traitButton(trait, build, rules)).join("")
            : '<p class="empty">No traits match that search.</p>'}
        </div>
      </section>`;
    }).join("");
}

function traitToolbar(query, filter) {
  return `<div class="trait-toolbar">
    <label class="search"><span class="sr-only">Search traits</span>
      <input type="search" id="trait-search" placeholder="Find a trait or skill" value="${html(query)}">
    </label>
    <div class="segmented" aria-label="Trait filter">
      ${[["all", "All"], ["positive", "Positive"], ["negative", "Negative"]].map(([id, label]) =>
        `<button type="button" id="trait-filter-${id}" data-action="trait-filter" data-id="${id}" ${pressed(filter === id)}>${label}</button>`
      ).join("")}
    </div>
  </div>`;
}

function occupationPanel(build, fullList) {
  const job = build.occupation;
  const modifiers = skillDeltas(job);
  const sortedJobs = Array.from(build.catalog.occupations.values()).sort((a, b) =>
    Number(b.id === "unemployed") - Number(a.id === "unemployed") || byName(a, b));
  const label = option => html(option.mod ? option.name + " · " + option.mod : option.name);
  return `<section class="card occupation-card" aria-labelledby="occupation-heading">
    <div class="pane-heading"><h2 id="occupation-heading">Occupations</h2><span class="column-label">Points</span></div>
    ${fullList ? `<div class="occupation-list" role="radiogroup" aria-labelledby="occupation-heading" data-menu-scroll="occupations">
      ${sortedJobs.map(option => `<label class="occupation-entry">
        <input class="sr-only" type="radio" name="occupation" id="occupation-${encodeURIComponent(option.id)}" data-occupation
          value="${html(option.id)}"${checked(job.id === option.id)}>
        <span class="occupation-row">
          <span class="occupation-icon" style="--icon-index:${jobIcons.indexOf(option.id)}" aria-hidden="true"></span>
          <span>${label(option)}</span>
          ${score(option.cost, option.cost < 0 ? "spend" : "earn")}
        </span>
      </label>`).join("")}
    </div>` : `<label class="occupation-select"><span class="sr-only">Occupation</span><select id="occupation">
      ${sortedJobs.map(option => `<option value="${html(option.id)}"${selected(job.id === option.id)}>${label(option)}</option>`).join("")}
    </select></label>`}
    ${modifiers.length ? `<ul class="tags" aria-label="Occupation skill bonuses">
      ${modifiers.map(modifier => `<li>${html(modifier)}</li>`).join("")}
    </ul>` : ""}
  </section>`;
}

function buildSummary(build) {
  const hasTraits = build.traits.length || build.grants.length;
  return `<section class="card points-card" aria-labelledby="points-heading">
    <div class="points-row"><output id="points-total" class="${build.points < 0 ? "bad" : ""}">${signed(build.points)}</output>
      <h2 id="points-heading">Points remaining</h2>
      <span class="status ${build.valid ? "covered" : "gap"}">${build.valid ? "Ready" : "Needs changes"}</span>
    </div>
    ${build.points < 0 ? `<p class="issue">Recover ${Math.abs(build.points)} trait ${build.points === -1 ? "point" : "points"} to use this build.</p>` : ""}
    ${build.penalty ? `<p class="subtle small">Server penalty ${signed(-build.penalty)} points</p>` : ""}
    ${build.unavailable.length ? `<p class="issue">Unavailable under server rules: ${html(build.unavailable.map(trait => trait.name).join(", "))}.</p>` : ""}
    ${build.conflicts.length ? `<p class="issue">Resolve conflicting traits: ${html(build.conflicts.map(trait => trait.name).join(", "))}.</p>` : ""}
  </section>
  <section class="card chosen" aria-labelledby="chosen-heading">
      <h2 id="chosen-heading" class="pane-heading">Selected traits</h2>
      <div class="chosen-body" data-menu-scroll="chosen">
      ${hasTraits ? `<ul class="chosen-list">
        ${[...build.grants, ...build.traits].map(trait => `<li data-trait-row>
          ${traitIcon(trait)}<span>${html(trait.name)}</span>
          ${build.grants.includes(trait) ? "<small>Occupation</small>"
            : `<button type="button" class="icon-button" id="remove-${encodeURIComponent(trait.id)}" data-action="trait"
              data-id="${html(trait.id)}" aria-label="Remove ${html(trait.name)}">×</button>`}
          ${traitDetails(trait, "chosen")}
        </li>`).join("")}
        </ul>` : '<p class="empty">No traits selected.</p>'}
      </div>
  </section>`;
}

function skillSummary(build, character) {
  const rows = skills.filter(({ id }) => build.starting[id] > 0 || Object.hasOwn(character.levels, id));
  return `<section class="card skill-card" aria-labelledby="skill-summary-heading">
    <div class="pane-heading"><h2 id="skill-summary-heading">Starting skills</h2>
      <button type="button" class="text-button" data-action="editor-tab" data-id="skills">View all</button>
    </div>
    <ul class="skill-overview">${rows.map(({ id, name }) => `<li>
      <span>${name}</span><b>${build.starting[id]}${Object.hasOwn(character.levels, id)
        ? ` <span class="planned">→ ${build.levels[id]}</span>` : ""}</b>
      <span class="skill-meter"><progress max="10" value="${build.starting[id]}" aria-label="${name} starting level"></progress></span>
    </li>`).join("")}</ul>
  </section>`;
}

export function presetOptions(presets, prompt) {
  return `<option value="">${html(prompt)}</option>` + presets.map(preset =>
    `<option value="${html(preset.id)}">${html(preset.name)}</option>`).join("");
}

function presetPanel(presets, presetId) {
  return `<section class="card preset-card" aria-labelledby="preset-heading">
    <h2 id="preset-heading" class="pane-heading">Saved presets</h2>
    ${presets.length ? `<label><span class="sr-only">Saved preset</span>
      <select id="preset-choice">${presetOptions(presets, "Choose a preset")}</select>
    </label><div class="preset-actions">
      <button type="button" class="button" id="apply-preset" data-action="apply-preset" ${presetId ? "" : "disabled"}>Apply preset</button>
      <button type="button" class="text-button danger-text" id="delete-preset" data-action="delete-preset" ${presetId ? "" : "disabled"}>Delete</button>
    </div>` : '<p class="subtle small">Save a character to reuse it in either planner.</p>'}
  </section>`;
}

export function renderSidebar(build, character, presets, presetId, mode) {
  return buildSummary(build) + skillSummary(build, character) + presetPanel(presets, presetId)
    + (mode === "player" ? '<button type="button" class="text-button danger-text remove-player" data-action="remove-player">Remove player</button>' : "");
}

function skillEditor(build, character) {
  return `<div class="panel-heading">
    <div><h2>Skill levels</h2><p class="subtle small">Enter current or planned levels. Blank fields use the starting level.</p></div>
    <button type="button" class="text-button" data-action="clear-levels" ${Object.keys(character.levels).length ? "" : "disabled"}>Clear entries</button>
  </div>
  <div class="skill-editor">${[...groups.entries()].map(([group, rows]) => `<section class="skill-group">
    <h3>${group}</h3>
    ${rows.map(({ id, name }) => `<label class="skill-field">
      <span>${name}<small>Starts at ${build.starting[id]}</small></span>
      <input type="number" id="level-${id}" data-level="${id}" min="0" max="10" step="1"
        placeholder="${build.starting[id]}" value="${character.levels[id] ?? ""}">
    </label>`).join("")}
  </section>`).join("")}</div>`;
}

function selectOptions(options, value) {
  return options.map(option =>
    `<option value="${html(option.id)}"${selected(option.id === value)}>${html(option.name)}</option>`).join("");
}

function swatches(colors, field, current, label) {
  return `<div class="swatches" role="group" aria-label="${label}">${colors.map((color, index) =>
    `<button type="button" class="swatch" id="${field}-${index}" data-action="swatch" data-field="${field}" data-id="${index}"
      aria-label="${label} ${index + 1}" ${pressed(index === current)} style="--swatch:rgb(${color.join(",")})"></button>`
  ).join("")}</div>`;
}

function startingClothes(character, clothesOpen) {
  const options = clothingOptions(character);
  const slots = [...slotOrder.filter(slot => options[slot]), ...Object.keys(options).filter(slot => !slotOrder.includes(slot))];
  return `<details class="clothes-panel" id="starting-clothes"${clothesOpen ? " open" : ""}>
    <summary>Starting clothes</summary>
    <div class="clothes-grid">${slots.map(slot => {
      const label = slotNames[slot] ?? slot.replace(/([a-z])([A-Z])/g, "$1 $2");
      const piece = character.appearance.clothes[slot];
      const garment = piece ? catalog.garments[piece.item] : null;
      return `<div class="clothing-field"><label>${label}<select data-clothing="${slot}" id="clothing-${slot}">
        ${selectOptions([{ id: "", name: "None" }, ...options[slot].map(item => ({ id: item, name: catalog.garments[item].name }))], piece?.item ?? "")}
      </select></label>
      ${garment?.tint ? `<input type="color" id="tint-${slot}" data-tint="${slot}" value="${piece.tint}" aria-label="${label} color">` : ""}
      ${garment?.variants ? `<label class="variant"><span class="sr-only">${label} variant</span>
        <select id="variant-${slot}" data-variant="${slot}">
          ${Array.from({ length: garment.variants }, (_, index) =>
            `<option value="${index + 1}"${selected(index + 1 === piece.variant)}>Type ${index + 1}</option>`).join("")}
        </select></label>` : ""}
      </div>`;
    }).join("")}</div>
  </details>`;
}

function appearancePanel(character, clothesOpen) {
  const look = character.appearance;
  return `<div class="appearance-layout">
    <figure class="avatar-frame">
      <canvas id="avatar" width="300" height="400" role="img" aria-label="Character preview"></canvas>
      <figcaption>
        <button type="button" class="icon-button" data-action="turn-avatar" data-id="-1" aria-label="Turn character left" disabled>↶</button>
        <span role="status">Loading character preview</span>
        <button type="button" class="icon-button" data-action="turn-avatar" data-id="1" aria-label="Turn character right" disabled>↷</button>
      </figcaption>
    </figure>
    <div class="appearance-controls">
      <div class="field"><span>Body type</span><div class="segmented" aria-label="Body type">
        <button type="button" data-action="body" data-id="female" id="body-female" ${pressed(look.body === "female")}>Female</button>
        <button type="button" data-action="body" data-id="male" id="body-male" ${pressed(look.body === "male")}>Male</button>
      </div></div>
      <div class="field"><span>Skin tone</span>${swatches(catalog.skin.map(rgb => rgb.map(channel => Math.round(channel * 255))), "skin", look.skin, "Skin tone")}</div>
      <label>Hair style<select id="appearance-hair" data-appearance="hair">${selectOptions(catalog.hair[look.body], look.hair)}</select></label>
      <div class="field"><span>Hair color</span>${swatches(catalog.hairColors, "hairColor", look.hairColor, "Hair color")}</div>
      <label class="check"><input type="checkbox" id="appearance-stubble" data-appearance="stubble"${checked(look.stubble)}>Hair stubble</label>
      ${look.body === "male" ? `<label>Beard style<select id="appearance-beard" data-appearance="beard">${selectOptions(catalog.beards, look.beard)}</select></label>
        <div class="look-checks"><label class="check"><input type="checkbox" id="appearance-beardStubble" data-appearance="beardStubble"${checked(look.beardStubble)}>Beard stubble</label>
          <label class="check"><input type="checkbox" id="appearance-chestHair" data-appearance="chestHair"${checked(look.chestHair)}>Chest hair</label></div>` : ""}
      <label>Voice<select id="appearance-voice" data-appearance="voice">${selectOptions(catalog.voices, look.voice)}</select></label>
      <label>Voice pitch <output id="pitch-value">${signed(look.pitch)}</output>
        <input type="range" id="appearance-pitch" data-appearance="pitch" min="-100" max="100" step="1" value="${look.pitch}"></label>
      <div class="name-fields"><label>First name<input id="appearance-firstName" data-appearance="firstName" maxlength="40" value="${html(look.firstName)}"></label>
        <label>Last name<input id="appearance-lastName" data-appearance="lastName" maxlength="40" value="${html(look.lastName)}"></label></div>
    </div>
  </div>${startingClothes(character, clothesOpen)}`;
}

export function renderEditor({ character, rules, mode, name, presets, presetId, tab, query, filter, clothesOpen }) {
  const build = evaluate(character, rules);
  const heading = mode === "player" ? name : mode === "shared" ? (name || "Shared character") : "Character Builder";
  const back = mode === "player"
    ? '<button type="button" class="text-button back-button" data-action="multiplayer">← Multiplayer roster</button>'
    : mode === "shared" ? '<button type="button" class="text-button back-button" data-action="character">← Your character</button>' : "";
  return `<div class="page-heading">
    <div>${back}<h1>${html(heading)}</h1>
      ${mode === "player" ? '<button type="button" class="text-button" data-action="rename-player">Rename player</button>' : ""}
      ${mode === "shared" ? '<p class="subtle">Shared character</p>' : ""}
    </div>
    <div class="page-actions">
      ${mode === "shared" ? '<button type="button" class="button" data-action="use-shared">Use as my build</button>' : ""}
      <button type="button" class="button" id="build-mods" data-action="build-mods">Mods${character.mods?.length ? ` (${character.mods.length})` : ""}</button>
      <button type="button" class="button" data-action="share" id="share-build">Share link</button>
      <button type="button" class="button" data-action="export" id="export-build">Export</button>
      <button type="button" class="button primary" data-action="save-preset" id="save-preset">Save preset</button>
    </div>
  </div>
  <div class="editor-toolbar">
    <nav class="tabs" aria-label="Character details">
      ${sections.map(([id, label]) => `<button type="button" id="tab-${id}" data-action="editor-tab" data-id="${id}" ${pressed(tab === id)}>${label}</button>`).join("")}
    </nav>
    ${tab === "traits" ? traitToolbar(query, filter) : ""}
  </div>
  <div class="editor-grid ${tab === "traits" ? "traits-workspace" : "detail-workspace"}">
    ${occupationPanel(build, tab === "traits")}
    <section class="editor-panel ${tab === "traits" ? "" : "card"}" aria-label="Character details">
      ${tab === "appearance" ? appearancePanel(character, clothesOpen)
        : tab === "skills" ? skillEditor(build, character)
          : `<div class="trait-list" id="trait-list">${renderTraits(build, rules, query, filter)}</div>`}
    </section>
    <aside class="editor-side" aria-label="Build summary">
      ${renderSidebar(build, character, presets, presetId, mode)}
    </aside>
  </div>`;
}

function rosterCard(members) {
  return `<section class="card roster-card" aria-labelledby="roster-heading">
    <div class="card-heading"><h2 id="roster-heading">Roster</h2><span class="small subtle">${members.length} ${members.length === 1 ? "player" : "players"}</span></div>
    ${members.length ? `<ul class="roster-list">${members.map(({ id, name, build }) => `<li>
      <button type="button" class="roster-member" data-action="edit-player" id="player-${html(id)}" data-id="${html(id)}">
        <span class="member-initial" aria-hidden="true">${html(Array.from(name)[0]?.toUpperCase() ?? "?")}</span>
        <span><strong>${html(name)}</strong><small>${html(build.occupation.name)}</small>
          ${!build.valid ? '<small class="issue">Needs build changes</small>' : ""}</span>
        <span class="member-arrow" aria-hidden="true">›</span>
      </button>
      <button type="button" class="text-button danger-text" data-action="remove-player" data-id="${html(id)}"
        aria-label="Remove ${html(name)}">Remove</button>
    </li>`).join("")}</ul>` : '<p class="empty">Add a player to start planning coverage.</p>'}
  </section>`;
}

function coverageRows(rows, filter) {
  const shown = filter === "gaps" ? rows.filter(row => row.level === 0) : rows;
  if (shown.length === 0) return '<p class="empty">Every skill is covered.</p>';
  return `<div class="coverage-table"><table>
    <caption class="sr-only">Best effective skill levels across the roster</caption>
    <thead><tr><th scope="col">Skill</th><th scope="col">Coverage</th><th scope="col">Best</th><th scope="col">Players</th></tr></thead>
    ${[...Map.groupBy(shown, row => row.group).entries()].map(([group, skills]) =>
      `<tbody><tr class="table-group"><th scope="rowgroup" colspan="4">${group}</th></tr>${skills.map(skill =>
        `<tr><th scope="row">${skill.name}</th>
          <td><span class="status ${skill.level > 0 ? "covered" : "gap"}">${skill.level > 0 ? "Covered" : "Gap"}</span></td>
          <td class="best">${skill.level}</td>
          <td class="leaders">${skill.leaders.length ? skill.leaders.map(member =>
            `<button type="button" class="text-button" data-action="edit-player" data-id="${html(member.id)}">${html(member.name)}</button>`
          ).join(", ") : "—"}</td></tr>`
      ).join("")}</tbody>`
    ).join("")}
  </table></div>`;
}

export function renderRoster(summary, filter) {
  const { rows, members, covered } = summary;
  return `<div class="page-heading">
    <div><h1>Multiplayer Planner</h1></div>
    <div class="page-actions">
      <button type="button" class="button" id="server-rules" data-action="server-rules">Server settings</button>
      <button type="button" class="button primary" id="add-player" data-action="add-player">+ Add player</button>
    </div>
  </div>
  <div class="roster-grid">
    ${rosterCard(members)}
    <section class="card coverage-card" aria-labelledby="coverage-heading">
      <div class="panel-heading">
        <div><h2 id="coverage-heading">Skill coverage</h2><p class="subtle small">Level 1 or higher covers a skill.</p></div>
        <div class="coverage-count"><strong>${covered}</strong> / ${rows.length} covered</div>
      </div>
      <div class="coverage-bar"><progress value="${covered}" max="${rows.length}" aria-label="Skills covered"></progress></div>
      <div class="coverage-toolbar"><div class="segmented" aria-label="Coverage filter">
        <button type="button" data-action="coverage-filter" id="coverage-all" data-id="all" ${pressed(filter === "all")}>All skills</button>
        <button type="button" data-action="coverage-filter" id="coverage-gaps" data-id="gaps" ${pressed(filter === "gaps")}>Gaps · ${rows.length - covered}</button>
      </div></div>
      ${coverageRows(rows, filter)}
    </section>
  </div>`;
}

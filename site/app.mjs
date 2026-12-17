import { gameVersion } from "./catalog.mjs";
import {
  changeMods, changeOccupation, characterCatalog, chooseClothing, coverage, createCharacter, createState,
  evaluate, fitAppearance, integerIn, readState, traitAvailable, traitConflict,
} from "./model.mjs";
import { mods } from "./mods.mjs";
import { html, presetOptions, renderEditor, renderRoster, renderSidebar, renderTraits } from "./render.mjs?v=mod-icons";
import { exportPreset, readShare, shareUrl } from "./transfer.mjs";
import { drawAvatar } from "./preview.mjs";

const storageKey = "pz-build-planner";
const main = document.querySelector("#content");
const dialog = document.querySelector("#dialog");
const toast = document.querySelector("#toast");
const editor = { tab: "traits", filter: "all", query: "", presetId: "", clothesOpen: true };

let state = createState();
let screen = "draft";
let playerId = "";
let avatarAngle = Math.PI;
let shared = null;
let coverageFilter = "all";
let storageProblem = "";
let linkProblem = "";
let toastTimeout;
let exportEntry = "";

function load() {
  let saved;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {
    storageProblem = "unavailable";
    return;
  }
  try {
    state = readState(saved);
    storageProblem = "";
  } catch {
    storageProblem = "unreadable";
  }
}

function persist() {
  if (storageProblem === "unreadable") return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    storageProblem = "";
  } catch {
    storageProblem = "unavailable";
  }
}

function player(id = playerId) {
  return state.players.find(member => member.id === id);
}

function context() {
  if (screen === "player") return { ...player(), rules: state.rules };
  if (screen === "shared") return shared;
  return { name: "", rules: null, character: state.draft };
}

function suggestedName() {
  const { name, character } = context();
  const { firstName, lastName } = character.appearance;
  return name || [firstName.trim(), lastName.trim()].filter(Boolean).join(" ")
    || evaluate(character).occupation.name;
}

function showToast(message) {
  clearTimeout(toastTimeout);
  toast.hidden = false;
  toast.textContent = message;
  toastTimeout = setTimeout(() => { toast.hidden = true; }, 4200);
}

function notices() {
  let result = "";
  if (storageProblem === "unavailable") result += '<p class="notice" role="status">Browser storage is unavailable. Edits are available for this session.</p>';
  if (storageProblem === "unreadable") {
    result += `<div class="notice" role="status">
      <span>Saved planner data could not be read. Use this session or replace the saved data.</span>
      <button type="button" class="text-button" data-action="reset-storage">Replace saved data</button>
    </div>`;
  }
  if (linkProblem) result += `<p class="notice" role="alert">${html(linkProblem)}</p>`;
  return result;
}

function render(focusId, keepScroll = true) {
  if (screen === "player" && !player()) screen = "roster";
  const focused = focusId ?? (main.contains(document.activeElement) ? document.activeElement.id : "");
  const previousClothes = document.querySelector("#starting-clothes");
  if (previousClothes && keepScroll) editor.clothesOpen = previousClothes.open;
  const scrollPositions = new Map(keepScroll
    ? Array.from(main.querySelectorAll("[data-menu-scroll]"), menu => [menu.dataset.menuScroll, menu.scrollTop])
    : []);
  const rosterActive = screen === "roster" || screen === "player";
  for (const [id, active] of [["nav-character", !rosterActive], ["nav-multiplayer", rosterActive]]) {
    const button = document.getElementById(id);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  if (screen === "roster") {
    main.innerHTML = notices() + renderRoster(coverage(state.players, state.rules), coverageFilter);
  } else {
    const { name, rules, character } = context();
    main.innerHTML = notices() + renderEditor({ name, rules, character, mode: screen, presets: state.presets, ...editor });
    const select = document.querySelector("#preset-choice");
    if (select) select.value = editor.presetId;
    for (const menu of main.querySelectorAll("[data-menu-scroll]")) {
      if (scrollPositions.has(menu.dataset.menuScroll)) {
        menu.scrollTop = scrollPositions.get(menu.dataset.menuScroll);
      } else if (menu.dataset.menuScroll === "occupations") {
        const choice = menu.querySelector("input:checked")?.parentElement;
        if (choice && choice.getBoundingClientRect().bottom > menu.getBoundingClientRect().bottom) {
          menu.scrollTop = choice.getBoundingClientRect().top - menu.getBoundingClientRect().top;
        }
      }
    }
    drawAvatar(document.querySelector("#avatar"), character.appearance, avatarAngle);
  }
  if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
}

function setScreen(next, id = "") {
  if (next !== "shared" && location.hash.startsWith("#build=")) {
    history.replaceState(null, "", location.pathname + location.search);
  }
  if (next !== "shared") shared = null;
  screen = next;
  playerId = id;
  avatarAngle = Math.PI;
  Object.assign(editor, { tab: "traits", filter: "all", query: "", presetId: "", clothesOpen: true });
  render("content", false);
  window.scrollTo(0, 0);
}

function updateCharacter(edit, focusId) {
  const { character } = context();
  edit(character);
  if (screen !== "shared") persist();
  render(focusId);
}

function refreshSidebar() {
  const { character, rules } = context();
  const sidebar = document.querySelector(".editor-side");
  sidebar.innerHTML = renderSidebar(evaluate(character, rules), character, state.presets, editor.presetId, screen);
  const select = document.querySelector("#preset-choice");
  if (select) select.value = editor.presetId;
}

function showDialog(title, body, className = "") {
  dialog.className = className;
  dialog.innerHTML = `<div class="dialog-heading"><h2 id="dialog-title">${html(title)}</h2>
    <button type="button" class="icon-button" data-action="dismiss" aria-label="Close dialog">×</button></div>${body}`;
  dialog.showModal();
}

function formDialog(title, body, label, onSubmit, destructive = false) {
  showDialog(title, `<form class="dialog-form">
    ${body}<p class="issue" id="form-error" role="alert" hidden></p>
    <div class="dialog-actions"><button type="button" class="button" data-action="dismiss">Cancel</button>
      <button type="submit" class="button ${destructive ? "danger" : "primary"}">${html(label)}</button></div>
  </form>`);
  const form = dialog.querySelector("form");
  form.addEventListener("submit", event => {
    event.preventDefault();
    try {
      const after = onSubmit(new FormData(form));
      dialog.close();
      if (after) after();
      else render();
    } catch (error) {
      const message = document.querySelector("#form-error");
      message.textContent = error.message;
      message.hidden = false;
    }
  });
  form.querySelector(destructive ? "button[data-action=dismiss]" : "input, select, button[type=submit]")?.focus();
}

function requireName(data) {
  const name = String(data.get("name") ?? "").trim();
  if (!name) throw new Error("Enter a name.");
  return name;
}

function addPlayer() {
  formDialog("Add player", `<label>Player name<input name="name" maxlength="64" required></label>
    ${state.presets.length ? `<label>Starting preset<select name="preset">${presetOptions(state.presets, "Custom Occupation")}</select></label>` : ""}`,
  "Add player", data => {
    const name = requireName(data);
    const preset = state.presets.find(item => item.id === data.get("preset"));
    const id = crypto.randomUUID();
    state.players.push({ id, name, character: preset ? structuredClone(preset.character) : createCharacter() });
    persist();
    return () => setScreen("player", id);
  });
}

function serverSettings() {
  const rules = state.rules;
  formDialog("Server settings", `<label>Free trait points
    <input name="freePoints" type="number" min="-100" max="100" step="1" required value="${rules.freePoints}">
    </label>
    <label>Negative trait penalty<select name="penalty">
      ${["None", "1 point per 3 negative traits", "1 point per 2 negative traits", "1 point per negative trait after the first"]
        .map((name, index) => `<option value="${index + 1}"${index + 1 === rules.penalty ? " selected" : ""}>${name}</option>`).join("")}
    </select></label>
    <label class="check"><input name="sleepAllowed" type="checkbox"${rules.sleepAllowed ? " checked" : ""}>Sleep allowed</label>
    <label class="check"><input name="sleepNeeded" type="checkbox"${rules.sleepNeeded ? " checked" : ""}>Sleep needed</label>
    <p class="subtle small">Both sleep settings must be enabled for sleep-dependent traits.</p>`, "Save settings", data => {
    state.rules = {
      freePoints: Number(data.get("freePoints")),
      penalty: Number(data.get("penalty")),
      sleepAllowed: data.has("sleepAllowed"),
      sleepNeeded: data.has("sleepNeeded"),
    };
    persist();
  });
}

function buildMods() {
  const enabled = context().character.mods ?? [];
  formDialog("Character mods", Array.from(mods, ([id, mod]) =>
    `<label class="check"><input name="mods" type="checkbox" value="${html(id)}"${enabled.includes(id) ? " checked" : ""}>${html(mod.name)}</label>`
  ).join("") + '<p class="subtle small">Disabling a mod can remove its traits, occupation and clothing from this character.</p>',
  "Apply mods", data => {
    const removed = changeMods(context().character, data.getAll("mods"));
    if (screen !== "shared") persist();
    if (removed.length) showToast("Removed selections: " + removed.join(", ") + ".");
  });
}

function savePreset() {
  formDialog("Save preset", `<label>Preset name<input name="name" maxlength="64" required value="${html(suggestedName())}"></label>`,
  "Save preset", data => {
    const name = requireName(data);
    if (state.presets.some(preset => preset.name.toLowerCase() === name.toLowerCase())) {
      throw new Error("Choose a different name. A preset already uses this one.");
    }
    const id = crypto.randomUUID();
    state.presets.push({ id, name, character: structuredClone(context().character) });
    editor.presetId = id;
    persist();
    showToast("Preset saved.");
  });
}

function applyPreset() {
  const preset = state.presets.find(item => item.id === editor.presetId);
  if (!preset) return;
  if (screen === "player") player().character = structuredClone(preset.character);
  else if (screen === "shared") shared.character = structuredClone(preset.character);
  else state.draft = structuredClone(preset.character);
  if (screen !== "shared") persist();
  render();
  showToast("Preset applied.");
}

function deletePreset() {
  const preset = state.presets.find(item => item.id === editor.presetId);
  if (!preset) return;
  formDialog("Delete preset?", `<p>Remove ${html(preset.name)} from saved presets.</p>`, "Delete preset", () => {
    state.presets = state.presets.filter(item => item.id !== preset.id);
    editor.presetId = "";
    persist();
  }, true);
}

function toggleTrait(id, focusId) {
  const { character, rules } = context();
  if (character.traits.includes(id)) {
    updateCharacter(draft => {
      draft.traits = draft.traits.filter(trait => trait !== id);
      const removed = fitAppearance(draft);
      if (removed.length) showToast("Removed unavailable clothes: " + removed.join(", ") + ".");
    }, focusId?.startsWith("remove-") ? "trait-" + encodeURIComponent(id) : focusId);
    return;
  }
  const build = evaluate(character, rules);
  const entries = build.catalog.traits;
  const trait = entries.get(id);
  if (!trait || trait.free || !traitAvailable(id, rules, entries)
    || [...build.traits, ...build.grants].some(item => traitConflict(id, item.id, entries))) return;
  updateCharacter(draft => draft.traits.push(id), focusId);
}

async function copyField(field, message) {
  try {
    await navigator.clipboard.writeText(field.value);
    showToast(message);
  } catch {
    field.focus();
    field.select();
    showToast("Select and copy the text to share it.");
  }
}

function showShare() {
  const { character, rules } = context();
  const url = shareUrl(location.href, suggestedName(), character, rules);
  showDialog("Share character", `<div class="dialog-form">
    <label>Build link<input type="url" id="share-url" value="${html(url)}" readonly></label>
    <p class="subtle small">Anyone with the link can open a copy of this build and appearance.</p>
    <div class="dialog-actions"><button type="button" class="button primary" data-action="copy-link">Copy link</button></div>
  </div>`);
  dialog.querySelector("#share-url").focus();
}

function showExport() {
  exportEntry = "";
  const requiredMods = new Set((context().character.mods ?? []).flatMap(id => {
    const mod = mods.get(id);
    return [...(mod.requires ?? []), mod.name];
  }));
  showDialog("Export to Project Zomboid", `<div class="dialog-form">
    <label>In-game preset name<input id="export-name" maxlength="64" value="${html(suggestedName())}"></label>
    ${requiredMods.size ? `<p class="subtle small">Enable ${html([...requiredMods].join(", "))} in the game before loading the build.</p>` : ""}
    <div class="export-buttons">
      <button type="button" class="button primary" data-action="download" data-id="build">Download build</button>
      <button type="button" class="button" data-action="download" data-id="appearance">Download appearance</button>
    </div>
    <p class="issue" id="export-error" role="alert" hidden></p>
    <div id="export-entry" hidden><label>Preset entry<textarea id="export-text" rows="3" readonly></textarea></label>
      <button type="button" class="text-button" data-action="copy-entry">Copy preset entry</button>
    </div>
    <details class="transfer-help" open>
      <summary>Install the preset in the game</summary>
      <ol>
        <li>Close the game. Open <code>%UserProfile%\\Zomboid\\Lua</code> on Windows or <code>~/Zomboid/Lua</code> on macOS or Linux.</li>
        <li>Back up your preset files. If the matching file is absent, copy the download into that folder. For an existing file, append only the preset entry on a new line under a unique name. Keep a single <code>VERSION=1</code> header in <code>saved_outfits.txt</code>.</li>
        <li>Start character creation. Load the build on the occupation and trait screen and the outfit on the appearance screen.</li>
      </ol>
      <p class="subtle small">Entered skill levels are available in the planner and share links.</p>
    </details>
  </div>`, "export-dialog");
  dialog.querySelector("#export-name").focus();
}

function download(kind) {
  const error = document.querySelector("#export-error");
  error.hidden = true;
  try {
    const file = exportPreset(kind, document.querySelector("#export-name").value, context().character);
    exportEntry = file.entry;
    document.querySelector("#export-text").value = exportEntry;
    document.querySelector("#export-entry").hidden = false;
    const url = URL.createObjectURL(new Blob([file.contents], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = file.filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Downloaded " + file.filename + ".");
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
  }
}

const actions = {
  skip: () => main.focus(),
  character: () => setScreen("draft"),
  multiplayer: () => setScreen("roster"),
  "add-player": addPlayer,
  "edit-player": button => setScreen("player", button.dataset.id),
  "rename-player": () => {
    const member = player();
    formDialog("Rename player", `<label>Player name<input name="name" maxlength="64" required value="${html(member.name)}"></label>`,
      "Save name", data => {
        const current = state.players.find(item => item.id === member.id);
        if (!current) throw new Error("This player is no longer on the roster.");
        current.name = requireName(data);
        persist();
      });
  },
  "remove-player": button => {
    const member = player(button.dataset.id);
    if (!member) return;
    formDialog("Remove player?", `<p>Remove ${html(member.name)} from the roster.</p>`, "Remove player", () => {
      state.players = state.players.filter(item => item.id !== member.id);
      persist();
      return () => screen === "roster" ? render("add-player") : setScreen("roster");
    }, true);
  },
  "server-rules": serverSettings,
  "build-mods": buildMods,
  "coverage-filter": button => {
    coverageFilter = button.dataset.id;
    render(button.id);
  },
  "editor-tab": button => {
    editor.tab = button.dataset.id;
    render("tab-" + editor.tab);
  },
  "turn-avatar": button => {
    avatarAngle += Number(button.dataset.id) * Math.PI / 4;
    drawAvatar(document.querySelector("#avatar"), context().character.appearance, avatarAngle);
  },
  "trait-filter": button => {
    editor.filter = button.dataset.id;
    render(button.id, false);
  },
  trait: button => toggleTrait(button.dataset.id, button.id),
  "trait-info": button => {
    const detail = button.popoverTargetElement;
    detail.showPopover({ source: button });
    detail.focus({ preventScroll: true });
  },
  body: button => updateCharacter(character => {
    character.appearance.body = button.dataset.id;
    fitAppearance(character);
  }, button.id),
  swatch: button => updateCharacter(character => {
    character.appearance[button.dataset.field] = Number(button.dataset.id);
  }, button.id),
  "clear-levels": () => updateCharacter(character => { character.levels = {}; }, "tab-skills"),
  "save-preset": savePreset,
  "apply-preset": applyPreset,
  "delete-preset": deletePreset,
  share: showShare,
  "copy-link": () => copyField(document.querySelector("#share-url"), "Build link copied."),
  "use-shared": () => formDialog("Use as your build?", "<p>Replace your current draft with this shared character.</p>",
    "Use shared build", () => {
      state.draft = structuredClone(shared.character);
      persist();
      return () => setScreen("draft");
    }),
  export: showExport,
  download: button => download(button.dataset.id),
  "copy-entry": () => copyField(document.querySelector("#export-text"), "Preset entry copied."),
  dismiss: () => dialog.close(),
  "reset-storage": () => formDialog("Replace saved planner data?", "<p>Use the current session as your saved planner data.</p>",
    "Replace saved data", () => {
      storageProblem = "";
      persist();
    }, true),
};

document.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (button && !button.disabled) actions[button.dataset.action]?.(button);
});

function hoverTrait(event) {
  if (event.pointerType === "touch") return;
  const row = event.target.closest("[data-trait-row]");
  if (!row || row.contains(event.relatedTarget)) return;
  const detail = row.querySelector(".trait-detail");
  if (event.type === "pointerover") {
    detail.showPopover({ source: row.querySelector(".trait-info") });
  } else if (!detail.contains(document.activeElement)) {
    detail.hidePopover();
  }
}

main.addEventListener("pointerover", hoverTrait);
main.addEventListener("pointerout", hoverTrait);
main.addEventListener("beforetoggle", event => {
  const detail = event.target;
  if (event.newState !== "open" || !detail.classList.contains("trait-detail")) return;
  const { left, right, top, bottom } = detail.parentElement.getBoundingClientRect();
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const sideRoom = Math.max(left, width - right);
  const beside = sideRoom >= 256;
  const above = top > height - bottom;
  const cardWidth = Math.min(336, (beside ? sideRoom : width) - 16);
  const cardLeft = beside ? (left > width - right ? left - cardWidth : right)
    : Math.min(Math.max(8, left), width - cardWidth - 8);
  const inset = Math.max(0, above ? height - (beside ? bottom : top) : (beside ? top : bottom));
  detail.style.width = `${cardWidth}px`;
  detail.style.left = `${cardLeft}px`;
  detail.style.top = above ? "auto" : `${inset}px`;
  detail.style.bottom = above ? `${inset}px` : "auto";
  detail.style.maxHeight = `${Math.min(420, height - inset - 8)}px`;
}, true);

document.addEventListener("scroll", event => event.target.querySelector(".trait-detail:popover-open")?.hidePopover(), true);
window.addEventListener("resize", () => main.querySelector(".trait-detail:popover-open")?.hidePopover());

main.addEventListener("input", event => {
  const target = event.target;
  if (target.id === "trait-search") {
    editor.query = target.value;
    const { rules, character } = context();
    const list = document.querySelector("#trait-list");
    list.innerHTML = renderTraits(evaluate(character, rules), rules, editor.query, editor.filter);
  }
  if (target.dataset.tint) {
    const look = context().character.appearance;
    look.clothes[target.dataset.tint].tint = target.value;
    drawAvatar(document.querySelector("#avatar"), look, avatarAngle);
  }
  if (target.id === "appearance-pitch") document.querySelector("#pitch-value").textContent = target.value;
  if (target.id === "appearance-firstName" || target.id === "appearance-lastName") {
    context().character.appearance[target.dataset.appearance] = target.value;
    if (screen !== "shared") persist();
  }
});

main.addEventListener("change", event => {
  const target = event.target;
  const { id, dataset, value } = target;
  if (id === "occupation" || dataset.occupation !== undefined) {
    updateCharacter(character => {
      const { traits } = characterCatalog(character);
      const removed = changeOccupation(character, value).map(trait => traits.get(trait).name);
      removed.push(...fitAppearance(character));
      if (removed.length) showToast("Removed incompatible selections: " + removed.join(", ") + ".");
    }, id);
  } else if (id === "preset-choice") {
    editor.presetId = value;
    document.querySelector("#apply-preset").disabled = !value;
    document.querySelector("#delete-preset").disabled = !value;
  } else if (dataset.level) {
    const character = context().character;
    if (!target.validity.valid || (value !== "" && !integerIn(Number(value), 0, 10))) {
      target.value = character.levels[dataset.level] ?? "";
      showToast("Enter a whole skill level from 0 to 10.");
      return;
    }
    if (value === "") delete character.levels[dataset.level];
    else character.levels[dataset.level] = Number(value);
    if (screen !== "shared") persist();
    refreshSidebar();
  } else if (dataset.clothing) {
    updateCharacter(character => chooseClothing(character, dataset.clothing, value), id);
  } else if (dataset.variant) {
    updateCharacter(character => { character.appearance.clothes[dataset.variant].variant = Number(value); }, id);
  } else if (dataset.tint || id === "appearance-pitch") {
    if (id === "appearance-pitch") context().character.appearance.pitch = Number(value);
    else context().character.appearance.clothes[dataset.tint].tint = value;
    if (screen !== "shared") persist();
  } else if (dataset.appearance && !["firstName", "lastName"].includes(dataset.appearance)) {
    updateCharacter(character => {
      character.appearance[dataset.appearance] = target.type === "checkbox" ? target.checked : value;
    }, id);
  }
});

function openLink() {
  try {
    const snapshot = readShare(location.hash);
    linkProblem = "";
    if (snapshot) {
      shared = snapshot;
      setScreen("shared");
      return;
    }
  } catch (error) {
    linkProblem = error.message;
  }
  render();
}

window.addEventListener("hashchange", openLink);
window.addEventListener("storage", event => {
  if (event.key === storageKey || event.key === null) {
    load();
    if (!state.presets.some(preset => preset.id === editor.presetId)) editor.presetId = "";
    if (screen === "player" && !player()) setScreen("roster");
    else render();
  }
});

document.querySelector("#game-version").textContent = "Build " + gameVersion;
load();
openLink();

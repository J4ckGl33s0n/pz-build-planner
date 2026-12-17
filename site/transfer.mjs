import { appearanceCatalog, gameVersion } from "./catalog.mjs";
import { isCharacter, isRules, record } from "./model.mjs";

export function validPresetName(name) {
  return name.trim().length > 0 && name.length <= 64 && !/[/:;"\\\x00-\x1f\x7f]/.test(name);
}

function validCharacterName(name) {
  return !/[:;|=\x00-\x1f\x7f]/.test(name);
}

function nativeRgb(channels) {
  return channels.map(channel => String(Number((channel / 255).toFixed(6)))).join(",");
}

function tintRgb(hex) {
  return nativeRgb([1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16)));
}

export function exportPreset(kind, name, character) {
  name = name.trim();
  if (!validPresetName(name)) throw new Error("Use a preset name without slashes, colons, semicolons or quotes.");
  if (!isCharacter(character)) throw new Error("Review the character's appearance and skill selections before exporting.");
  if (kind === "build") {
    const ids = [character.occupation, ...character.traits].map(id => id.split(":").at(-1));
    const entry = name + ":" + ids.join(";") + ";";
    return { filename: "saved_builds.txt", entry, contents: entry + "\n" };
  }

  const look = character.appearance;
  const first = look.firstName.trim();
  const last = look.lastName.trim();
  if (Boolean(first) !== Boolean(last) || !validCharacterName(first) || !validCharacterName(last)) {
    throw new Error("Enter both character names or leave both blank. Use names without colons, semicolons, pipes or equals signs.");
  }
  const fields = [
    ["gender", look.body === "female" ? 1 : 2],
    ["skincolor", appearanceCatalog.skin[look.skin].join(",")],
  ];
  if (first) fields.push(["name", first + "|" + last]);
  fields.push(
    ["hair", look.hair + "|" + nativeRgb(appearanceCatalog.hairColors[look.hairColor])],
    ["stubble", look.stubble ? 1 : 2],
  );
  if (look.body === "male") {
    fields.push(
      ["chesthair", look.chestHair ? 1 : 2],
      ["beard", look.beard],
      ["beardstubble", look.beardStubble ? 1 : 2],
    );
  }
  fields.push(["voiceStyle", look.voice], ["voicePitch", look.pitch]);
  for (const [slot, piece] of Object.entries(look.clothes)) {
    const garment = appearanceCatalog.garments[piece.item];
    const variant = garment.tint ? tintRgb(piece.tint) : garment.variants ? piece.variant : "";
    fields.push([slot, variant === "" ? piece.item : piece.item + "|" + variant]);
  }

  const entry = name + ":" + fields.map(([key, value]) => key + "=" + value + ";").join("");
  return { filename: "saved_outfits.txt", entry, contents: "VERSION=1\n" + entry + "\n" };
}

export function shareUrl(page, name, character, rules) {
  const snapshot = { version: 1, game: gameVersion, name, character, rules };
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
  const binary = Array.from(bytes, byte => String.fromCharCode(byte)).join("");
  const url = new URL("./", page);
  url.hash = "build=" + btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return url.href;
}

export function readShare(hash) {
  if (!hash.startsWith("#build=")) return null;
  const value = hash.slice(7);
  if (value.length > 12000 || !/^[\w-]+$/.test(value)) throw new Error("This build link is incomplete or invalid.");
  let snapshot;
  try {
    const binary = atob(value.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, letter => letter.charCodeAt(0));
    snapshot = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error("This build link could not be read.");
  }
  if (!record(snapshot) || snapshot.version !== 1 || snapshot.game !== gameVersion) {
    throw new Error("This link is for a different planner or game version.");
  }
  if (typeof snapshot.name !== "string" || snapshot.name.length > 64
    || !isCharacter(snapshot.character) || (snapshot.rules !== null && !isRules(snapshot.rules))) {
    throw new Error("This build link contains an invalid character.");
  }
  return snapshot;
}

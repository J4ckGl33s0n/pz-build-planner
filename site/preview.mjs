import { drawAvatar as drawIllustration } from "./avatar.mjs";
import { appearanceCatalog } from "./catalog.mjs";

const vertex = `
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform vec2 direction;
uniform float aspect;
varying vec2 coords;
varying float light;

void main() {
  mat2 rotate = mat2(direction.x, direction.y, -direction.y, direction.x);
  vec2 turn = rotate * position.xy;
  float height = position.z - 0.52;
  gl_Position = vec4(turn.x * 1.72 / aspect, (height + turn.y * 0.12) * 1.72,
                     turn.y - height * 0.12, 1.0);
  vec3 surface = normalize(vec3(rotate * normal.xy, normal.z));
  light = 0.69 + 0.31 * max(0.0, dot(surface, normalize(vec3(-0.4, -0.7, 0.6))));
  coords = uv;
}
`;
const fragment = `
precision mediump float;
uniform sampler2D image;
varying vec2 coords;
varying float light;

void main() {
  vec4 pixel = texture2D(image, coords);
  if (pixel.a < 0.08) discard;
  gl_FragColor = vec4(pixel.rgb * light, pixel.a);
}
`;

function createRenderer(width, height) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const gl = canvas.getContext("webgl", { antialias: true });
  if (!gl) throw new Error("WebGL unavailable");
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  for (const [name, size, offset] of [["position", 3, 0], ["normal", 3, 12], ["uv", 2, 24]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 32, offset);
  }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1f(gl.getUniformLocation(program, "aspect"), width / height);
  const textureCanvas = () => Object.assign(document.createElement("canvas"), { width: 512, height: 512 }).getContext("2d");
  return { canvas, gl, direction: gl.getUniformLocation(program, "direction"),
    textureContext: textureCanvas(), tintContext: textureCanvas() };
}

async function loadAssets() {
  const response = await fetch(new URL("./preview.bin", import.meta.url));
  if (!response.ok) throw new Error(`Preview asset unavailable (${response.status})`);
  return decodePreview(await response.arrayBuffer());
}

export function decodePreview(buffer) {
  const end = buffer.byteLength - 4;
  const start = new DataView(buffer).getUint32(end, true);
  const manifest = new TextDecoder().decode(new Uint8Array(buffer, start, end - start));
  return { ...JSON.parse(manifest), buffer };
}

let assetRequest;
let renderer;
const images = new Map();
const renders = new WeakMap();

function bitmap({ textures, buffer }, key) {
  if (!images.has(key)) {
    const [start, length] = textures[key];
    images.set(key, createImageBitmap(new Blob([new Uint8Array(buffer, start, length)], { type: "image/png" })));
  }
  return images.get(key);
}

function paint(ctx, image, tint, tintCanvas) {
  const { width, height } = ctx.canvas;
  if (!tint) {
    ctx.drawImage(image, 0, 0, width, height);
    return;
  }
  tintCanvas.clearRect(0, 0, width, height);
  tintCanvas.drawImage(image, 0, 0, width, height);
  tintCanvas.globalCompositeOperation = "multiply";
  tintCanvas.fillStyle = tint;
  tintCanvas.fillRect(0, 0, width, height);
  tintCanvas.globalCompositeOperation = "destination-in";
  tintCanvas.drawImage(image, 0, 0, width, height);
  tintCanvas.globalCompositeOperation = "source-over";
  ctx.drawImage(tintCanvas.canvas, 0, 0);
}

function appearanceParts(assets, look) {
  const { body } = look;
  const skin = assets.bodies[body];
  const hairTint = `rgb(${appearanceCatalog.hairColors[look.hairColor].join(",")})`;
  const layers = [{ texture: (look.chestHair && skin.chestHair || skin.skin)[look.skin] }];
  const meshes = [];
  const masks = new Set();
  const outfit = Object.values(look.clothes).map(piece => ({ piece, garment: assets.garments[piece.item] }))
    .sort((a, b) => a.garment.order - b.garment.order);
  const hat = outfit.findLast(({ garment }) => garment.hat)?.garment.hat;
  const hideBeard = hat === "nobeard" || hat === "nohairnobeard";
  if (look.stubble) layers.push({ texture: skin.stubble, tint: hairTint });
  if (look.beardStubble && body === "male" && !hideBeard) {
    layers.push({ texture: assets.beardStubble, tint: hairTint });
  }
  for (const { piece, garment } of outfit) {
    const texture = garment.textures[(piece.variant ?? 1) - 1];
    const mesh = garment.meshes?.[body];
    (mesh ? meshes : layers).push({ mesh, texture, tint: piece.tint });
    if (mesh && garment.masks) for (const mask of garment.masks) masks.add(mask);
  }
  const styles = assets.hair[body];
  const hair = styles[styles[look.hair].alternates?.[hat] ?? look.hair];
  if (hair?.mesh && hat !== "nohairnobeard") meshes.push({ ...hair, tint: hairTint });
  const beard = body === "male" && assets.beard[look.beard];
  if (beard?.mesh && !hideBeard) meshes.push({ ...beard, tint: hairTint });
  layers.push(...Array.from(masks, texture => ({ texture, mask: true })));
  return [{ mesh: skin.mesh, layers }, ...meshes.map(part => ({ mesh: part.mesh, layers: [part] }))];
}

function renderParts(target, assets, parts, angle) {
  const { canvas, gl, direction, textureContext, tintContext } = renderer;
  const { width, height } = textureContext.canvas;
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniform2f(direction, Math.cos(angle), Math.sin(angle));
  for (const { mesh, layers } of parts) {
    textureContext.clearRect(0, 0, width, height);
    for (const { image, tint, mask } of layers) {
      textureContext.globalCompositeOperation = mask ? "destination-out" : "source-over";
      paint(textureContext, image, tint, tintContext);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textureContext.canvas);
    const [offset, vertices, indices] = assets.models[mesh];
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(assets.buffer, offset, vertices * 8), gl.STREAM_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(assets.buffer, offset + vertices * 32, indices), gl.STREAM_DRAW);
    gl.drawElements(gl.TRIANGLES, indices, gl.UNSIGNED_SHORT, 0);
  }
  const ctx = target.getContext("2d");
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(canvas, 0, 0);
}

export async function drawAvatar(canvas, look, angle) {
  if (!canvas) return;
  const request = {};
  renders.set(canvas, request);
  const current = () => canvas.isConnected && renders.get(canvas) === request;
  const status = canvas.parentElement.querySelector("[role=status]");
  try {
    if (!renderer || renderer.gl.isContextLost()) renderer = createRenderer(canvas.width, canvas.height);
    assetRequest ??= loadAssets().catch(error => {
      assetRequest = undefined;
      throw error;
    });
    const snapshot = structuredClone(look);
    const assets = await assetRequest;
    if (!current()) return;
    const parts = appearanceParts(assets, snapshot);
    await Promise.all(parts.flatMap(({ layers }) => layers.map(async layer => {
      layer.image = await bitmap(assets, layer.texture);
    })));
    if (!current()) return;
    renderParts(canvas, assets, parts, angle);
    status.textContent = "In-game character model";
    for (const button of status.parentElement.querySelectorAll("button")) button.disabled = false;
  } catch (error) {
    if (!current()) return;
    drawIllustration(canvas, look);
    status.textContent = "Illustrated preview";
    for (const button of status.parentElement.querySelectorAll("button")) button.disabled = true;
    console.warn("Character preview unavailable", error);
  }
}

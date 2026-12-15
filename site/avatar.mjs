import { appearanceCatalog as catalog } from "./catalog.mjs";

function shade(hex, amount) {
  const values = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16));
  return "rgb(" + values.map(value => Math.min(255, Math.max(0, value + amount))).join(",") + ")";
}

function hex(rgb) {
  return "#" + rgb.map(value => value.toString(16).padStart(2, "0")).join("");
}

function apparel(look, slots, fallback) {
  const piece = slots.map(slot => look.clothes[slot]).find(Boolean);
  if (!piece) return fallback;
  if (piece.tint) return piece.tint;
  const name = catalog.garments[piece.item].name.toLowerCase();
  if (/denim|jeans/.test(name)) return "#536577";
  if (/army|camo|military/.test(name)) return "#546147";
  if (/leather|brown|boots/.test(name)) return "#654c39";
  if (/white|medical/.test(name)) return "#c8c4ac";
  return ["#5c6557", "#8d6d5d", "#536578", "#827449"][(piece.variant ?? 1) % 4];
}

export function drawAvatar(canvas, look) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(canvas.width / 300, canvas.height / 400);

  const skin = hex(catalog.skin[look.skin].map(value => Math.round(value * 255)));
  const hairColor = hex(catalog.hairColors[look.hairColor]);
  const topSlots = ["Jacket", "Sweater", "Vest", "TorsoExtraVest", "Dress", "LongDress", "Shirt", "Tshirt", "TankTop"];
  const shirt = apparel(look, topSlots, "#b2a48b");
  const trousers = apparel(look, ["Skirt", "Pants", "Shorts"], "#786b5d");
  const footwear = apparel(look, ["Shoes"], "#48483e");
  const outerwear = topSlots.slice(0, 4).some(slot => look.clothes[slot]);
  const skirt = look.clothes.Skirt || look.clothes.Dress || look.clothes.LongDress;
  const shortLegs = !skirt && /short/i.test(look.clothes.Pants?.item ?? "");
  const shoulder = look.body === "female" ? 40 : 47;
  const ink = "#252722";
  const hair = look.hair.toLowerCase();
  const longHair = /long|braid|pony|bob|belle|holly|mullet/.test(hair);
  const bald = hair === "bald" || /shav|buzz/.test(hair);

  function form(fill, path, stroke = ink, width = 1.6) {
    const shape = new Path2D(path);
    ctx.fillStyle = fill;
    ctx.fill(shape);
    if (stroke) {
      ctx.lineWidth = width;
      ctx.lineJoin = "round";
      ctx.strokeStyle = stroke;
      ctx.stroke(shape);
    }
  }

  function oval(x, y, width, height, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, width, height, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  oval(150, 374, 67, 8, "#0b110d70");
  if (longHair && !bald) {
    form(shade(hairColor, -16), "M116 80 Q117 43 151 45 Q188 44 188 87 L194 152 Q176 163 161 149 L136 154 Q114 158 105 146 Z");
  }
  form(shade(trousers, -6), "M116 222 L183 222 L185 260 L176 327 L177 356 L152 357 L149 292 L145 266 L140 296 L138 356 L113 356 L117 316 L113 262 Z");
  if (skirt) {
    form(shade(skin, -9), "M119 268 L143 268 L139 351 L116 352 Z M152 268 L175 268 L175 351 L152 351 Z");
    form(trousers, "M115 221 L182 221 L194 283 Q151 292 105 282 Z");
  } else if (shortLegs) {
    form(shade(skin, -9), "M115 286 L141 288 L139 354 L115 354 Z M151 288 L182 286 L176 354 L152 354 Z");
  } else {
    form(shade(trousers, 13), "M157 250 L171 250 L167 347 L155 347 Z", null);
    form(shade(trousers, 10), "M119 258 L133 255 L129 342 L117 343 Z", null);
  }
  form(footwear, "M114 350 L138 350 L138 372 L101 372 Q98 366 106 361 Z");
  form(shade(footwear, -8), "M152 350 L176 350 L188 363 Q192 366 188 372 L152 372 Z");
  form(shade(footwear, 27), "M102 371 L138 371 L137 375 L102 375 Z M152 371 L188 371 L187 375 L153 375 Z", null);

  form(shade(skin, -10), "M109 158 L118 177 L105 224 L97 251 L84 247 L88 224 L93 181 Z");
  form(shade(skin, -19), "M190 158 L181 177 L195 224 L202 251 L215 247 L213 224 L206 181 Z");
  form(skin, "M89 241 L97 244 L97 260 L92 268 L84 265 L81 255 Z");
  form(shade(skin, -13), "M203 242 L212 241 L217 254 L216 265 L208 268 L202 259 Z");
  form(shade(skin, -5), "M138 110 L164 111 L165 137 L180 149 L148 158 L123 145 L136 134 Z");
  form(shirt, "M" + (150 - shoulder) + " 146 L132 134 Q147 151 168 134 L" + (150 + shoulder) +
    " 146 L208 177 L185 188 L179 224 Q150 234 116 224 L114 188 L91 178 Z");
  form(shade(shirt, -18), "M182 158 L198 155 L207 177 L185 188 L179 224 L163 226 L173 202 Z", null);
  form(shade(shirt, 18), "M114 148 L128 142 L142 153 L127 158 L116 184 L102 178 Z", null);
  if (outerwear) {
    form(shade(shirt, -27), "M147 148 L151 151 L152 228 L147 228 Z", null);
    form(shade(shirt, 22), "M122 180 L140 178 L140 185 L122 187 Z M160 178 L176 180 L176 187 L160 185 Z", null);
  } else {
    form(shade(shirt, -12), "M135 136 Q150 150 166 136 L172 140 Q151 161 129 140 Z", null);
  }
  if (look.clothes.Belt) {
    form("#473d2d", "M116 220 Q151 225 180 220 L180 228 Q150 234 116 228 Z", null);
    form("#a68b58", "M144 221 L155 221 L155 230 L144 230 Z", ink, 1);
  }

  form(shade(skin, -12), "M118 86 Q106 82 111 98 Q113 107 121 107 L178 106 Q187 108 190 95 Q192 87 181 87 Z");
  form(skin, "M122 65 Q147 50 174 67 L182 87 L178 110 Q172 126 151 132 Q133 131 123 116 L117 91 Z");
  form(shade(skin, -14), "M165 72 L175 73 L181 90 L177 111 Q168 128 151 131 L158 122 L165 107 Z", null);
  oval(136, 94, 2.8, 2.0, ink);
  oval(164, 94, 2.8, 2.0, ink);
  form(shade(skin, -29), "M149 92 L146 105 L153 105 Z", null);
  form(shade(skin, -42), "M141 115 Q149 112 158 115 Q151 119 141 115 Z", null);
  if (!bald) {
    const longEdge = longHair ? "L177 119 L173 94 L169 78" : "Q181 82 178 99 L171 83";
    const profile = /afro|mohawk|liberty|spike/.test(hair)
      ? "M117 88 Q103 69 118 57 Q112 42 129 42 Q145 30 159 39 Q177 32 186 50 Q198 62 183 83 "
      : "M117 91 Q106 73 118 59 Q128 42 152 45 Q187 44 187 76 ";
    form(hairColor, profile + longEdge + " Q153 83 140 64 Q130 81 122 82 L122 99 Z");
    form(shade(hairColor, 23), "M122 66 Q142 45 168 54 Q149 52 128 69 Z", null);
  } else if (look.stubble || hair !== "bald") {
    form(shade(hairColor, 17), "M118 78 Q123 55 151 55 Q181 56 182 82 Q158 65 118 84 Z", null);
  }
  if (look.beard || look.beardStubble) {
    const moustache = /moustache/i.test(look.beard);
    form(shade(hairColor, look.beardStubble ? 20 : -4), moustache
      ? "M135 112 Q144 107 150 110 Q157 107 165 112 L162 116 L150 113 L139 116 Z"
      : "M123 104 L133 115 L149 117 L166 113 L178 102 Q174 131 151 136 Q130 130 123 104 Z", null);
  }
  if (look.clothes.Hat || look.clothes.FullHat) {
    const hatColor = apparel(look, ["Hat", "FullHat"], "#626b53");
    form(hatColor, "M113 75 Q114 46 149 43 Q179 43 188 72 Q147 81 113 75 Z");
    form(shade(hatColor, -15), "M107 77 Q139 68 180 72 L195 77 L183 82 Q143 77 107 82 Z");
  }
  if (look.clothes.Eyes || look.clothes.MaskEyes) {
    form("#38454190", "M123 89 L145 89 L143 98 L126 98 Z M155 89 L177 89 L174 98 L157 98 Z", ink, 1);
    form(ink, "M143 91 L157 91 L157 93 L143 93 Z", null);
  }
  ctx.restore();
}

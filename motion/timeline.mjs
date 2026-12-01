const EASE = {
  lin: (x) => x,
  io: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  i: (x) => x * x * x,
  o: (x) => 1 - Math.pow(1 - x, 3),
  whip: (x) => (x < 0.5 ? 16 * Math.pow(x, 5) : 1 - Math.pow(-2 * x + 2, 5) / 2),
  so: (x) => 1 - Math.pow(1 - x, 2),
  si: (x) => x * x,
  back: (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2),
};

// 14-second dual-variant Game Boy DMG-01 film:
// Act 1 (0–5.3s): Classic Grey 1989 + BLOCK STACK + buttons + cartridge eject + battery door
// Transform (5.3–6.5s): 360° Power-Spin + Scanline Sweep -> Clear Edition 1995 + STAR WING
// Act 2 (6.5–14.0s): Translucent Clear Edition + STAR WING macro + 93-part Explode + Implode Hero
export const BASE_DURATION = 14;

const BASE_KEYS = [
  // Tumble in: Classic Grey DMG-01
  { t: 0.0, yaw: 148, pitch: 24, roll: -26, zoom: 1.48, focus: "body", panX: 0, panY: -8, apart: 0, cartridge: 0, buttons: 0, power: 0, door: 0, clear: 0, sweep: 0, glitch: 0, glow: [0.76, 0.96, 0.62] },
  { t: 0.55, yaw: 96, pitch: 20, roll: -16, zoom: 1.56, ease: "si" },
  { t: 1.05, yaw: -8, pitch: 14, roll: -4, zoom: 1.76, ease: "lin", panY: -2 },
  { t: 1.42, yaw: -30, pitch: 14, roll: 0, zoom: 1.92, ease: "so", panY: 0, glow: [0.55, 0.52, 0.65] },
  { t: 1.52, yaw: -33, pitch: 14, roll: 0, zoom: 1.96, focus: "body", panX: 0, panY: 0, ease: "lin" },

  // Whip 1 -> Dot-Matrix Screen Macro (BLOCK STACK)
  { t: 1.76, yaw: -16, pitch: 8, roll: -3, zoom: 3.65, focus: "screen", panX: 0, panY: 4, power: 0, ease: "whip", glow: [0.5, 0.48, 0.6] },
  { t: 2.52, yaw: -24, pitch: 10, roll: -5, zoom: 4.0, focus: "screen", panX: 4, panY: -2, power: 1, ease: "lin" },

  // Whip 2 -> Controls Macro (D-Pad & Magenta A/B button press)
  { t: 2.76, yaw: -28, pitch: 12, roll: 4, zoom: 4.1, focus: "buttons", panX: -20, panY: 4, buttons: 0, ease: "whip" },
  { t: 3.12, yaw: -24, pitch: 13, roll: 5, zoom: 4.3, focus: "buttons", panX: -18, panY: 2, buttons: 1, ease: "io" },
  { t: 3.48, yaw: -20, pitch: 12, roll: 4, zoom: 4.2, focus: "buttons", panX: -16, panY: 0, buttons: 0, ease: "io" },

  // Whip 3 -> Rear View (Game Pak Eject + Battery Cover Open)
  { t: 3.74, yaw: 144, pitch: 14, roll: -2, zoom: 1.95, focus: "body", panX: 0, panY: -6, cartridge: 0, door: 0, ease: "whip", glow: [0.52, 0.5, 0.68] },
  { t: 4.55, yaw: 152, pitch: 15, roll: -2, zoom: 1.88, focus: "body", panX: 0, panY: -12, cartridge: 1, door: 1, ease: "io" },
  { t: 5.18, yaw: 158, pitch: 14, roll: 0, zoom: 1.92, focus: "body", panX: 0, panY: -4, cartridge: 0, door: 0, ease: "io" },

  // ★ SPIN-MORPH TRANSITION: Classic Grey (BLOCK STACK) -> Clear Edition (STAR WING)
  { t: 5.42, yaw: 168, pitch: 14, roll: 0, zoom: 1.95, focus: "body", panX: 0, panY: 0, clear: 0, sweep: 0, glitch: 0, ease: "lin" },
  { t: 5.88, yaw: 268, pitch: 16, roll: -6, zoom: 2.15, focus: "body", panX: 0, panY: 0, clear: 0.45, sweep: 0.48, glitch: 1, ease: "io", glow: [0.5, 0.48, 0.82] },
  { t: 6.38, yaw: 330, pitch: 14, roll: 0, zoom: 2.02, focus: "body", panX: 0, panY: 0, clear: 1, sweep: 1, glitch: 0, ease: "so", glow: [0.52, 0.5, 0.72] },

  // Clear Edition Hero Breathe (shows PCB & 4xAA right through the crystal shell!)
  { t: 7.12, yaw: 322, pitch: 16, roll: 0, zoom: 2.08, focus: "body", panX: 0, panY: 0, sweep: 1, glitch: 0, ease: "lin" },

  // Whip 4 -> Screen Macro (Game #2: STAR WING Space Shooter!)
  { t: 7.36, yaw: 344, pitch: 8, roll: 3, zoom: 3.75, focus: "screen", panX: 0, panY: 4, buttons: 0, ease: "whip", glow: [0.5, 0.48, 0.62] },
  { t: 8.32, yaw: 336, pitch: 10, roll: 5, zoom: 4.1, focus: "screen", panX: -4, panY: -2, buttons: 1, ease: "lin" },

  // Pull out to Explode Angle
  { t: 8.82, yaw: 316, pitch: 16, roll: 0, zoom: 1.85, focus: "body", panX: 0, panY: 0, buttons: 0, apart: 0, ease: "io", glow: [0.52, 0.5, 0.74] },
  { t: 8.92, apart: 0, ease: "lin" },

  // EXPLODE! (93 parts, 24 assemblies)
  { t: 9.48, yaw: 310, pitch: 18, roll: -2, zoom: 1.18, focus: "body", panX: 0, panY: -16, apart: 1, ease: "o" },
  { t: 10.65, yaw: 294, pitch: 16, roll: -2, zoom: 1.16, focus: "body", panX: 0, panY: -16, apart: 1, ease: "lin" },
  { t: 11.62, yaw: 322, pitch: 17, roll: -1, zoom: 1.18, focus: "body", panX: 0, panY: -16, apart: 1, ease: "io" },

  // IMPLODE & Snap Back Together -> Clear Edition Final Hero
  { t: 12.62, yaw: 332, pitch: 12, roll: 0, zoom: 2.02, focus: "body", panX: 0, panY: 0, apart: 0, ease: "io", glow: [0.52, 0.46, 0.76] },
  { t: 14.0, yaw: 328, pitch: 11, roll: 0, zoom: 2.12, focus: "body", panX: 0, panY: 0, apart: 0, ease: "o" },
];

const BASE_LABELS = [
  { t: 0.0, hint: "Game Boy DMG-01 · Classic Grey (1989)", readout: "90 × 32 × 148 mm · 8-bit" },
  { t: 1.65, hint: "Dot-Matrix LCD · BLOCK STACK", readout: "160 × 144 px · 4 olive shades" },
  { t: 2.68, hint: "Cross D-Pad & Magenta A / B", readout: "silicone conductive pads" },
  { t: 3.65, hint: "Game Pak Bay & 4×AA Batteries", readout: "32-pin ROM · 6V DC" },
  { t: 5.55, hint: "Morphing → Play It Loud! Clear (1995)", readout: "polycarbonate crystal shell" },
  { t: 7.25, hint: "Game #2 · STAR WING (Clear Ed.)", readout: "LR35902 SoC · 4.194 MHz" },
  { t: 8.85, hint: "Full Teardown · Clear Edition", readout: "{parts} parts · {assemblies} assemblies" },
  { t: 12.45, hint: "Game Boy DMG-01 · Clear Edition", readout: "Classic & Clear · 93 parts" },
];

const REQUESTED = typeof DATA !== "undefined" && DATA.duration ? DATA.duration : BASE_DURATION;
function retimer(keys, duration) {
  const segments = [];
  let fixed = 0;
  for (let i = 1; i < keys.length; i++) {
    const whip = keys[i].ease === "whip";
    segments.push({ a: keys[i - 1].t, b: keys[i].t, whip });
    if (whip) fixed += keys[i].t - keys[i - 1].t;
  }
  const scale = Math.max(0.35, (duration - fixed) / (BASE_DURATION - fixed));
  return (t) => {
    let out = 0;
    for (const s of segments) {
      if (t <= s.a) break;
      const part = Math.min(t, s.b) - s.a;
      out += s.whip ? part : part * scale;
    }
    return out + Math.max(0, t - BASE_DURATION) * scale;
  };
}
const RETIME = retimer(BASE_KEYS, REQUESTED);
export const DURATION = RETIME(BASE_DURATION);
export const KEYS = BASE_KEYS.map((k) => ({ ...k, t: RETIME(k.t) }));
export const LABELS = BASE_LABELS.map((l) => ({ ...l, t: RETIME(l.t) }));
const CHANNELS = ["yaw", "pitch", "roll", "zoom", "panX", "panY", "apart", ...Object.keys(FEATURE_DEFAULTS)];
const DEFAULTS = { yaw: 0, pitch: 0, roll: 0, zoom: 1, panX: 0, panY: 0, apart: 0, ...FEATURE_DEFAULTS };
function track(name) {
  const list = KEYS.filter((k) => k[name] !== void 0).map((k) => ({ t: k.t, v: k[name], ease: k.ease ?? "io" }));
  if (!list.length || list[0].t > 0) list.unshift({ t: 0, v: list.length ? list[0].v : DEFAULTS[name], ease: "lin" });
  return list;
}
const TRACKS = Object.fromEntries(CHANNELS.map((c) => [c, track(c)]));
const FOCUS = KEYS.filter((k) => k.focus !== void 0).map((k) => ({ t: k.t, v: k.focus, ease: k.ease ?? "io" }));
const GLOW = KEYS.filter((k) => k.glow !== void 0).map((k) => ({ t: k.t, v: k.glow, ease: k.ease ?? "io" }));
function sample(list, t, log = false) {
  if (t <= list[0].t) return { a: list[0].v, b: list[0].v, e: 0 };
  for (let i = 1; i < list.length; i++) {
    if (t <= list[i].t) {
      const x = (t - list[i - 1].t) / (list[i].t - list[i - 1].t || 1);
      return { a: list[i - 1].v, b: list[i].v, e: EASE[list[i].ease](x), log };
    }
  }
  const last = list[list.length - 1].v;
  return { a: last, b: last, e: 0 };
}
const mix = (a, b, e) => a + (b - a) * e;
const FRAME = typeof DATA !== "undefined" && DATA.W ? [DATA.W, DATA.H] : [540, 960];
const WIDE_FIT = Math.min(1, FRAME[0] / 540, FRAME[1] / 760);
function fitZoom(z) {
  const x = Math.max(0, Math.min(1, (z - 2.6) / 2));
  return z * Math.pow(WIDE_FIT, 1 - x * x * (3 - 2 * x));
}
export function at(t) {
  const out = {};
  for (const c of CHANNELS) {
    const { a, b, e } = sample(TRACKS[c], t);
    out[c] = c === "zoom" ? Math.exp(mix(Math.log(a), Math.log(b), e)) : mix(a, b, e);
  }
  out.zoom = fitZoom(out.zoom);
  const f = sample(FOCUS, t);
  out.focus = { a: f.a, b: f.b, e: f.e };
  const g = sample(GLOW, t);
  out.glow = g.a.map((v, i) => mix(v, g.b[i], g.e));
  let label = LABELS[0];
  for (const l of LABELS) if (t >= l.t) label = l;
  out.label = label;
  return out;
}

export const FILM = {
  fig: "Fig 1",
  title: "Game Boy DMG-01",
  radius: 158,
  label:
    "A classic 1989 Game Boy DMG-01 handheld console built from real millimetre geometry that transforms into the translucent 1995 Clear Edition, swapping from Block Stack to Star Wing before exploding into all 93 parts.",
  bounds: [
    [-70, 70],
    [-165, 175],
    [-10, 230],
  ],
};

export const FIGURE = {
  title: "Game Boy DMG-01 · Classic & Clear Edition",
  start: { yaw: -32, pitch: 14 },
  label:
    "A Game Boy DMG-01 handheld console built from {parts} solid convex parts in both Classic Grey and translucent Clear Edition: matte or crystal shell with curved corner, dot-matrix olive LCD with two pixel games (Block Stack & Star Wing), cross D-pad, magenta A and B buttons, dual green circuit boards with LR35902 CPU, four AA batteries behind a removable cover, and an ejectable Game Pak cartridge. Apart, it opens into {assemblies} assemblies.",
  keys: [
    { mark: "raised", label: "Shell & Controls: DMG / Clear casing (press V), lens, D-pad, magenta A/B" },
    { mark: "lit", label: "Electronics: LCD module, front button PCB, LR35902 CPU board, speaker" },
    { mark: "edge", label: "Rear Bays: ejectable Game Pak (ROM + save battery), 4× AA & cover" },
  ],
  caption:
    "{parts} convex parts at real 90 × 32 × 148 mm scale. Drag to turn, hover to explode into {assemblies} assemblies, or press V (Classic ↔ Clear Edition + switch game), C (cartridge), B (A/B buttons), P (power switch) and D (battery cover).",
};

export const FEATURE_DEFAULTS = { cartridge: 0, buttons: 0, power: 0, door: 0, clear: 0, sweep: 0, glitch: 0 };

export const FEATURE_KEYS = [
  { key: "v", channel: "clear", name: "clear", unit: "", values: [0, 1], ease: 0.35, tour: [0.36, 0.85], verb: "switches between Classic Grey and Clear Edition" },
  { key: "c", channel: "cartridge", name: "cartridge", unit: "", values: [0, 1], ease: 0.28, tour: [0.12, 0.32], verb: "ejects the Game Pak cartridge" },
  { key: "b", channel: "buttons", name: "A/B", unit: "", values: [0, 1], ease: 0.14, verb: "presses the A and B buttons" },
  { key: "p", channel: "power", name: "power", unit: "", values: [0, 1], ease: 0.16, verb: "slides the power switch" },
  { key: "d", channel: "door", name: "cover", unit: "", values: [0, 1], ease: 0.28, verb: "opens the battery cover" },
];

const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function featureValues(s, values) {
  return {
    ...values,
    "cart.eject": 48 * clamp01(s.cartridge),
    "btn.a.press": 1.8 * clamp01(s.buttons),
    "btn.b.press": 1.8 * clamp01(s.buttons),
    "switch.power": 7 * clamp01(s.power),
    "door.lift": 22 * clamp01(s.door * 2),
    "door.slide": 14 * clamp01(s.door * 2 - 1),
  };
}

export function featureTravel(a, b) {
  return Math.max(
    Math.abs(b.cartridge - a.cartridge) * 48,
    Math.abs(b.buttons - a.buttons) * 4,
    Math.abs(b.power - a.power) * 7,
    Math.abs(b.door - a.door) * 36,
    Math.abs((b.clear ?? 0) - (a.clear ?? 0)) * 24,
  );
}

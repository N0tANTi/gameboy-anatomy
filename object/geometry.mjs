import * as G from "../kit/lathe.mjs";

const TAU = Math.PI * 2;
const unit = G.unit3;
const add = G.add3;
const mul = G.mul3;
const sub = G.sub3;
const dot = G.dot3;
const cross = G.cross3;

export const frame = (o, a, u) => {
  const A = unit(a);
  const U = unit(sub(u, mul(A, dot(u, A))));
  return { o, a: A, u: U, v: cross(A, U) };
};

const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const NX = [-1, 0, 0];
const NY = [0, -1, 0];
const NZ = [0, 0, -1];
// Viewer-space X maps to local -x so +X is screen right when facing front (+y)
const vx = (X) => -X;

export const BODY = { W: 45, H: 148, front: 16, back: -16 };

const FONT = "Helvetica, Arial, sans-serif";
const MONO = "'Courier New', Courier, monospace";

const ring = (r, steps = 64) =>
  Array.from({ length: steps }, (_, j) => {
    const a = (TAU * j) / steps;
    return `${j ? "L" : "M"}${(r * Math.cos(a)).toFixed(3)} ${(r * Math.sin(a)).toFixed(3)}`;
  }).join("") + "Z";

const rrect = (x0, y0, x1, y1, r) =>
  `M${x0 + r} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`;

const text = (x, y, s, size, { tone = "hi", anchor = "middle", weight = 400, family = FONT, style = "" } = {}) =>
  `<text class="iso-face-text" data-tone="${tone}" font-size="${size}" text-anchor="${anchor}"${weight !== 400 ? ` font-weight="${weight}"` : ""} style="font-family:${family.replace(/"/g, "'")};letter-spacing:.06em;${style}" transform="translate(${x.toFixed(3)} ${y.toFixed(3)})">${s}</text>`;

const line = (d, tone = "lo") => `<path class="iso-line" data-tone="${tone}" d="${d}"/>`;

// Convex rectangle in (u, v) with per-corner radii [r0, r1, r2, r3]
function roundedRectRadii(u0, v0, u1, v1, radii = [0, 0, 0, 0], steps = 7) {
  const out = [];
  const corner = (cu, cv, r, a0) => {
    for (let j = 0; j <= steps; j++) {
      const a = a0 + (j / steps) * (Math.PI / 2);
      out.push([cu + r * Math.cos(a), cv + r * Math.sin(a)]);
    }
  };
  const [r0, r1, r2, r3] = radii;
  if (r0 > 0) corner(u0 + r0, v0 + r0, r0, Math.PI);
  else out.push([u0, v0]);
  if (r1 > 0) corner(u1 - r1, v0 + r1, r1, 1.5 * Math.PI);
  else out.push([u1, v0]);
  if (r2 > 0) corner(u1 - r2, v1 - r2, r2, 0);
  else out.push([u1, v1]);
  if (r3 > 0) corner(u0 + r3, v1 - r3, r3, 0.5 * Math.PI);
  else out.push([u0, v1]);
  return out;
}

function roundedRect(u0, v0, u1, v1, r, round = [1, 1, 1, 1], steps = 6) {
  return roundedRectRadii(u0, v0, u1, v1, round.map((f) => (f ? r : 0)), steps);
}

// Rotated pill polygon in (z, x) for prismY
function pillPolyY(Xc, zc, len, wid, deg, steps = 6) {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const r = wid / 2;
  const half = len / 2 - r;
  const pts = [];
  for (let j = 0; j <= steps * 2; j++) {
    const a = -Math.PI / 2 + (j / (steps * 2)) * Math.PI;
    pts.push([half + r * Math.cos(a), r * Math.sin(a)]);
  }
  for (let j = 0; j <= steps * 2; j++) {
    const a = Math.PI / 2 + (j / (steps * 2)) * Math.PI;
    pts.push([-half + r * Math.cos(a), r * Math.sin(a)]);
  }
  // Map local (lx along button, ly up) -> viewer (X, z) -> prismY (u=z, v=vx(X))
  return pts.map(([lx, ly]) => {
    const X = Xc + lx * c - ly * s;
    const z = zc + lx * s + ly * c;
    return [z, vx(X)];
  });
}

export function buildObject(T, { layer }) {
  const parts = {};
  const groups = {};
  const explode = [];
  const anchors = {};
  const features = [];
  const L = layer;

  const root = T.group("root", { free: { origin: [0, 0, 74] } });
  groups.root = root;

  const assembly = (name, dir, travel, delay = 0, parent = root) => {
    const g = T.group(name, { parent, slide: { direction: unit(dir), travel } });
    groups[name] = g;
    explode.push({ name, travel, delay });
    return g;
  };

  const part = (p) => (parts[p.name] = p);

  const prismOn =
    (axis, u) =>
    (name, group, poly, s0, s1, o = {}) =>
      part(
        T.prism({
          name,
          group,
          layer: L,
          F: frame([0, 0, 0], axis, u),
          polygon: poly,
          s0,
          s1,
          steps: 5,
          tone: o.tone ?? "hi",
          crease: o.crease ?? "lo",
          bevel: o.bevel ?? 0,
          material: o.material,
          lit: o.lit,
          details: o.details,
        }),
      );

  const prismY = prismOn(AX.y, AX.z);
  const prismZ = prismOn(AX.z, AX.x);

  const round = (name, group, F, s0, s1, r, o = {}) =>
    part(
      T.round({
        name,
        group,
        layer: L,
        F,
        s0,
        s1,
        r,
        ends: o.ends,
        tone: o.tone ?? "hi",
        crease: o.crease ?? "lo",
        material: o.material,
        lit: o.lit,
        details: o.details,
      }),
    );

  const plane = (p, o, u, v, svg, normal, fade = [0.04, 0.3]) => T.plane({ part: p, o, u, v, svg, normal, fade });

  // Panel extruded along Y (front/back slabs) with per-corner radii [rBR, rTR, rTL, rBL] in viewer front view
  const panelY = (name, group, [X0, X1], [y0, y1], [z0, z1], o = {}) => {
    const radii = o.radii ?? (o.r ? (o.round ?? [1, 1, 1, 1]).map((f) => (f ? o.r : 0)) : [0, 0, 0, 0]);
    const poly = roundedRectRadii(z0, vx(X1), z1, vx(X0), radii, o.steps ?? 7);
    return prismY(name, group, poly, y0, y1, o);
  };

  const box = (name, group, [X0, X1], [y0, y1], [z0, z1], o = {}) =>
    prismZ(
      name,
      group,
      o.r ? roundedRect(vx(X1), y0, vx(X0), y1, o.r, o.round, 6) : [[vx(X1), y0], [vx(X0), y0], [vx(X0), y1], [vx(X1), y1]],
      z0,
      z1,
      o,
    );

  const FRONT = { u: [-1, 0, 0], v: [0, 0, -1] };
  const TOP = { u: [-1, 0, 0], v: [0, 1, 0] };
  const RIGHT = { u: [0, -1, 0], v: [0, 0, -1] };
  const LEFT = { u: [0, 1, 0], v: [0, 0, -1] };
  const BACK = { u: [1, 0, 0], v: [0, 0, -1] };

  const { W, H, front, back } = BODY;

  // =========================================================================
  // 1. FRONT CONTROLS & SCREEN LENS  (y >= 16.0, leads front explode)
  // =========================================================================

  const lensG = assembly("lens", AX.y, 138, 0.0);
  {
    const lens = panelY("lens.bezel", lensG, [-38.5, 38.5], [front, front + 1.2], [79, 137], {
      material: "bezel",
      tone: "hi",
      radii: [9, 3, 3, 3],
      bevel: 0.3,
    });
    // Retro DMG bezel + dot-matrix LCD game screen art (centered at X=0, z=108)
    const sx0 = -21.5;
    const sy0 = -20;
    const sw = 47;
    const sh = 42;
    // Pixel blocks inside the classic olive LCD
    const px = 2.6;
    const bx = (col) => (sx0 + 1.8 + col * px).toFixed(2);
    const by = (row) => (sy0 + 2.0 + row * px).toFixed(2);
    const cell = (col, row, fill = "#30421b") =>
      `<rect x="${bx(col)}" y="${by(row)}" width="${(px - 0.35).toFixed(2)}" height="${(px - 0.35).toFixed(2)}" style="fill:${fill};stroke:#1f2c10;stroke-width:.2"/>`;
    // Well borders + stacked blocks + falling T-tetromino
    let blocks = "";
    // Left/right well walls
    for (let r = 0; r < 14; r++) {
      blocks += cell(0, r, "#4e622a") + cell(11, r, "#4e622a");
    }
    // Bottom stack
    const stack = [
      [1, 13], [2, 13], [3, 13], [4, 13], [6, 13], [7, 13], [8, 13], [9, 13], [10, 13],
      [1, 12], [2, 12], [3, 12], [7, 12], [8, 12], [9, 12], [10, 12],
      [1, 11], [2, 11], [8, 11], [9, 11],
      [1, 10], [8, 10],
    ];
    for (const [c, r] of stack) blocks += cell(c, r, (c + r) % 2 ? "#35491c" : "#4b6028");
    // Active falling T-piece in middle
    for (const [c, r] of [[4, 5], [5, 5], [6, 5], [5, 6]]) blocks += cell(c, r, "#1b280d");
    // Next piece preview box (L-piece)
    for (const [c, r] of [[13, 10], [13, 11], [13, 12], [14, 12]]) blocks += cell(c, r, "#273814");

    // Game 1: BLOCK STACK (Classic Grey DMG-01)
    const game1 =
      `<g class="gb-game-1">` +
      `<text font-size="2.2" font-weight="700" style="fill:#1f2c10;font-family:${MONO}" x="11.5" y="-14.5">SCORE</text>` +
      `<text font-size="2.4" font-weight="700" style="fill:#1f2c10;font-family:${MONO}" x="11.5" y="-11.2">04820</text>` +
      `<text font-size="2.1" font-weight="700" style="fill:#1f2c10;font-family:${MONO}" x="11.5" y="-5.8">LVL 04</text>` +
      `<text font-size="2.1" font-weight="700" style="fill:#1f2c10;font-family:${MONO}" x="11.5" y="-1.8">LNS 18</text>` +
      `<rect x="11.5" y="4.8" width="11.6" height="12.5" rx="0.8" style="fill:#83933b;stroke:#2d3b15;stroke-width:.45"/>` +
      `<text font-size="1.85" font-weight="700" style="fill:#1f2c10;font-family:${MONO}" x="13.2" y="7.1">NEXT</text>` +
      blocks +
      `</g>`;

    // Game 2: STAR WING — retro 8-bit space shooter (Clear Edition!)
    const px2 = (x, y, w = 1.6, h = 1.6, fill = "#1b280d") =>
      `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" style="fill:${fill}"/>`;
    const invader = (cx, cy, fill = "#233311") =>
      px2(cx - 2.4, cy - 1.6, 1.2, 1.2, fill) +
      px2(cx + 1.2, cy - 1.6, 1.2, 1.2, fill) +
      px2(cx - 3.0, cy - 0.4, 6.0, 1.4, fill) +
      px2(cx - 3.6, cy + 1.0, 7.2, 1.2, fill) +
      px2(cx - 1.8, cy + 0.0, 1.0, 1.0, "#94a448") +
      px2(cx + 0.8, cy + 0.0, 1.0, 1.0, "#94a448") +
      px2(cx - 3.6, cy + 2.2, 1.2, 1.2, fill) +
      px2(cx + 2.4, cy + 2.2, 1.2, 1.2, fill) +
      px2(cx - 1.2, cy + 2.2, 2.4, 1.0, fill);
    let shooters = "";
    // Top alien fleet (2 rows x 4 invaders)
    for (const ax of [-13.5, -4.5, 4.5, 13.5]) {
      shooters += invader(ax, -9.8, "#1f2e0f");
      shooters += invader(ax + 1.6, -2.2, "#35491c");
    }
    // Pixel explosion burst on a hit alien!
    shooters +=
      px2(4.2, -3.5, 1.4, 1.4, "#152008") +
      px2(6.8, -4.8, 1.3, 1.3, "#152008") +
      px2(1.8, -4.6, 1.3, 1.3, "#152008") +
      px2(7.0, -0.4, 1.2, 1.2, "#152008") +
      px2(2.2, -0.2, 1.2, 1.2, "#152008");
    // 3 pixel defensive bunkers
    for (const bx0 of [-15.5, -2.5, 10.5]) {
      shooters +=
        px2(bx0, 10.0, 7.5, 2.4, "#4b6028") +
        px2(bx0 - 0.8, 12.4, 2.6, 1.8, "#4b6028") +
        px2(bx0 + 5.7, 12.4, 2.6, 1.8, "#4b6028");
    }
    // Player Starfighter at bottom firing laser beam!
    shooters +=
      px2(3.8, 15.6, 1.6, 1.6, "#152008") +
      px2(2.2, 17.2, 4.8, 1.6, "#152008") +
      px2(0.4, 18.8, 8.4, 1.8, "#152008") +
      // Laser bolt heading straight up into the explosion!
      px2(4.1, 1.8, 1.0, 5.2, "#152008") +
      px2(4.1, 9.2, 1.0, 4.4, "#30421b") +
      // Starfield dots
      px2(-18, 4.2, 0.9, 0.9, "#4b6028") +
      px2(19.5, 3.4, 0.9, 0.9, "#4b6028") +
      px2(-9.5, 6.8, 0.9, 0.9, "#4b6028") +
      px2(14.5, 6.2, 0.9, 0.9, "#4b6028");

    const game2 =
      `<g class="gb-game-2" style="opacity:0">` +
      `<text font-size="2.2" font-weight="700" style="fill:#1b280d;font-family:${MONO}" x="-19.5" y="-16.4">HI 09950</text>` +
      `<text font-size="2.2" font-weight="700" style="fill:#1b280d;font-family:${MONO}" x="9.5" y="-16.4">WAVE 03</text>` +
      `<path d="M-20 -14.8H24" style="stroke:#2d3b15;stroke-width:.45"/>` +
      shooters +
      `</g>`;

    // Retro horizontal scanline glitch bars shown briefly during transformation
    const glitch =
      `<g class="gb-glitch" style="opacity:0">` +
      `<rect x="${sx0}" y="${sy0 + 4}" width="${sw}" height="5" style="fill:#1b280d"/>` +
      `<rect x="${sx0}" y="${sy0 + 13}" width="${sw}" height="3" style="fill:#d2e284"/>` +
      `<rect x="${sx0}" y="${sy0 + 21}" width="${sw}" height="6" style="fill:#1b280d"/>` +
      `<rect x="${sx0}" y="${sy0 + 32}" width="${sw}" height="4" style="fill:#4b6028"/>` +
      `</g>`;

    const svg =
      // Outer recessed rim line
      `<path class="iso-line" data-tone="lo" d="${rrect(-37.2, -27.8, 37.2, 27.8, 2.5)}"/>` +
      // Iconic top magenta + navy double accent stripes
      `<path d="M-34 -24.6H-15.5M23.5 -24.6H34" style="fill:none;stroke:#8b2252;stroke-width:1.15"/>` +
      `<path d="M-34 -22.8H-15.5M23.5 -22.8H34" style="fill:none;stroke:#2d346b;stroke-width:1.15"/>` +
      `<text font-size="2.05" text-anchor="middle" style="fill:#e5e3dc;font-family:${FONT};letter-spacing:.05em" x="4" y="-23.1">DOT MATRIX WITH STEREO SOUND</text>` +
      // Battery LED indicator on left bezel
      `<circle cx="-30.2" cy="-5.2" r="1.65" style="fill:#d9362e;stroke:#222;stroke-width:.35"/>` +
      `<text font-size="1.85" text-anchor="middle" style="fill:#d8d6cf;font-family:${FONT};letter-spacing:.04em" x="-30.2" y="-1.1">BATTERY</text>` +
      // Olive dot-matrix LCD window
      `<rect x="${sx0}" y="${sy0}" width="${sw}" height="${sh}" rx="1.2" style="fill:#94a448;stroke:#2b3316;stroke-width:.7"/>` +
      // Subtle inner shadow at top/left of LCD
      `<path d="M${sx0 + 0.5} ${sy0 + sh - 0.5}V${sy0 + 0.5}H${sx0 + sw - 0.5}" style="fill:none;stroke:#6d7b31;stroke-width:1.0"/>` +
      game1 +
      game2 +
      glitch;
    plane(lens, [0, front + 1.22, 108], FRONT.u, FRONT.v, svg, AX.y, [0.02, 0.2]);
  }
  anchors.screen = [0, front + 1.2, 108];

  // D-Pad (5 flush convex blocks, zero overlap)
  const dpadG = assembly("dpad", AX.y, 152, 0.0);
  {
    const cx = -24;
    const cz = 44;
    const y0 = front;
    const y1 = front + 3.6;
    const c = panelY("dpad.center", dpadG, [cx - 4, cx + 4], [y0, y1 - 0.3], [cz - 4, cz + 4], { material: "rubber", tone: "hi" });
    plane(c, [vx(cx), y1 - 0.28, cz], FRONT.u, FRONT.v, `<circle r="2.7" style="fill:#1f2023;stroke:#5c5f66;stroke-width:.4"/>`, AX.y);
    const l = panelY("dpad.L", dpadG, [cx - 12, cx - 4], [y0, y1], [cz - 4, cz + 4], { material: "rubber", tone: "hi", radii: [0, 0, 1.4, 1.4], bevel: 0.25 });
    const r = panelY("dpad.R", dpadG, [cx + 4, cx + 12], [y0, y1], [cz - 4, cz + 4], { material: "rubber", tone: "hi", radii: [1.4, 1.4, 0, 0], bevel: 0.25 });
    const u = panelY("dpad.U", dpadG, [cx - 4, cx + 4], [y0, y1], [cz + 4, cz + 12], { material: "rubber", tone: "hi", radii: [0, 1.4, 1.4, 0], bevel: 0.25 });
    const d = panelY("dpad.D", dpadG, [cx - 4, cx + 4], [y0, y1], [cz - 12, cz - 4], { material: "rubber", tone: "hi", radii: [1.4, 0, 0, 1.4], bevel: 0.25 });
    plane(l, [vx(cx - 8), y1 + 0.02, cz], FRONT.u, FRONT.v, `<path d="M-2.2 0L1.4 -2V2Z" style="fill:#52555c"/>`, AX.y);
    plane(r, [vx(cx + 8), y1 + 0.02, cz], FRONT.u, FRONT.v, `<path d="M2.2 0L-1.4 -2V2Z" style="fill:#52555c"/>`, AX.y);
    plane(u, [vx(cx), y1 + 0.02, cz + 8], FRONT.u, FRONT.v, `<path d="M0 -2.2L2 1.4H-2Z" style="fill:#52555c"/>`, AX.y);
    plane(d, [vx(cx), y1 + 0.02, cz - 8], FRONT.u, FRONT.v, `<path d="M0 2.2L2 -1.4H-2Z" style="fill:#52555c"/>`, AX.y);
    anchors.dpad = [vx(cx), y1, cz];
  }

  // Iconic Magenta A & B Buttons (interactive press into recessed well!)
  const btnBLift = assembly("btn.b.lift", AX.y, 154, 0.0);
  const btnBPress = T.group("btn.b.press", { parent: btnBLift, slide: { direction: NY, travel: 2.0 } });
  groups["btn.b.press"] = btnBPress;
  {
    const F = frame([vx(14), front, 40], AX.y, AX.z);
    const b = round("btn.b", btnBPress, F, 0, 4.0, [5.3, 5.0], { material: "magenta", tone: "hi", details: { seams: [3.4] } });
    plane(b, [vx(14), front + 4.02, 40], FRONT.u, FRONT.v, `<circle r="3.6" style="fill:none;stroke:#de719b;stroke-width:.45;opacity:.65"/>`, AX.y);
  }
  const btnALift = assembly("btn.a.lift", AX.y, 154, 0.0);
  const btnAPress = T.group("btn.a.press", { parent: btnALift, slide: { direction: NY, travel: 2.0 } });
  groups["btn.a.press"] = btnAPress;
  {
    const F = frame([vx(30), front, 47], AX.y, AX.z);
    const a = round("btn.a", btnAPress, F, 0, 4.0, [5.3, 5.0], { material: "magenta", tone: "hi", details: { seams: [3.4] } });
    plane(a, [vx(30), front + 4.02, 47], FRONT.u, FRONT.v, `<circle r="3.6" style="fill:none;stroke:#de719b;stroke-width:.45;opacity:.65"/>`, AX.y);
    anchors.buttons = [vx(22), front + 4.0, 43.5];
  }

  // SELECT & START tilted rubber pill buttons (centered nicely in lower-left zone)
  const ssG = assembly("btn.ss", AX.y, 142, 0.01);
  prismY("btn.select", ssG, pillPolyY(-14, 19, 10.5, 3.6, 26), front, front + 2.0, { material: "rubber", tone: "hi" });
  prismY("btn.start", ssG, pillPolyY(-1, 19, 10.5, 3.6, 26), front, front + 2.0, { material: "rubber", tone: "hi" });

  // =========================================================================
  // 2. FRONT SHELL HOUSING  (y: 3.5..16.0, hollow dish + recessed A/B well)
  // =========================================================================

  const frontG = assembly("shell.front", AX.y, 104, 0.05);
  {
    const f0 = 13.5;
    const f1 = front;
    // Top front plate spans down to z=60 so DMG-01 GAME BOY TM sits on one unbroken plate!
    const fTop = panelY("front.top", frontG, [-W, W], [f0, f1], [60, H], {
      material: "dmg",
      tone: "hi",
      radii: [0, 4, 4, 0],
      crease: "faint",
    });
    {
      const zc = 104;
      const py = (z) => -(z - zc);
      const svg =
        line(`M-43 ${py(142)}H43M-43 ${py(140)}H43M-38 ${py(142)}V${py(147.5)}M38 ${py(142)}V${py(147.5)}`, "lo") +
        `<rect x="-36" y="${py(146.5)}" width="22" height="3.8" rx="1.9" style="fill:#c5c2b6;stroke:#8c897f;stroke-width:.35"/>` +
        text(-25, py(143.8), "◀ OFF · ON ▶", 2.2, { tone: "mid", weight: 700 }) +
        // Unbroken classic navy branding right below the bezel
        `<text font-size="4.4" font-weight="700" font-style="italic" style="fill:#2d346b;font-family:${FONT};letter-spacing:.04em" x="-38" y="${py(66.5)}">DMG-01</text>` +
        `<text font-size="6.4" font-weight="800" font-style="italic" style="fill:#2d346b;font-family:${FONT};letter-spacing:.05em" x="-17" y="${py(66.5)}">GAME BOY</text>` +
        `<text font-size="2.2" font-weight="700" style="fill:#2d346b;font-family:${FONT}" x="24" y="${py(68.2)}">TM</text>`;
      plane(fTop, [0, f1 + 0.02, zc], FRONT.u, FRONT.v, svg, AX.y);
    }

    // Lower-left plate (D-pad + Select/Start, up to X=5 so both SELECT & START stay unclipped!)
    const fBotL = panelY("front.botL", frontG, [-W, 5], [f0, f1], [0, 60], {
      material: "dmg",
      tone: "hi",
      radii: [0, 0, 0, 4],
      crease: "faint",
    });
    {
      const zc = 30;
      const Xc = -20;
      const py = (z) => -(z - zc);
      const px = (X) => X - Xc;
      const svg =
        // Circular depression around D-pad
        `<circle cx="${px(-24)}" cy="${py(44)}" r="15.5" style="fill:none;stroke:#9a978d;stroke-width:.55"/>` +
        // Select/Start legends cleanly centered under tilted pills
        `<text font-size="2.6" font-weight="700" style="fill:#2d346b;font-family:${FONT};letter-spacing:.08em" transform="translate(${px(-16)} ${py(11.8)}) rotate(-26)">SELECT</text>` +
        `<text font-size="2.6" font-weight="700" style="fill:#2d346b;font-family:${FONT};letter-spacing:.08em" transform="translate(${px(-2.5)} ${py(11.8)}) rotate(-26)">START</text>` +
        `<text font-size="2.0" font-weight="700" style="fill:#6b685f;font-family:${FONT};letter-spacing:.1em" x="${px(-14)}" y="${py(3.2)}">HEADPHONES</text>`;
      plane(fBotL, [vx(Xc), f1 + 0.02, zc], FRONT.u, FRONT.v, svg, AX.y);
    }

    // Lower-right plate (iconic 14 mm rounded corner + 6 diagonal speaker louvers)
    const fBotR = panelY("front.botR", frontG, [5, W], [f0, f1], [0, 32], {
      material: "dmg",
      tone: "hi",
      radii: [14, 0, 0, 0],
      crease: "faint",
    });
    {
      let slots = "";
      for (let i = 0; i < 6; i++) {
        const ox = -6 + i * 3.8;
        const oy = 3.5 - i * 1.6;
        slots += `<rect x="-0.85" y="-7.5" width="1.7" height="15" rx="0.85" style="fill:#44433d;stroke:#24231f;stroke-width:.25" transform="translate(${ox.toFixed(2)} ${oy.toFixed(2)}) rotate(28)"/>`;
      }
      plane(fBotR, [vx(25), f1 + 0.02, 16], FRONT.u, FRONT.v, slots, AX.y);
    }

    // Narrow right edge strip beside A/B well
    panelY("front.edgeR", frontG, [38, W], [f0, f1], [32, 60], {
      material: "dmg",
      tone: "hi",
      crease: "faint",
    });

    // Recessed A/B well floor (y: 13.5..14.0 -> gives 2.0 mm plunge clearance for A & B buttons!)
    const abWell = panelY("front.abWell", frontG, [5, 38], [f0, f0 + 0.5], [32, 60], {
      material: "dmg",
      tone: "mid",
      crease: "faint",
    });
    {
      const svg =
        `<rect x="-15.5" y="-6.8" width="31" height="13.6" rx="6.8" style="fill:#cac7bc;stroke:#8b887e;stroke-width:.55" transform="translate(0.5 2.5) rotate(-24)"/>` +
        `<text font-size="3.6" font-weight="800" style="fill:#2d346b;font-family:${FONT}" x="-9.0" y="12.2">B</text>` +
        `<text font-size="3.6" font-weight="800" style="fill:#2d346b;font-family:${FONT}" x="7.5" y="5.5">A</text>`;
      plane(abWell, [vx(21.5), f0 + 0.52, 46], FRONT.u, FRONT.v, svg, AX.y);
    }

    // Front shell hollow rim walls (y: 3.5..13.5, flush corners + curved bottom-right arc!)
    box("front.rim.L", frontG, [-W, -W + 3], [3.5, f0], [3, H - 3], { material: "dmg", tone: "hi", crease: "faint" });
    box("front.rim.R", frontG, [W - 3, W], [3.5, f0], [14, H - 3], { material: "dmg", tone: "hi", crease: "faint" });
    box("front.rim.T", frontG, [-W + 3, W - 3], [3.5, f0], [H - 3, H], { material: "dmg", tone: "hi", crease: "faint" });
    box("front.rim.B", frontG, [-W + 3, W - 14], [3.5, f0], [0, 3], { material: "dmg", tone: "hi", crease: "faint" });
    // Two flush curved wedge segments closing the iconic r=14 bottom-right corner rim
    const cornerArc = (prefix, group, y0, y1) => {
      const cx = W - 14;
      const cz = 14;
      const ro = 14;
      const ri = 11;
      for (let i = 0; i < 3; i++) {
        const a0 = (-Math.PI / 2) + (i * Math.PI) / 6;
        const a1 = (-Math.PI / 2) + ((i + 1) * Math.PI) / 6;
        const p = (r, a) => [cz + r * Math.sin(a), vx(cx + r * Math.cos(a))];
        prismY(`${prefix}.arc.${i}`, group, [p(ri, a0), p(ro, a0), p(ro, a1), p(ri, a1)], y0, y1, {
          material: "dmg",
          tone: "mid",
          crease: "faint",
        });
      }
    };
    cornerArc("front.rim", frontG, 3.5, f0);

    // Power switch slider (interactive feature P: slides +7 mm viewer-right = NX)
    const pwrG = T.group("switch.power", { parent: frontG, slide: { direction: NX, travel: 7 } });
    groups["switch.power"] = pwrG;
    const pwr = box("switch.power", pwrG, [-34, -24], [5.5, 12.5], [H, H + 2.4], { material: "dmg", tone: "hi", r: 1.0 });
    plane(
      pwr,
      [vx(-29), 9.0, H + 2.42],
      TOP.u,
      TOP.v,
      line("M-3 -2.2V2.2M-1 -2.2V2.2M1 -2.2V2.2M3 -2.2V2.2", "lo"),
      AX.z,
    );
    anchors.power = [vx(-26), 9.0, H + 2.4];
  }

  // =========================================================================
  // 3. SILICONE MEMBRANES & FRONT SPEAKER  (y: 8.8..13.2)
  // =========================================================================

  const padDpadG = assembly("pad.dpad", AX.y, 74, 0.11);
  {
    const p = panelY("pad.dpad", padDpadG, [-36, -12], [11.2, 13.0], [32, 56], { material: "knit", tone: "hi", r: 4 });
    const dots =
      `<circle cx="-7.5" cy="0" r="2.2" style="fill:#2d2e32"/><circle cx="7.5" cy="0" r="2.2" style="fill:#2d2e32"/>` +
      `<circle cx="0" cy="-7.5" r="2.2" style="fill:#2d2e32"/><circle cx="0" cy="7.5" r="2.2" style="fill:#2d2e32"/>` +
      `<circle cx="0" cy="0" r="3.4" style="fill:none;stroke:#8b8798;stroke-width:.4"/>`;
    plane(p, [vx(-24), 13.02, 44], FRONT.u, FRONT.v, dots, AX.y);
  }

  const padAbG = assembly("pad.ab", AX.y, 74, 0.11);
  {
    const p = panelY("pad.ab", padAbG, [7, 36], [11.2, 13.0], [34, 53], { material: "knit", tone: "hi", r: 5 });
    plane(
      p,
      [vx(21.5), 13.02, 43.5],
      FRONT.u,
      FRONT.v,
      `<circle cx="-7.5" cy="3.5" r="3.5" style="fill:#2d2e32"/><circle cx="8.5" cy="-3.5" r="3.5" style="fill:#2d2e32"/>`,
      AX.y,
    );
  }

  const padSsG = assembly("pad.ss", AX.y, 70, 0.12);
  panelY("pad.ss", padSsG, [-21, 6], [11.2, 13.0], [14, 24], { material: "knit", tone: "hi", r: 3 });

  const spkG = assembly("speaker", AX.y, 78, 0.1);
  {
    const F = frame([vx(26), 0, 18], AX.y, AX.z);
    const basket = round("speaker.basket", spkG, F, 10.6, 13.1, 10.5, { material: "steel", tone: "hi", details: { seams: [12.4] } });
    plane(
      basket,
      [vx(26), 13.12, 18],
      FRONT.u,
      FRONT.v,
      `<circle r="8.8" style="fill:#393e44;stroke:#1d2024;stroke-width:.45"/>` +
        `<circle r="6.2" style="fill:none;stroke:#6d737a;stroke-width:.35"/>` +
        `<circle r="3.4" style="fill:#25282c;stroke:#80868d;stroke-width:.35"/>`,
      AX.y,
    );
    round("speaker.cone", spkG, F, 9.6, 10.6, [7.2, 9.6], { material: "gunmetal", tone: "hi" });
    round("speaker.magnet", spkG, F, 8.4, 9.6, 5.4, { material: "copper", tone: "hi" });
    anchors.speaker = [vx(26), 13.1, 18];
  }

  // =========================================================================
  // 4. DOT-MATRIX LCD DISPLAY MODULE  (y: 8.8..13.1)
  // =========================================================================

  const lcdG = assembly("lcd", AX.y, 50, 0.16);
  {
    const glass = panelY("lcd.glass", lcdG, [-27, 27], [11.4, 13.0], [82, 131], { material: "olive", tone: "hi", r: 1.5 });
    {
      let grid = "";
      for (let x = -22; x <= 22; x += 4.4) grid += `M${x.toFixed(1)} -21V21`;
      for (let y = -20; y <= 20; y += 4.0) grid += `M-23 ${y.toFixed(1)}H23`;
      plane(glass, [0, 13.02, 106.5], FRONT.u, FRONT.v, line(grid, "lo") + `<rect x="-23.5" y="-21.5" width="47" height="43" style="fill:none;stroke:#2d3a14;stroke-width:.55"/>`, AX.y);
    }
    panelY("lcd.polarizer", lcdG, [-28, 28], [10.2, 11.4], [81, 132], { material: "chrome", tone: "mid", r: 1.5 });
    panelY("lcd.frame", lcdG, [-30, 30], [8.8, 10.2], [79, 134], { material: "porcelain", tone: "hi", r: 2 });
    const rib = panelY("lcd.ribbon", lcdG, [-17, 17], [8.8, 9.5], [70, 79], { material: "copper", tone: "hi" });
    {
      let traces = "";
      for (let x = -14; x <= 14; x += 2.0) traces += `M${x} -4.2V4.2`;
      plane(rib, [0, 9.52, 74.5], FRONT.u, FRONT.v, line(traces, "lo"), AX.y);
    }
    round("led.power", lcdG, frame([vx(-34), 9.0, 113], AX.y, AX.z), 0, 3.8, 1.9, { material: "signal", tone: "hi" });
    anchors.lcd = [0, 12.5, 106.5];
  }

  // =========================================================================
  // 5. FRONT BUTTON & DISPLAY PCB  (y: 6.2..7.6)
  // =========================================================================

  const pcbFrontG = assembly("pcb.front", AX.y, 26, 0.22);
  {
    const pf = panelY("pcb.front.board", pcbFrontG, [-39, 39], [6.2, 7.6], [16, 139], { material: "pcb", tone: "hi", r: 3 });
    {
      const zc = 77.5;
      const py = (z) => -(z - zc);
      // Gold interdigitated carbon contact pads for D-pad, A, B, Select, Start
      const pad = (x, z, r = 3.2) =>
        `<circle cx="${x}" cy="${py(z)}" r="${r}" style="fill:#d4af37;stroke:#6d5512;stroke-width:.35"/><path d="M${x - r + 0.8} ${py(z)}H${x + r - 0.8}" style="stroke:#2b4a33;stroke-width:.45"/>`;
      let traces = "";
      for (let i = 0; i < 8; i++) traces += `M${-30 + i * 3} ${py(60)}V${py(125)}L${-20 + i * 3} ${py(132)}`;
      const svg =
        line(traces, "lo") +
        pad(-31, 44, 2.8) + pad(-17, 44, 2.8) + pad(-24, 51, 2.8) + pad(-24, 37, 2.8) +
        pad(14, 40, 3.8) + pad(30, 47, 3.8) +
        pad(-14, 19, 2.4) + pad(-1, 19, 2.4) +
        text(0, py(133), "DMG-LCD-06", 3.2, { tone: "hi", weight: 700, family: MONO });
      plane(pf, [0, 7.62, zc], FRONT.u, FRONT.v, svg, AX.y);
    }
    panelY("pcb.front.bot", pcbFrontG, [-39, 13], [6.2, 7.6], [5, 16], { material: "pcb", tone: "hi", radii: [0, 0, 0, 3] });
    panelY("pcb.front.hdr", pcbFrontG, [-18, 18], [7.6, 8.6], [67, 71], { material: "porcelain", tone: "hi" });
    box("pcb.front.jack", pcbFrontG, [-7, 7], [7.6, 11.4], [5, 13], { material: "gunmetal", tone: "hi" });
    round("pcb.front.jackPort", pcbFrontG, frame([0, 9.5, 5], NZ, AX.x), 0, 1.5, 2.6, { material: "chrome", tone: "hi" });
  }

  // =========================================================================
  // 6. CORE MAIN CPU MOTHERBOARD  (y: 1.4..2.9, travel 0 anchor)
  // =========================================================================

  const core = assembly("core", AX.z, 0, 0);
  {
    const mb = panelY("pcb.main.board", core, [-39, 39], [1.4, 2.9], [20, 139], { material: "pcb", tone: "hi", r: 3 });
    {
      const zc = 79.5;
      const py = (z) => -(z - zc);
      let bus = "";
      for (let i = 0; i < 10; i++) bus += `M${-16 + i * 3.5} ${py(86)}V${py(124)}M${-28 + i * 2.5} ${py(52)}H${26}`;
      plane(
        mb,
        [0, 2.92, zc],
        FRONT.u,
        FRONT.v,
        line(bus, "lo") + text(0, py(133), "DMG-CPU-06 · 8-BIT", 3.4, { tone: "hi", weight: 700, family: MONO }),
        AX.y,
      );
      plane(
        mb,
        [0, 1.38, zc],
        BACK.u,
        BACK.v,
        line(bus, "lo") + text(0, py(108), "MAIN LOGIC BOARD", 3.2, { tone: "mid", family: MONO }),
        NY,
      );
    }

    // Helper for surface-mount IC chips on main PCB front
    const chip = (name, X, z, w, h, thick, label, sublabel = "") => {
      const p = panelY(name, core, [X - w / 2, X + w / 2], [2.9, 2.9 + thick], [z - h / 2, z + h / 2], {
        material: "gunmetal",
        tone: "hi",
        r: 0.8,
        bevel: 0.2,
      });
      let pins = "";
      const nx = Math.max(3, Math.floor(w / 2.2));
      for (let i = 0; i < nx; i++) {
        const px = -w / 2 + 1.5 + (i * (w - 3)) / (nx - 1);
        pins += `M${px.toFixed(1)} ${(-h / 2 + 0.4).toFixed(1)}v-1.2M${px.toFixed(1)} ${(h / 2 - 0.4).toFixed(1)}v1.2`;
      }
      const svg =
        `<path d="${pins}" style="stroke:#cfd4da;stroke-width:.45"/>` +
        `<circle cx="${(-w / 2 + 2.4).toFixed(1)}" cy="${(-h / 2 + 2.4).toFixed(1)}" r="0.9" style="fill:#9ea4ac"/>` +
        text(0, sublabel ? -0.6 : 1.0, label, 2.8, { tone: "lit", weight: 700, family: MONO }) +
        (sublabel ? text(0, 3.0, sublabel, 2.1, { tone: "mid", family: MONO }) : "");
      plane(p, [vx(X), 2.9 + thick + 0.02, z], FRONT.u, FRONT.v, svg, AX.y);
      return p;
    };

    chip("ic.cpu", 0, 74, 21, 21, 2.2, "LR35902", "DMG-CPU B");
    chip("ic.wram", -24, 70, 14, 21, 2.0, "WRAM", "8 KB");
    chip("ic.vram", 24, 70, 14, 21, 2.0, "VRAM", "8 KB");
    chip("ic.amp", 24, 42, 13, 11, 1.8, "AMP");

    // 4.194 MHz Quartz Crystal Can
    const xt = panelY("xtal", core, [-30, -18], [2.9, 5.1], [38, 44], { material: "chrome", tone: "hi", r: 2.5 });
    plane(xt, [vx(-24), 5.12, 41], FRONT.u, FRONT.v, text(0, 0.9, "4.194MHz", 2.0, { tone: "hi", weight: 700, family: MONO }), AX.y);

    // DC-DC Converter Daughterboard + copper inductor
    panelY("pcb.dcdc", core, [-35, -20], [2.9, 4.4], [22, 33], { material: "pcb", tone: "hi", r: 1 });
    round("dcdc.coil", core, frame([vx(-27), 4.4, 27.5], AX.y, AX.z), 0, 1.3, 3.6, { material: "copper", tone: "hi" });

    // 3 Electrolytic Capacitors
    for (const [i, X] of [-8, 2, 12].entries()) {
      round(`cap.${i}`, core, frame([vx(X), 2.9, 27], AX.y, AX.z), 0, 2.6, 3.1, {
        material: "gunmetal",
        tone: "hi",
        details: { rings: [{ at: [2.6, 0, 0], r: 2.0, tone: "lit" }] },
      });
    }

    // Top inter-board flex header
    panelY("pcb.main.hdr", core, [-18, 18], [2.9, 5.2], [126, 130], { material: "porcelain", tone: "hi" });

    // 32-Pin Cartridge Edge Connector on back of main PCB
    const slot = box("slot.conn", core, [-27, 27], [-5.0, 1.4], [78, 86], { material: "gunmetal", tone: "hi" });
    {
      let pins = "";
      for (let i = 0; i < 16; i++) {
        const x = -22.5 + i * 3.0;
        pins += `<rect x="${(x - 0.6).toFixed(2)}" y="-1.8" width="1.2" height="3.6" style="fill:#d4af37"/>`;
      }
      plane(slot, [0, -1.8, 86.02], TOP.u, TOP.v, `<rect x="-24.5" y="-2.2" width="49" height="4.4" style="fill:#181a1d"/>` + pins, AX.z);
    }

    anchors.cpu = [0, 5.2, 74];
  }

  // Side-mounted wheels & Game Link port (sit cleanly in y: 0.8..3.2 mid-seam, outside PCB!)
  {
    const conG = assembly("wheel.contrast", AX.x, 26, 0.14);
    round("wheel.contrast", conG, frame([vx(-42.8), 2.0, 104], AX.y, AX.z), -1.0, 1.0, 3.5, {
      material: "gunmetal",
      tone: "hi",
      details: { ribs: { s0: -0.9, s1: 0.9, count: 24, tone: "lo" } },
    });

    const linkG = assembly("port.link", AX.x, 24, 0.15);
    const lp = box("port.link", linkG, [-44.5, -39.4], [0.8, 3.2], [118, 128], { material: "chrome", tone: "hi" });
    plane(lp, [vx(-44.52), 2.0, 123], LEFT.u, LEFT.v, `<rect x="-0.8" y="-3.4" width="1.6" height="6.8" rx="0.4" style="fill:#181a1d"/>`, AX.x);

    const volG = assembly("wheel.vol", NX, 26, 0.14);
    round("wheel.vol", volG, frame([vx(42.8), 2.0, 92], AX.y, AX.z), -1.0, 1.0, 3.5, {
      material: "gunmetal",
      tone: "hi",
      details: { ribs: { s0: -0.9, s1: 0.9, count: 24, tone: "lo" } },
    });
  }

  // EMI RF Shield Plate behind upper main board (waits for cartridge to lift clear before moving back)
  const rfG = assembly("shield.rf", NY, 28, 0.72);
  panelY("shield.rf", rfG, [-33, 33], [-1.8, -0.8], [90, 136], { material: "steel", tone: "hi", r: 2 });

  // =========================================================================
  // 7. GAME PAK CARTRIDGE  (Interactive Feature C: ejects +z, explodes in 3 layers!)
  // =========================================================================

  const cartEject = T.group("cart.eject", { parent: root, slide: { direction: AX.z, travel: 48 } });
  groups["cart.eject"] = cartEject;
  const cartLift = assembly("cart.lift", AX.z, 68, 0.0, cartEject);

  // Front half of cartridge shell (stays at y=-8.2..-5.4 while lifting +z)
  {
    const cf = panelY("cart.front", cartLift, [-29, 29], [-8.2, -5.4], [87, 149], {
      material: "dmg",
      tone: "hi",
      radii: [1.5, 2.5, 2.5, 1.5],
    });
    plane(
      cf,
      [0, -5.38, 118],
      FRONT.u,
      FRONT.v,
      `<circle cx="0" cy="4" r="2.2" style="fill:#8b8d92;stroke:#3e4044;stroke-width:.4"/>` +
        `<path d="M-24 -26H24M-24 -22H24M-24 -18H24" class="iso-line" data-tone="lo"/>`,
      AX.y,
    );
  }

  // Cartridge internal ROM PCB (fans backward -y once lifted)
  const cartPcbG = assembly("cart.pcb", NY, 24, 0.14, cartLift);
  {
    const cp = panelY("cart.pcb.board", cartPcbG, [-25, 25], [-10.2, -8.8], [88, 138], { material: "pcb", tone: "hi", r: 1.5 });
    let fingers = "";
    for (let i = 0; i < 16; i++) {
      const x = -21 + i * 2.8;
      fingers += `<rect x="${(x - 0.7).toFixed(2)}" y="18.5" width="1.4" height="6.2" style="fill:#d4af37;stroke:#765a14;stroke-width:.2"/>`;
    }
    plane(cp, [0, -10.22, 113], BACK.u, BACK.v, fingers + text(0, -18, "DMG-ROM-01", 2.8, { tone: "hi", weight: 700, family: MONO }), NY);
    // ROM chip + MBC1 mapper + CR2025 coin save battery
    const rom = panelY("cart.rom", cartPcbG, [-20, -4], [-11.3, -10.2], [102, 120], { material: "gunmetal", tone: "hi", r: 0.6 });
    plane(rom, [vx(-12), -11.32, 111], BACK.u, BACK.v, text(0, 0.8, "MASK ROM", 2.1, { tone: "lit", weight: 700, family: MONO }), NY);
    const mbc = panelY("cart.mbc", cartPcbG, [4, 18], [-11.2, -10.2], [102, 114], { material: "gunmetal", tone: "hi", r: 0.6 });
    plane(mbc, [vx(11), -11.22, 108], BACK.u, BACK.v, text(0, 0.8, "MBC1", 2.2, { tone: "lit", weight: 700, family: MONO }), NY);
    round("cart.batt", cartPcbG, frame([vx(11), -10.2, 127], NY, AX.z), 0, 1.3, 6.2, {
      material: "chrome",
      tone: "hi",
      details: { rings: [{ at: [1.3, 0, 0], r: 4.5, tone: "lo" }] },
    });
  }

  // Cartridge outer label shell (faces BACK of Game Boy; leads cartridge split backward -y)
  const cartBackG = assembly("cart.back", NY, 46, 0.1, cartLift);
  {
    const cb = panelY("cart.back", cartBackG, [-29, 29], [-13.4, -11.6], [87, 149], {
      material: "dmg",
      tone: "hi",
      radii: [1.5, 2.5, 2.5, 1.5],
      bevel: 0.25,
    });
    // Iconic DMG cartridge face artwork (visible from rear of console; swaps between Game 1 & Game 2!)
    const svg =
      // Top horizontal grip grooves
      line("M-26 -28H26M-26 -25.5H26M-26 -23H26M-26 -20.5H26", "lo") +
      `<rect x="-21" y="-27.5" width="42" height="7" rx="3.5" style="fill:#d2cfc4;fill-opacity:.55;stroke:#78756c;stroke-width:.4"/>` +
      text(0, -23.1, "GAME PAK", 3.1, { tone: "mid", weight: 700 }) +
      // Sticker 1: BLOCK STACK (Classic Grey DMG-01)
      `<g class="gb-cart-1">` +
      `<rect x="-21.5" y="-15.5" width="43" height="36" rx="2.2" style="fill:#2a3560;stroke:#1b2242;stroke-width:.6"/>` +
      `<rect x="-20" y="-14" width="40" height="8" rx="1" style="fill:#b33868"/>` +
      `<text font-size="3.6" font-weight="800" text-anchor="middle" style="fill:#f7f4ec;font-family:${FONT};letter-spacing:.08em" x="0" y="-8.8">BLOCK STACK</text>` +
      `<rect x="-12" y="-1" width="5" height="5" style="fill:#e8c547;stroke:#1b2242;stroke-width:.4"/>` +
      `<rect x="-7" y="-1" width="5" height="5" style="fill:#e8c547;stroke:#1b2242;stroke-width:.4"/>` +
      `<rect x="-2" y="-1" width="5" height="5" style="fill:#e8c547;stroke:#1b2242;stroke-width:.4"/>` +
      `<rect x="-7" y="4" width="5" height="5" style="fill:#e8c547;stroke:#1b2242;stroke-width:.4"/>` +
      `<rect x="6" y="1" width="5" height="5" style="fill:#5ec2a6;stroke:#1b2242;stroke-width:.4"/>` +
      `<rect x="11" y="1" width="5" height="5" style="fill:#5ec2a6;stroke:#1b2242;stroke-width:.4"/>` +
      `<rect x="6" y="6" width="5" height="5" style="fill:#5ec2a6;stroke:#1b2242;stroke-width:.4"/>` +
      `<rect x="11" y="6" width="5" height="5" style="fill:#5ec2a6;stroke:#1b2242;stroke-width:.4"/>` +
      `<text font-size="2.2" text-anchor="middle" style="fill:#cfd6f0;font-family:${MONO}" x="0" y="17.2">DMG-BS-01 · 32KB</text>` +
      `</g>` +
      // Sticker 2: STAR WING (Clear Edition 1995)
      `<g class="gb-cart-2" style="opacity:0">` +
      `<rect x="-21.5" y="-15.5" width="43" height="36" rx="2.2" style="fill:#142836;stroke:#0d1a24;stroke-width:.6"/>` +
      `<rect x="-20" y="-14" width="40" height="8" rx="1" style="fill:#d97b29"/>` +
      `<text font-size="3.7" font-weight="800" text-anchor="middle" style="fill:#fff7e8;font-family:${FONT};letter-spacing:.1em" x="0" y="-8.8">STAR WING</text>` +
      // Retro pixel starfighter + alien emblem
      `<path d="M0 -3L8 10H3L0 6L-3 10H-8Z" style="fill:#6ee2c8;stroke:#0d1a24;stroke-width:.5"/>` +
      `<rect x="-1.2" y="-6.5" width="2.4" height="3.2" style="fill:#ffd55a"/>` +
      `<circle cx="-12" cy="1" r="1.4" style="fill:#ff6f61"/><circle cx="12" cy="1" r="1.4" style="fill:#ff6f61"/>` +
      `<circle cx="-14" cy="9" r="0.9" style="fill:#fff"/><circle cx="15" cy="8" r="0.9" style="fill:#fff"/>` +
      `<text font-size="2.1" text-anchor="middle" style="fill:#9fe5d8;font-family:${MONO}" x="0" y="17.2">DMG-SW-95 · CLEAR ED.</text>` +
      `</g>` +
      // Bottom insertion triangle
      `<path d="M0 28.5L-4 23H4Z" style="fill:#9c998f"/>`;
    plane(cb, [0, -13.42, 118], BACK.u, BACK.v, svg, NY, [0.02, 0.2]);
  }
  anchors.cartridge = [0, -9.5, 128];

  // =========================================================================
  // 8. FOUR AA BATTERIES & TERMINALS  (y: -13.1..0.1, lower back bay)
  // =========================================================================

  const battG = assembly("batteries", NY, 64, 0.14);
  {
    const by = -6.5;
    for (const [i, X] of [-24, -8, 8, 24].entries()) {
      const F = frame([vx(X), by, 0], AX.z, AX.x);
      // Alternate polarity orientation like real 4xAA compartment
      const flip = i % 2 === 1;
      if (!flip) {
        round(`batt.${i}.body`, battG, F, 18, 54, 6.5, { material: "gunmetal", tone: "hi", details: { seams: [22, 50] } });
        round(`batt.${i}.top`, battG, F, 54, 65, 6.5, { material: "copper", tone: "hi" });
        round(`batt.${i}.nub`, battG, F, 65, 67.4, 2.5, { material: "chrome", tone: "hi" });
      } else {
        round(`batt.${i}.nub`, battG, F, 18.6, 21, 2.5, { material: "chrome", tone: "hi" });
        round(`batt.${i}.top`, battG, F, 21, 32, 6.5, { material: "copper", tone: "hi" });
        round(`batt.${i}.body`, battG, F, 32, 68, 6.5, { material: "gunmetal", tone: "hi", details: { seams: [36, 64] } });
      }
    }
    box("batt.term.B", battG, [-30, 30], [-9.5, -3.5], [15.5, 17.5], { material: "brass", tone: "hi" });
    box("batt.term.T", battG, [-30, 30], [-9.5, -3.5], [68.5, 70.5], { material: "brass", tone: "hi" });
    anchors.batteries = [0, -6.5, 43];
  }

  // =========================================================================
  // 9. BACK SHELL HOUSING  (y: -16.0..0.5, open cartridge bay & battery bay!)
  // =========================================================================

  const backG = assembly("shell.back", NY, 98, 0.06);
  {
    const b0 = back;
    const b1 = -13.5;
    // Left & right full-height back pillars flanking both bays
    panelY("back.face.L", backG, [-W, -33], [b0, b1], [14, H], { material: "dmg", tone: "hi", radii: [0, 0, 4, 0], crease: "faint" });
    panelY("back.face.R", backG, [33, W], [b0, b1], [14, H], { material: "dmg", tone: "hi", radii: [0, 4, 0, 0], crease: "faint" });

    // Center bridge between battery bay (z<=72) and cartridge bay (z>=86)
    const mid = panelY("back.face.mid", backG, [-33, 33], [b0, b1], [72, 86], { material: "dmg", tone: "hi", crease: "faint" });
    plane(
      mid,
      [0, b0 - 0.02, 79],
      BACK.u,
      BACK.v,
      `<rect x="-28" y="-5" width="56" height="10" rx="1.2" style="fill:#e8e5db;stroke:#78756c;stroke-width:.4"/>` +
        text(0, -1.2, "MODEL NO. DMG-01", 2.7, { tone: "hi", weight: 700, family: MONO }) +
        text(0, 2.6, "DC 6V · 0.7W · 4×AA", 2.2, { tone: "mid", family: MONO }),
      NY,
    );

    // Bottom back panel (matches iconic 14 mm rounded corner at bottom-right!)
    panelY("back.face.bot", backG, [-W, W], [b0, b1], [0, 14], { material: "dmg", tone: "hi", radii: [14, 0, 0, 4], crease: "faint" });

    // Back shell outer rim walls (y: -13.5..0.5, flush corners + curved bottom-right arc!)
    box("back.rim.L", backG, [-W, -W + 3], [b1, 0.5], [3, H - 3], { material: "dmg", tone: "hi", crease: "faint" });
    box("back.rim.R", backG, [W - 3, W], [b1, 0.5], [14, H - 3], { material: "dmg", tone: "hi", crease: "faint" });
    box("back.rim.B", backG, [-W + 3, W - 14], [b1, 0.5], [0, 3], { material: "dmg", tone: "hi", crease: "faint" });
    box("back.rim.TL", backG, [-W + 3, -33], [b1, 0.5], [H - 3, H], { material: "dmg", tone: "hi", crease: "faint" });
    box("back.rim.TR", backG, [33, W - 3], [b1, 0.5], [H - 3, H], { material: "dmg", tone: "hi", crease: "faint" });
    // Matching 3 flush curved segments closing the r=14 bottom-right corner on back shell
    {
      const cx = W - 14;
      const cz = 14;
      const ro = 14;
      const ri = 11;
      for (let i = 0; i < 3; i++) {
        const a0 = (-Math.PI / 2) + (i * Math.PI) / 6;
        const a1 = (-Math.PI / 2) + ((i + 1) * Math.PI) / 6;
        const p = (r, a) => [cz + r * Math.sin(a), vx(cx + r * Math.cos(a))];
        prismY(`back.rim.arc.${i}`, backG, [p(ri, a0), p(ro, a0), p(ro, a1), p(ri, a1)], b1, 0.5, {
          material: "dmg",
          tone: "mid",
          crease: "faint",
        });
      }
    }
  }

  // 4 Rear Case Screws
  const screwsG = assembly("screws", NY, 122, 0.02);
  for (const [i, [X, z]] of [[-39, 141], [39, 141], [-39, 20], [39, 24]].entries()) {
    round(`screw.${i}`, screwsG, frame([vx(X), back, z], NY, AX.z), 0, 1.0, 2.0, { material: "steel", tone: "hi" });
  }

  // =========================================================================
  // 10. REMOVABLE BATTERY COVER  (Interactive Feature D + leads rear explode!)
  // =========================================================================

  const doorLift = T.group("door.lift", { parent: root, slide: { direction: NY, travel: 22 } });
  groups["door.lift"] = doorLift;
  const doorSlide = T.group("door.slide", { parent: doorLift, slide: { direction: NZ, travel: 14 } });
  groups["door.slide"] = doorSlide;
  const doorExplode = assembly("door.batt", NY, 134, 0.0, doorSlide);
  {
    const d = panelY("door.batt", doorExplode, [-32.5, 32.5], [back, -13.8], [14.5, 71.5], {
      material: "dmg",
      tone: "hi",
      r: 2,
      bevel: 0.25,
    });
    const svg =
      `<rect x="-29" y="-25" width="58" height="50" rx="2" style="fill:none;stroke:#928f85;stroke-width:.45"/>` +
      line("M-12 -21H12M-12 -19H12M-12 -17H12", "lo") +
      text(0, -12, "▼ OPEN", 2.6, { tone: "mid", weight: 700 }) +
      text(0, 12, "BATTERY COVER", 2.4, { tone: "mid", family: MONO });
    plane(d, [0, back - 0.02, 43], BACK.u, BACK.v, svg, NY);
    anchors.door = [0, back, 43];
  }

  anchors.body = [0, 0, 74];

  // Verify feature poses for ordering proof
  for (let i = 0; i <= 6; i++) {
    features.push({
      "cart.eject": i * 8,
      "switch.power": (i / 6) * 7,
      "btn.a.press": (i / 6) * 1.8,
      "btn.b.press": (i / 6) * 1.8,
    });
  }
  for (let i = 0; i <= 6; i++) {
    features.push({
      "door.lift": Math.min(22, i * 7.5),
      "door.slide": Math.max(0, (i - 3) * 4.5),
    });
  }

  return { parts, groups, explode, root, anchors, features, counts: { batteries: 4 } };
}

export function explodeValues(explode, apart, { stretch = 0.55 } = {}) {
  const out = {};
  for (const { name, travel, delay } of explode) {
    const t = Math.max(0, Math.min(1, (apart - delay * stretch) / (1 - stretch)));
    out[name] = travel * t * t * (3 - 2 * t);
  }
  return out;
}

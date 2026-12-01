// Authentic 8-bit Game Boy DMG-01 Chiptune BGM + Beat-Synced SFX Synthesizer
// 4 channels: Pulse 1 (25% duty lead), Pulse 2 (50% duty arp), Triangle Bass, LFSR Noise Drums + SFX
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const outPath = resolve(process.argv[2] ?? "out/bgm.wav");
const DURATION = Number(process.argv[3] ?? 14.0);
const SR = 44100;
const N = Math.ceil(SR * DURATION);
const L = new Float32Array(N);
const R = new Float32Array(N);

const midiFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
const pulse = (phase, duty = 0.25) => ((phase % 1 + 1) % 1 < duty ? 1 : -1);
const tri = (phase) => {
  const p = (phase % 1 + 1) % 1;
  const v = p < 0.5 ? 4 * p - 1 : 3 - 4 * p;
  // Quantize to 4-bit Game Boy wave channel flavor
  return Math.round(v * 7) / 7;
};

// Deterministic LFSR-like retro noise table
const noiseBuf = new Float32Array(16384);
{
  let reg = 0x7fff;
  for (let i = 0; i < noiseBuf.length; i++) {
    const bit = ((reg >> 0) ^ (reg >> 1)) & 1;
    reg = (reg >> 1) | (bit << 14);
    noiseBuf[i] = (reg & 1) ? 1 : -1;
  }
}

function addTone({ t0, dur, f0, f1 = f0, type = "pulse25", vol = 0.2, pan = 0, attack = 0.004, release = 0.03, vibHz = 0, vibDepth = 0 }) {
  const i0 = Math.max(0, Math.floor(t0 * SR));
  const i1 = Math.min(N, Math.floor((t0 + dur) * SR));
  let ph = 0;
  const gL = vol * Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = vol * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const u = lt / dur;
    let freq = f0 + (f1 - f0) * u;
    if (vibHz > 0) freq *= 1 + Math.sin(2 * Math.PI * vibHz * lt) * vibDepth;
    ph += freq / SR;
    let s = 0;
    if (type === "pulse25") s = pulse(ph, 0.25);
    else if (type === "pulse50") s = pulse(ph, 0.5);
    else if (type === "pulse12") s = pulse(ph, 0.125);
    else if (type === "tri") s = tri(ph);
    else if (type === "noise") s = noiseBuf[Math.floor(ph * 18) % noiseBuf.length];
    let env = 1;
    if (lt < attack) env = lt / attack;
    else if (lt > dur - release) env = Math.max(0, (dur - lt) / release);
    L[i] += s * env * gL;
    R[i] += s * env * gR;
  }
}

// Upbeat 144 BPM 8-bit chiptune groove (step = 16th note = 0.104167s)
const BPM = 144;
const STEP = 60 / BPM / 4; // 16th note
const totalSteps = Math.floor(DURATION / STEP);

// Heroic retro chord progression (4 bars x 16 steps = 64 steps, loops smoothly):
// Bar 1: C major (C5,E5,G5) | Bar 2: G major (B4,D5,G5) | Bar 3: A minor (A4,C5,E5) | Bar 4: F->G (F4,A4,C5 -> G4,B4,D5)
const CHORDS = [
  [60, 64, 67, 72], // C
  [59, 62, 67, 71], // G/B
  [57, 60, 64, 69], // Am
  [53, 57, 60, 65], // F
  [60, 64, 67, 72], // C
  [55, 59, 62, 67], // G
  [53, 57, 60, 64], // Fmaj7
  [55, 59, 62, 67], // G7 lift
];
const BASS = [
  36, 36, 48, 36, 36, 43, 48, 43, // C
  43, 43, 55, 43, 43, 47, 50, 47, // G
  45, 45, 57, 45, 45, 48, 52, 48, // Am
  41, 41, 53, 41, 43, 43, 47, 50, // F -> G
];

// Catchy 8-bit lead melody (MIDI notes, 0 = rest, 32 eighth-note slots = 64 16th steps)
const MELODY_A = [
  76, 0, 72, 76, 79, 0, 84, 0,
  79, 0, 74, 79, 83, 79, 74, 0,
  72, 0, 69, 72, 76, 0, 81, 0,
  77, 76, 74, 72, 74, 0, 79, 0,
];
// Brighter Act-2 Clear Edition melody (one octave energy + arcade lead!)
const MELODY_B = [
  84, 0, 79, 84, 88, 0, 86, 84,
  83, 0, 79, 83, 86, 0, 83, 79,
  81, 0, 76, 81, 84, 0, 83, 81,
  79, 81, 83, 84, 86, 0, 91, 0,
];

for (let s = 0; s < totalSteps; s++) {
  const t = s * STEP;
  if (t >= DURATION - 0.85) break; // Leave clean tail for final Ba-DING chime!
  const act2 = t >= 6.2;
  const bar = Math.floor(s / 16) % CHORDS.length;
  const chord = CHORDS[bar];

  // Channel 2: Sparkling 16th-note chiptune arpeggio
  const arpNote = chord[s % chord.length] + (act2 ? 12 : 0);
  addTone({
    t0: t,
    dur: STEP * 0.82,
    f0: midiFreq(arpNote),
    type: act2 ? "pulse12" : "pulse50",
    vol: act2 ? 0.095 : 0.085,
    pan: (s % 2 ? 0.35 : -0.35),
    attack: 0.002,
    release: 0.025,
  });

  // Channel 3: Bouncy 8-bit triangle bass on 8th notes
  if (s % 2 === 0) {
    const bNote = BASS[Math.floor(s / 2) % BASS.length];
    addTone({
      t0: t,
      dur: STEP * 1.75,
      f0: midiFreq(bNote),
      type: "tri",
      vol: 0.24,
      pan: 0,
      attack: 0.003,
      release: 0.03,
    });
  }

  // Channel 1: Lead melody on 8th notes
  if (s % 2 === 0) {
    const mel = act2 ? MELODY_B : MELODY_A;
    const mNote = mel[Math.floor(s / 2) % mel.length];
    if (mNote > 0) {
      addTone({
        t0: t,
        dur: STEP * 1.85,
        f0: midiFreq(mNote),
        type: "pulse25",
        vol: 0.16,
        pan: -0.15,
        attack: 0.004,
        release: 0.04,
        vibHz: 6.5,
        vibDepth: 0.006,
      });
    }
  }

  // Channel 4: Punchy 8-bit drums (Kick, Snare, Hi-Hat)
  const beatPos = s % 16;
  if (beatPos === 0 || beatPos === 6 || beatPos === 8 || (act2 && beatPos === 14)) {
    // 8-bit pitch-drop kick
    addTone({ t0: t, dur: 0.085, f0: 155, f1: 42, type: "tri", vol: 0.28, pan: 0, attack: 0.001, release: 0.04 });
    addTone({ t0: t, dur: 0.025, f0: 320, f1: 90, type: "noise", vol: 0.07, pan: 0, attack: 0.001, release: 0.015 });
  }
  if (beatPos === 4 || beatPos === 12) {
    // Crisp retro noise snare
    addTone({ t0: t, dur: 0.11, f0: 760, f1: 240, type: "noise", vol: 0.15, pan: 0.08, attack: 0.001, release: 0.08 });
    addTone({ t0: t, dur: 0.05, f0: 240, f1: 120, type: "tri", vol: 0.12, pan: 0, attack: 0.001, release: 0.03 });
  } else if (s % 2 === 1) {
    // Ticking 8-bit hi-hat
    addTone({ t0: t, dur: 0.032, f0: 2600, f1: 2200, type: "noise", vol: 0.045, pan: 0.22, attack: 0.001, release: 0.02 });
  }
}

// =========================================================================
// BEAT-SYNCED RETRO 8-BIT SOUND EFFECTS
// =========================================================================

// Whip whooshes (subtle retro sweep)
for (const tw of [1.54, 2.54, 3.55, 7.18]) {
  addTone({ t0: tw, dur: 0.18, f0: 280, f1: 1180, type: "noise", vol: 0.09, pan: 0, attack: 0.02, release: 0.1 });
  addTone({ t0: tw, dur: 0.16, f0: 330, f1: 880, type: "pulse12", vol: 0.08, pan: 0.2, attack: 0.01, release: 0.08 });
}

// A/B button press crisp arcade blips (t=3.05, t=3.20)
addTone({ t0: 3.04, dur: 0.07, f0: 660, f1: 990, type: "pulse25", vol: 0.18, pan: 0.2, attack: 0.002, release: 0.03 });
addTone({ t0: 3.18, dur: 0.07, f0: 880, f1: 1320, type: "pulse25", vol: 0.18, pan: -0.2, attack: 0.002, release: 0.03 });

// Cartridge eject & battery cover mechanical chirp (t=3.95)
addTone({ t0: 3.95, dur: 0.12, f0: 420, f1: 840, type: "pulse50", vol: 0.15, pan: 0, attack: 0.004, release: 0.05 });
addTone({ t0: 4.95, dur: 0.10, f0: 720, f1: 360, type: "pulse50", vol: 0.13, pan: 0, attack: 0.004, release: 0.04 });

// ★ SPIN-MORPH TRANSFORMATION POWER-UP ARPEGGIO (t=5.55..6.35: Classic -> Clear Edition!)
const morphNotes = [72, 76, 79, 83, 84, 88, 91, 96];
morphNotes.forEach((m, i) => {
  addTone({
    t0: 5.52 + i * 0.072,
    dur: 0.16,
    f0: midiFreq(m),
    type: "pulse25",
    vol: 0.21,
    pan: -0.3 + (i / morphNotes.length) * 0.6,
    attack: 0.003,
    release: 0.08,
  });
});
addTone({ t0: 5.65, dur: 0.55, f0: 320, f1: 2400, type: "noise", vol: 0.10, pan: 0, attack: 0.08, release: 0.25 });

// STAR WING Laser pew SFX during Game #2 screen macro (t=7.75, 8.05)
for (const tl of [7.72, 8.02]) {
  addTone({ t0: tl, dur: 0.13, f0: 1480, f1: 340, type: "pulse25", vol: 0.18, pan: 0, attack: 0.002, release: 0.05 });
}

// EXPLODE! Rising 8-bit scatter burst (t=8.92..9.48)
[60, 67, 72, 76, 79, 84].forEach((m, i) => {
  addTone({ t0: 8.94 + i * 0.06, dur: 0.24, f0: midiFreq(m), f1: midiFreq(m + 2), type: "pulse12", vol: 0.16, pan: (i % 2 ? 0.4 : -0.4), attack: 0.005, release: 0.14 });
});
addTone({ t0: 8.95, dur: 0.42, f0: 260, f1: 1600, type: "noise", vol: 0.12, pan: 0, attack: 0.03, release: 0.24 });

// IMPLODE snap-in swoosh + Iconic Game Boy "Ba-DING!" Chime (t=12.55 -> C6 to C7!)
addTone({ t0: 12.05, dur: 0.46, f0: 1400, f1: 240, type: "noise", vol: 0.09, pan: 0, attack: 0.05, release: 0.12 });
// Classic 2-note chime: C6 (1046.5 Hz) -> C7 (2093 Hz) bright ringing decay!
addTone({ t0: 12.56, dur: 0.11, f0: midiFreq(84), type: "pulse50", vol: 0.26, pan: 0, attack: 0.002, release: 0.04 });
addTone({ t0: 12.66, dur: 1.05, f0: midiFreq(96), type: "pulse50", vol: 0.27, pan: 0, attack: 0.002, release: 0.92 });
addTone({ t0: 12.66, dur: 0.95, f0: midiFreq(84), type: "pulse25", vol: 0.10, pan: 0.25, attack: 0.002, release: 0.85 });

// Soft limiter + fade-out last 0.25s + write 16-bit PCM Stereo WAV
const fadeN = Math.floor(SR * 0.25);
for (let i = 0; i < N; i++) {
  const fade = i > N - fadeN ? (N - i) / fadeN : 1;
  L[i] = Math.tanh(L[i] * 1.15) * 0.88 * fade;
  R[i] = Math.tanh(R[i] * 1.15) * 0.88 * fade;
}

const dataBytes = N * 4;
const buf = Buffer.alloc(44 + dataBytes);
buf.write("RIFF", 0);
buf.writeUInt32LE(36 + dataBytes, 4);
buf.write("WAVE", 8);
buf.write("fmt ", 12);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); // PCM
buf.writeUInt16LE(2, 22); // Stereo
buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32);
buf.writeUInt16LE(16, 34);
buf.write("data", 36);
buf.writeUInt32LE(dataBytes, 40);
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4);
  buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), 44 + i * 4 + 2);
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, buf);
console.log(`wrote ${outPath} · ${DURATION}s stereo 8-bit chiptune (${(buf.length / 1024).toFixed(0)} KB)`);

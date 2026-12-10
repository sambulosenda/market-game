#!/usr/bin/env node
/**
 * Generates warm, cozy acoustic WAV sound effects and a 32-second seamlessly
 * looping A–B sunlit market theme into assets/audio/. Pure Node, zero deps.
 *
 * Uses warm felt-piano, plucked nylon guitar, celesta, marimba, and a gentle
 * multi-tap room reverb so every cue feels handcrafted and organic.
 */
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('assets/audio');
const SR = 22050;

fs.mkdirSync(OUT_DIR, { recursive: true });

function writeWav(name, samples) {
  const count = samples.length;
  const buf = Buffer.alloc(44 + count * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + count * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.writeFileSync(path.join(OUT_DIR, name), buf);
}

// Deterministic PRNG for soft paper flutter / felt hammer transients
let seed = 20261210;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed / 0xffffffff) * 2 - 1;
}

/** Gentle multi-tap warm room reverb with low-pass damping (wraps cleanly if `wrap` is true). */
function addWarmReverb(buf, wet = 0.22, wrap = false) {
  const taps = [
    { ms: 37, gain: 0.42 },
    { ms: 61, gain: 0.31 },
    { ms: 89, gain: 0.22 },
    { ms: 127, gain: 0.14 },
    { ms: 173, gain: 0.08 },
  ];
  const out = new Float64Array(buf.length);
  for (let i = 0; i < buf.length; i++) out[i] = buf[i];

  for (const tap of taps) {
    const d = Math.floor((tap.ms / 1000) * SR);
    let lp = 0;
    for (let i = 0; i < buf.length; i++) {
      const srcIdx = i - d;
      let sample = 0;
      if (srcIdx >= 0) sample = buf[srcIdx];
      else if (wrap) sample = buf[(srcIdx % buf.length + buf.length) % buf.length];
      lp = lp * 0.62 + sample * 0.38; // warm low-pass absorption
      out[i] += lp * tap.gain * wet;
    }
  }
  return out;
}

function mixNote(buf, startSec, durationSec, freq, gain, style = 'marimba') {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durationSec * SR);
  const attack =
    style === 'bell' || style === 'celesta'
      ? 0.004
      : style === 'felt_piano'
        ? 0.012
        : style === 'guitar'
          ? 0.005
          : style === 'pad'
            ? 0.08
            : 0.006;
  const decay =
    style === 'bell'
      ? 5.0
      : style === 'celesta'
        ? 4.2
        : style === 'felt_piano'
          ? 2.6
          : style === 'guitar'
            ? 4.4
            : style === 'pad'
              ? 1.7
              : 6.5;

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const env = Math.min(1, t / attack) * Math.exp(-t * decay) * Math.min(1, (durationSec - t) / 0.018);
    let wave = 0;

    if (style === 'felt_piano') {
      // Cozy felt piano: warm chorus pair + mellow 2nd/3rd harmonics + tiny felt thump.
      wave =
        0.55 * Math.sin(2 * Math.PI * freq * t) +
        0.45 * Math.sin(2 * Math.PI * (freq * 1.0018) * t) +
        0.26 * Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 5.5) +
        0.09 * Math.sin(2 * Math.PI * freq * 3 * t) * Math.exp(-t * 11) +
        0.04 * rand() * Math.exp(-t * 90);
    } else if (style === 'guitar') {
      // Plucked nylon guitar: crisp pluck harmonic rolloff + warm woody fundamental.
      wave =
        Math.sin(2 * Math.PI * freq * t) +
        0.42 * Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 7) +
        0.2 * Math.sin(2 * Math.PI * freq * 3 * t) * Math.exp(-t * 12) +
        0.08 * Math.sin(2 * Math.PI * freq * 4 * t) * Math.exp(-t * 18);
    } else if (style === 'celesta') {
      // Shimmering fairy-tale celesta bell.
      wave =
        Math.sin(2 * Math.PI * freq * t) +
        0.3 * Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 3.5) +
        0.16 * Math.sin(2 * Math.PI * freq * 4 * t) * Math.exp(-t * 7);
    } else if (style === 'marimba') {
      wave =
        Math.sin(2 * Math.PI * freq * t) +
        0.28 * Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 10) +
        0.09 * Math.sin(2 * Math.PI * freq * 4 * t) * Math.exp(-t * 18);
    } else if (style === 'bell') {
      wave =
        Math.sin(2 * Math.PI * freq * t) +
        0.38 * Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 3.8) +
        0.2 * Math.sin(2 * Math.PI * freq * 3 * t) * Math.exp(-t * 7.2) +
        0.09 * Math.sin(2 * Math.PI * freq * 5.04 * t) * Math.exp(-t * 12);
    } else if (style === 'pop') {
      const f = freq * (1 + 0.35 * Math.exp(-t * 28));
      wave = Math.sin(2 * Math.PI * f * t) + 0.2 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 20);
    } else if (style === 'chirp') {
      // Adorable upward pitch glide for pets & sunlit birds.
      const f = freq * (1 + 0.24 * Math.sin(Math.min(1, t / durationSec) * Math.PI));
      wave = Math.sin(2 * Math.PI * f * t) + 0.14 * Math.sin(2 * Math.PI * f * 2 * t);
    } else {
      wave =
        Math.sin(2 * Math.PI * freq * t) +
        0.2 * Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 3) +
        0.06 * Math.sin(2 * Math.PI * freq * 3 * t) * Math.exp(-t * 6);
    }
    buf[idx] += wave * env * gain;
  }
}

/** Soft filtered noise burst for tactile paper rustle or gentle brush rhythm. */
function mixPaperBrush(buf, startSec, durationSec, gain, brightness = 0.4) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durationSec * SR);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const env = Math.sin((i / len) * Math.PI) ** 1.4;
    const raw = rand();
    // Simple high-shelf / band-shaping for crisp paper whisper.
    const shaped = raw - prev * (1 - brightness);
    prev = raw * 0.7 + prev * 0.3;
    buf[idx] += shaped * env * gain * Math.exp(-t * 5);
  }
}

function makeBuf(sec) {
  return new Float64Array(Math.floor(sec * SR));
}

function normalize(buf, peak = 0.72) {
  let max = 0;
  for (let i = 0; i < buf.length; i++) max = Math.max(max, Math.abs(buf[i]));
  if (max > 0) {
    const scale = peak / max;
    for (let i = 0; i < buf.length; i++) buf[i] *= scale;
  }
  return buf;
}

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// 1. pop.wav — crisp wooden start-batch pop
{
  const b = makeBuf(0.16);
  mixNote(b, 0, 0.13, hz(65), 0.7, 'pop');
  writeWav('pop.wav', normalize(addWarmReverb(b, 0.12), 0.65));
}

// 2. collect.wav — bright ascending two-note marimba chime
{
  const b = makeBuf(0.32);
  mixNote(b, 0.0, 0.2, hz(72), 0.6, 'marimba'); // C5
  mixNote(b, 0.06, 0.24, hz(79), 0.75, 'marimba'); // G5
  mixNote(b, 0.06, 0.24, hz(91), 0.18, 'celesta'); // G6 shimmer
  writeWav('collect.wav', normalize(addWarmReverb(b, 0.18), 0.7));
}

// 3. coin.wav — warm sparkling coin chime
{
  const b = makeBuf(0.38);
  mixNote(b, 0.0, 0.24, hz(81), 0.55, 'bell'); // A5
  mixNote(b, 0.055, 0.3, hz(88), 0.72, 'bell'); // E6
  writeWav('coin.wav', normalize(addWarmReverb(b, 0.2), 0.68));
}

// 4. build.wav — joyful ascending triad for shop/landmark/decor builds
{
  const b = makeBuf(0.58);
  mixNote(b, 0.0, 0.2, hz(60), 0.5, 'pop');
  mixNote(b, 0.04, 0.3, hz(64), 0.55, 'felt_piano'); // E4
  mixNote(b, 0.11, 0.32, hz(67), 0.6, 'felt_piano'); // G4
  mixNote(b, 0.18, 0.38, hz(72), 0.75, 'bell'); // C5
  mixNote(b, 0.22, 0.34, hz(76), 0.4, 'celesta'); // E5
  writeWav('build.wav', normalize(addWarmReverb(b, 0.24), 0.74));
}

// 5. rush.wav — upbeat sparkling arpeggio for Market Rush
{
  const b = makeBuf(0.75);
  const notes = [65, 69, 72, 76, 77, 81]; // Fmaj9 arpeggio
  notes.forEach((n, i) => mixNote(b, i * 0.055, 0.38, hz(n), 0.55 + i * 0.05, 'celesta'));
  writeWav('rush.wav', normalize(addWarmReverb(b, 0.25), 0.75));
}

// 6. fanfare.wav — warm celebratory chord for level-up, mastery star, fair milestone
{
  const b = makeBuf(0.95);
  mixNote(b, 0.0, 0.5, hz(65), 0.5, 'felt_piano'); // F4
  mixNote(b, 0.075, 0.52, hz(69), 0.55, 'felt_piano'); // A4
  mixNote(b, 0.15, 0.56, hz(72), 0.6, 'felt_piano'); // C5
  mixNote(b, 0.225, 0.68, hz(77), 0.75, 'bell'); // F5
  mixNote(b, 0.225, 0.66, hz(81), 0.48, 'celesta'); // A5
  mixNote(b, 0.31, 0.58, hz(84), 0.42, 'celesta'); // C6
  writeWav('fanfare.wav', normalize(addWarmReverb(b, 0.28), 0.75));
}

// 7. cancel.wav — soft descending pluck
{
  const b = makeBuf(0.24);
  mixNote(b, 0.0, 0.13, hz(67), 0.5, 'guitar');
  mixNote(b, 0.06, 0.15, hz(62), 0.45, 'guitar');
  writeWav('cancel.wav', normalize(addWarmReverb(b, 0.14), 0.55));
}

// 8. fresh.wav — crisp bakery oven ding + warm golden sparkle
{
  const b = makeBuf(0.55);
  mixNote(b, 0.0, 0.48, hz(84), 0.75, 'bell'); // C6 oven bell ding!
  mixNote(b, 0.04, 0.44, hz(88), 0.4, 'celesta'); // E6
  mixNote(b, 0.1, 0.4, hz(91), 0.45, 'celesta'); // G6
  writeWav('fresh.wav', normalize(addWarmReverb(b, 0.26), 0.72));
}

// 9. pet.wav — adorable cozy companion chirp + warm heart chime
{
  const b = makeBuf(0.45);
  mixNote(b, 0.0, 0.12, hz(77), 0.62, 'chirp'); // F5 rising chirp
  mixNote(b, 0.11, 0.15, hz(81), 0.7, 'chirp'); // A5 happier chirp
  mixNote(b, 0.18, 0.25, hz(84), 0.45, 'celesta'); // C6 warm heart glint
  writeWav('pet.wav', normalize(addWarmReverb(b, 0.2), 0.68));
}

// 10. postcard.wav — gentle envelope paper flutter + heartfelt acoustic chord
{
  const b = makeBuf(0.62);
  mixPaperBrush(b, 0.0, 0.11, 0.28, 0.55);
  mixNote(b, 0.05, 0.42, hz(65), 0.42, 'guitar'); // F4
  mixNote(b, 0.1, 0.44, hz(69), 0.48, 'guitar'); // A4
  mixNote(b, 0.15, 0.46, hz(72), 0.52, 'felt_piano'); // C5
  mixNote(b, 0.2, 0.42, hz(76), 0.45, 'celesta'); // E5
  writeWav('postcard.wav', normalize(addWarmReverb(b, 0.25), 0.7));
}

// 11. sparkle.wav — shimmering celesta cascade for Friendship level-ups & golden perks
{
  const b = makeBuf(0.72);
  const cascade = [72, 76, 79, 84, 88]; // C5 E5 G5 C6 E6
  cascade.forEach((n, i) => mixNote(b, i * 0.06, 0.4, hz(n), 0.5 + i * 0.05, 'celesta'));
  writeWav('sparkle.wav', normalize(addWarmReverb(b, 0.3), 0.72));
}

// 12. street_theme.wav — 32-second seamlessly looping 16-bar A–B cozy acoustic market soundtrack
{
  const beat = 0.5; // 120 BPM gentle 4/4 -> 64 beats = 32.0 seconds exact
  const totalSec = 64 * beat;
  const b = makeBuf(totalSec);

  const mixLoopNote = (startBeat, durBeats, midi, gain, style) => {
    const startSec = startBeat * beat;
    const durSec = durBeats * beat;
    const temp = makeBuf(durSec);
    mixNote(temp, 0, durSec, hz(midi), gain, style);
    const offset = Math.floor(startSec * SR);
    for (let i = 0; i < temp.length; i++) {
      b[(offset + i) % b.length] += temp[i];
    }
  };

  // 16-bar A–B sunlit progression:
  // A (bars 0..7):  Fmaj7 | Dm7 | Bbmaj7 | C7 | Fmaj7 | Am7 | Gm7 | C9
  // B (bars 8..15): Bbmaj7 | Am7 | Gm7 | Fmaj7 | Bbmaj7 | Dm7 | Gm7 | C9
  const chords = [
    [53, 60, 64, 69], // 0: Fmaj7
    [50, 57, 60, 65], // 1: Dm7
    [46, 53, 57, 62], // 2: Bbmaj7
    [48, 55, 58, 64], // 3: C7
    [53, 60, 64, 69], // 4: Fmaj7
    [45, 52, 55, 60], // 5: Am7
    [43, 50, 53, 58], // 6: Gm7
    [48, 55, 60, 62], // 7: C9
    [46, 53, 57, 62], // 8: Bbmaj7 (B-section lift!)
    [45, 52, 55, 60], // 9: Am7
    [43, 50, 53, 58], // 10: Gm7
    [53, 60, 64, 69], // 11: Fmaj7
    [46, 53, 57, 62], // 12: Bbmaj7
    [50, 57, 60, 65], // 13: Dm7
    [43, 50, 53, 58], // 14: Gm7
    [48, 55, 58, 62], // 15: C9 turnaround
  ];

  // Layer 1: Warm felt-piano chord cushions + acoustic nylon guitar fingerpicking
  chords.forEach((chord, bar) => {
    const base = bar * 4;
    // Soft felt-piano bass + inner voicing on beats 1 and 3
    mixLoopNote(base + 0.0, 2.4, chord[0], 0.23, 'felt_piano');
    mixLoopNote(base + 0.0, 2.2, chord[2], 0.13, 'felt_piano');
    mixLoopNote(base + 2.0, 2.0, chord[1], 0.14, 'felt_piano');

    // Plucked nylon guitar arpeggio rolling gently across each bar
    mixLoopNote(base + 0.5, 1.3, chord[1], 0.15, 'guitar');
    mixLoopNote(base + 1.0, 1.3, chord[2], 0.15, 'guitar');
    mixLoopNote(base + 1.5, 1.3, chord[3], 0.14, 'guitar');
    mixLoopNote(base + 2.5, 1.3, chord[2], 0.14, 'guitar');
    mixLoopNote(base + 3.0, 1.3, chord[3], 0.13, 'guitar');
    mixLoopNote(base + 3.5, 1.0, chord[2], 0.11, 'guitar');
  });

  // Layer 2: Sunlit A-section marimba melody (bars 0..7)
  const melodyA = [
    [0.0, 1.0, 72],
    [1.0, 0.5, 74],
    [1.5, 1.0, 77],
    [2.5, 1.5, 76],
    [4.0, 1.0, 74],
    [5.0, 0.5, 72],
    [5.5, 1.5, 69],
    [7.0, 1.0, 72],
    [8.0, 1.0, 74],
    [9.0, 0.5, 77],
    [9.5, 1.0, 76],
    [10.5, 1.5, 74],
    [12.0, 1.5, 72],
    [13.5, 1.0, 74],
    [14.5, 1.5, 72],
    [16.0, 1.0, 77],
    [17.0, 0.5, 79],
    [17.5, 1.0, 81],
    [18.5, 1.5, 79],
    [20.0, 1.0, 76],
    [21.0, 0.5, 74],
    [21.5, 1.5, 72],
    [23.0, 1.0, 76],
    [24.0, 1.0, 74],
    [25.0, 0.5, 72],
    [25.5, 1.0, 70],
    [26.5, 1.5, 69],
    [28.0, 1.0, 67],
    [29.0, 1.0, 72],
    [30.0, 1.0, 74],
    [31.0, 1.0, 76],
  ];

  // Layer 3: Golden-hour B-section celesta & felt-piano melody (bars 8..15)
  const melodyB = [
    [32.0, 1.5, 77],
    [33.5, 0.5, 76],
    [34.0, 1.0, 74],
    [35.0, 1.0, 72],
    [36.0, 1.5, 76],
    [37.5, 0.5, 74],
    [38.0, 2.0, 72],
    [40.0, 1.0, 74],
    [41.0, 1.0, 77],
    [42.0, 1.0, 79],
    [43.0, 1.0, 77],
    [44.0, 2.0, 81],
    [46.0, 2.0, 77],
    [48.0, 1.0, 74],
    [49.0, 0.5, 76],
    [49.5, 1.0, 77],
    [50.5, 1.5, 74],
    [52.0, 1.0, 72],
    [53.0, 0.5, 74],
    [53.5, 1.5, 69],
    [55.0, 1.0, 72],
    [56.0, 1.0, 74],
    [57.0, 1.0, 72],
    [58.0, 1.0, 70],
    [59.0, 1.0, 69],
    [60.0, 1.5, 67],
    [61.5, 1.0, 72],
    [62.5, 1.5, 74],
  ];

  for (const [bStart, bDur, midi] of melodyA) {
    mixLoopNote(bStart, bDur * 1.2, midi, 0.24, 'marimba');
  }
  for (const [bStart, bDur, midi] of melodyB) {
    mixLoopNote(bStart, bDur * 1.25, midi, 0.21, 'felt_piano');
    mixLoopNote(bStart, bDur * 1.1, midi + 12, 0.08, 'celesta');
  }

  // Gentle sunlit bird chirps tucked softly into two airy rests in the B-section
  mixLoopNote(45.2, 0.22, 93, 0.045, 'chirp');
  mixLoopNote(45.55, 0.26, 96, 0.05, 'chirp');

  writeWav('street_theme.wav', normalize(addWarmReverb(b, 0.26, true), 0.42));
}

console.log('Generated rich cozy audio assets in', OUT_DIR);

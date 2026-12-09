#!/usr/bin/env node
/**
 * Generates warm, cozy procedural WAV sound effects and a seamlessly looping
 * ambient street theme into assets/audio/. Pure Node, zero external deps.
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

function mixNote(buf, startSec, durationSec, freq, gain, style = 'marimba') {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durationSec * SR);
  const attack = style === 'bell' ? 0.004 : style === 'pad' ? 0.08 : 0.006;
  const decay = style === 'bell' ? 5.5 : style === 'pad' ? 1.8 : 7.0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const env = Math.min(1, t / attack) * Math.exp(-t * decay) * Math.min(1, (durationSec - t) / 0.015);
    let wave = 0;
    if (style === 'marimba') {
      // Warm woody fundamental + soft 2nd & 4th overtones that fade faster.
      wave =
        Math.sin(2 * Math.PI * freq * t) +
        0.28 * Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 10) +
        0.09 * Math.sin(2 * Math.PI * freq * 4 * t) * Math.exp(-t * 18);
    } else if (style === 'bell') {
      // Sparkling chime: fundamental + bright 2nd and 3rd harmonics.
      wave =
        Math.sin(2 * Math.PI * freq * t) +
        0.35 * Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 4) +
        0.18 * Math.sin(2 * Math.PI * freq * 3 * t) * Math.exp(-t * 8);
    } else if (style === 'pop') {
      // Pitch-rising warm wood pop.
      const f = freq * (1 + 0.35 * Math.exp(-t * 28));
      wave = Math.sin(2 * Math.PI * f * t) + 0.2 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 20);
    } else {
      // Soft acoustic harp/pad.
      wave =
        Math.sin(2 * Math.PI * freq * t) +
        0.2 * Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 3) +
        0.06 * Math.sin(2 * Math.PI * freq * 3 * t) * Math.exp(-t * 6);
    }
    buf[idx] += wave * env * gain;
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

// MIDI note number to Hz
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// 1. pop.wav — crisp wooden start-batch pop
{
  const b = makeBuf(0.14);
  mixNote(b, 0, 0.12, hz(65), 0.7, 'pop');
  writeWav('pop.wav', normalize(b, 0.65));
}

// 2. collect.wav — bright ascending two-note marimba chime
{
  const b = makeBuf(0.28);
  mixNote(b, 0.0, 0.18, hz(72), 0.6, 'marimba'); // C5
  mixNote(b, 0.065, 0.21, hz(79), 0.75, 'marimba'); // G5
  writeWav('collect.wav', normalize(b, 0.7));
}

// 3. coin.wav — warm sparkling coin chime
{
  const b = makeBuf(0.32);
  mixNote(b, 0.0, 0.22, hz(81), 0.55, 'bell'); // A5
  mixNote(b, 0.055, 0.26, hz(88), 0.7, 'bell'); // E6
  writeWav('coin.wav', normalize(b, 0.68));
}

// 4. build.wav — joyful ascending triad for shop/landmark/decor builds
{
  const b = makeBuf(0.5);
  mixNote(b, 0.0, 0.18, hz(60), 0.5, 'pop'); // warm base thump
  mixNote(b, 0.04, 0.26, hz(64), 0.55, 'marimba'); // E4
  mixNote(b, 0.11, 0.28, hz(67), 0.6, 'marimba'); // G4
  mixNote(b, 0.18, 0.32, hz(72), 0.75, 'bell'); // C5
  writeWav('build.wav', normalize(b, 0.74));
}

// 5. rush.wav — upbeat sparkling arpeggio for Market Rush
{
  const b = makeBuf(0.65);
  const notes = [65, 69, 72, 76, 77, 81]; // Fmaj9 arpeggio
  notes.forEach((n, i) => mixNote(b, i * 0.055, 0.34, hz(n), 0.55 + i * 0.05, 'bell'));
  writeWav('rush.wav', normalize(b, 0.75));
}

// 6. fanfare.wav — warm celebratory chord for level-up, mastery star, fair milestone
{
  const b = makeBuf(0.85);
  mixNote(b, 0.0, 0.45, hz(65), 0.5, 'marimba'); // F4
  mixNote(b, 0.08, 0.48, hz(69), 0.55, 'marimba'); // A4
  mixNote(b, 0.16, 0.52, hz(72), 0.6, 'marimba'); // C5
  mixNote(b, 0.24, 0.6, hz(77), 0.75, 'bell'); // F5
  mixNote(b, 0.24, 0.58, hz(81), 0.45, 'bell'); // A5
  writeWav('fanfare.wav', normalize(b, 0.75));
}

// 7. cancel.wav — soft descending pluck
{
  const b = makeBuf(0.2);
  mixNote(b, 0.0, 0.12, hz(67), 0.5, 'marimba');
  mixNote(b, 0.06, 0.14, hz(62), 0.45, 'marimba');
  writeWav('cancel.wav', normalize(b, 0.55));
}

// 8. street_theme.wav — 16-second seamlessly looping cozy F-major market waltz
{
  const beat = 0.5; // 120 BPM gentle 4/4 -> 32 beats = 16.0 seconds exact
  const totalSec = 32 * beat;
  const b = makeBuf(totalSec);

  // Helper that wraps tail seamlessly around the loop boundary so there is zero click.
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

  // Warm 8-bar progression: Fmaj7 | Dm7 | Bbmaj7 | C7 | Fmaj7 | Am7 | Gm7 | C9
  const chords = [
    [53, 60, 64, 69], // Fmaj7
    [50, 57, 60, 65], // Dm7
    [46, 53, 57, 62], // Bbmaj7
    [48, 55, 58, 64], // C7
    [53, 60, 64, 69], // Fmaj7
    [45, 52, 55, 60], // Am7
    [43, 50, 53, 58], // Gm7
    [48, 55, 60, 62], // Csus/9
  ];

  // Gentle arpeggiated harp/guitar accompaniment
  chords.forEach((chord, bar) => {
    const base = bar * 4;
    mixLoopNote(base + 0.0, 2.2, chord[0], 0.24, 'pad');
    mixLoopNote(base + 0.5, 1.4, chord[1], 0.16, 'pad');
    mixLoopNote(base + 1.0, 1.4, chord[2], 0.16, 'pad');
    mixLoopNote(base + 1.5, 1.4, chord[3], 0.14, 'pad');
    mixLoopNote(base + 2.0, 1.8, chord[1], 0.18, 'pad');
    mixLoopNote(base + 2.5, 1.4, chord[2], 0.15, 'pad');
    mixLoopNote(base + 3.0, 1.4, chord[3], 0.14, 'pad');
    mixLoopNote(base + 3.5, 1.0, chord[2], 0.12, 'pad');
  });

  // Cozy sunlit marimba melody on top
  const melody = [
    // Bar 1 (Fmaj7)
    [0.0, 1.0, 72],
    [1.0, 0.5, 74],
    [1.5, 1.0, 77],
    [2.5, 1.5, 76],
    // Bar 2 (Dm7)
    [4.0, 1.0, 74],
    [5.0, 0.5, 72],
    [5.5, 1.5, 69],
    [7.0, 1.0, 72],
    // Bar 3 (Bbmaj7)
    [8.0, 1.0, 74],
    [9.0, 0.5, 77],
    [9.5, 1.0, 76],
    [10.5, 1.5, 74],
    // Bar 4 (C7)
    [12.0, 1.5, 72],
    [13.5, 1.0, 74],
    [14.5, 1.5, 72],
    // Bar 5 (Fmaj7)
    [16.0, 1.0, 77],
    [17.0, 0.5, 79],
    [17.5, 1.0, 81],
    [18.5, 1.5, 79],
    // Bar 6 (Am7)
    [20.0, 1.0, 76],
    [21.0, 0.5, 74],
    [21.5, 1.5, 72],
    [23.0, 1.0, 76],
    // Bar 7 (Gm7)
    [24.0, 1.0, 74],
    [25.0, 0.5, 72],
    [25.5, 1.0, 70],
    [26.5, 1.5, 69],
    // Bar 8 (C9) — gentle turnaround back to F
    [28.0, 1.0, 67],
    [29.0, 1.0, 72],
    [30.0, 1.0, 74],
    [31.0, 1.0, 76],
  ];

  for (const [bStart, bDur, midi] of melody) {
    mixLoopNote(bStart, bDur * 1.15, midi, 0.26, 'marimba');
  }

  writeWav('street_theme.wav', normalize(b, 0.42));
}

console.log('Generated audio assets in', OUT_DIR);

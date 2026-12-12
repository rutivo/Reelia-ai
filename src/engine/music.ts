// Música sin derechos de terceros: pistas generadas en el propio navegador con ritmo exacto,
// y música subida por el usuario (con detección de ritmo). Cuando haya catálogo con licencia,
// se añade aquí como otra fuente más.
import { beatGrid, detectBeats } from './beats';
import type { MusicChoice, MusicMood } from './types';

export interface TrackDef {
  id: string;
  name: string;
  mood: MusicMood;
  bpm: number;
  /** acordes: notas MIDI por compás */
  chords: number[][];
  drums: 'four' | 'half' | 'soft' | 'none';
  arp: boolean;
}

const Am = [57, 60, 64], F = [53, 57, 60], C = [48, 52, 55], G = [55, 59, 62], Dm = [50, 53, 57], Em = [52, 55, 59];
const Fmaj7 = [53, 57, 60, 64], Cmaj7 = [48, 52, 55, 59], Am7 = [57, 60, 64, 67], Dm7 = [50, 53, 57, 60];

export const TRACKS: TrackDef[] = [
  { id: 'gen-pulso', name: 'Pulso (enérgica)', mood: 'energetic', bpm: 122, chords: [Am, F, C, G], drums: 'four', arp: true },
  { id: 'gen-neon', name: 'Neón (enérgica)', mood: 'energetic', bpm: 128, chords: [Dm, F, C, Am], drums: 'four', arp: false },
  { id: 'gen-brisa', name: 'Brisa (relajada)', mood: 'chill', bpm: 92, chords: [Fmaj7, Cmaj7, Am7, Dm7], drums: 'half', arp: true },
  { id: 'gen-seda', name: 'Seda (elegante)', mood: 'elegant', bpm: 84, chords: [Cmaj7, Am7, Fmaj7, G], drums: 'soft', arp: true },
  { id: 'gen-horizonte', name: 'Horizonte (épica)', mood: 'epic', bpm: 100, chords: [Am, F, C, Em], drums: 'half', arp: false },
];

export const TRACK_SECONDS = 64;

const cache = new Map<string, Promise<string>>();

export function tracksForMood(mood: MusicMood): TrackDef[] {
  const list = TRACKS.filter((t) => t.mood === mood);
  return list.length ? list : TRACKS;
}

export function musicChoiceForTrack(t: TrackDef, volume = 0.8): MusicChoice {
  return { trackId: t.id, bpm: t.bpm, offset: 0, beats: beatGrid(t.bpm, 0, TRACK_SECONDS), volume };
}

/** URL (blob) del audio de una pista generada. Se genera una vez por sesión. */
export function trackUrl(id: string): Promise<string> {
  const def = TRACKS.find((t) => t.id === id);
  if (!def) return Promise.reject(new Error('Pista no encontrada'));
  if (!cache.has(id)) cache.set(id, renderTrack(def).then((b) => URL.createObjectURL(b)));
  return cache.get(id)!;
}

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

async function renderTrack(def: TrackDef): Promise<Blob> {
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, sr * TRACK_SECONDS, sr);
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -14;
  master.ratio.value = 3;
  const out = ctx.createGain();
  out.gain.value = 0.9;
  master.connect(out).connect(ctx.destination);

  const beat = 60 / def.bpm;
  const bar = beat * 4;
  const noise = ctx.createBuffer(1, sr, sr);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const kick = (t: number, gain = 1) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.9 * gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.4);
  };
  const hit = (t: number, freq: number, q: number, dur: number, gain: number, type: BiquadFilterType) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t, Math.random() * 0.5, dur + 0.05);
  };
  const tone = (t: number, midi: number, dur: number, gain: number, type: OscillatorType, cutoff: number, attack = 0.01, detune = 0) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz(midi);
    o.detune.value = detune;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, Math.max(t + attack, t + dur - 0.08));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  };

  const bars = Math.ceil(TRACK_SECONDS / bar);
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar;
    const chord = def.chords[b % def.chords.length];
    const intro = b < 1; // primer compás sin batería fuerte: entrada suave pero con pulso
    // colchón armónico
    for (const n of chord) {
      tone(t0, n + 12, bar, 0.045, 'sawtooth', def.mood === 'elegant' ? 1400 : 2200, 0.25, -7);
      tone(t0, n + 12, bar, 0.045, 'sawtooth', def.mood === 'elegant' ? 1400 : 2200, 0.25, 7);
    }
    // bajo
    for (let e = 0; e < 8; e++) {
      const t = t0 + e * (beat / 2);
      if (def.drums === 'soft' && e % 2) continue;
      tone(t, chord[0] - 12, beat / 2 - 0.02, intro ? 0.12 : 0.2, 'sawtooth', 380);
    }
    // arpegio
    if (def.arp) {
      for (let s = 0; s < 8; s++) {
        const n = chord[s % chord.length] + 24;
        tone(t0 + s * (beat / 2), n, beat / 2, 0.05, 'triangle', 5000, 0.005);
      }
    }
    // batería
    for (let k = 0; k < 4; k++) {
      const t = t0 + k * beat;
      if (def.drums === 'four') kick(t, intro ? 0.6 : 1);
      if (def.drums === 'half' && (k === 0 || k === 2)) kick(t);
      if (def.drums === 'soft' && k === 0) kick(t, 0.55);
      if (!intro && (def.drums === 'four' || def.drums === 'half') && (k === 1 || k === 3)) hit(t, 1800, 0.8, 0.18, 0.35, 'bandpass');
      if (def.drums !== 'none') hit(t + beat / 2, 9000, 0.7, 0.05, def.drums === 'soft' ? 0.08 : 0.16, 'highpass');
      if (def.drums === 'four' && !intro) hit(t + beat / 4, 10000, 0.7, 0.03, 0.06, 'highpass');
    }
  }
  const buf = await ctx.startRendering();
  return toWav(buf);
}

export function toWav(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels;
  const len = buf.length * ch * 2;
  const ab = new ArrayBuffer(44 + len);
  const v = new DataView(ab);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + len, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, buf.sampleRate, true);
  v.setUint32(28, buf.sampleRate * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, len, true);
  const chans = [...Array(ch)].map((_, i) => buf.getChannelData(i));
  let o = 44;
  for (let i = 0; i < buf.length; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

/** Analiza una canción subida por el usuario y devuelve su ritmo. */
export async function analyzeUserMusic(file: Blob, trackId: string): Promise<MusicChoice> {
  const ctx = new OfflineAudioContext(1, 44100, 44100);
  const audio = await ctx.decodeAudioData(await file.arrayBuffer());
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const d = audio.getChannelData(c);
    for (let i = 0; i < d.length; i++) mono[i] += d[i] / audio.numberOfChannels;
  }
  const { bpm, offset, beats } = detectBeats(mono, audio.sampleRate);
  return { trackId, bpm, offset, beats, volume: 0.8 };
}

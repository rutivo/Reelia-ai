import { describe, expect, it } from 'vitest';
import { brightness, detectSceneCuts, frameDifference, sharpness, shotQuality, toLuma } from './metrics';
import { beatGrid, detectBeats } from './beats';
import { buildEdl, clampWords, FPS } from './rules';
import { fallbackPlan, parsePlan, type DirectorInput } from './director';
import { limitCandidates, sceneRanges, videoCandidates } from './candidates';
import { STYLES } from './styles';
import type { BrandKit, Candidate, DirectorPlan, MediaItem } from './types';

const brand: BrandKit = { name: 'Bar Pepe', primary: '#f00', secondary: '#200', font: 'montserrat', phone: '600', web: '', instagram: '', address: '' };

function cand(id: string, kind: 'video' | 'photo', len = 4, score = 0.7): Candidate {
  return { id, mediaId: `m_${id}`, kind, start: 0, end: kind === 'video' ? len : 0, score, thumb: 'data:image/jpeg;base64,AA', stats: { sharpness: 0.6, brightness: 0.5, motion: 0.03 } };
}

function plan(ids: string[], over: Partial<DirectorPlan> = {}): DirectorPlan {
  return {
    brief: { business: 'Bar', message: '', audience: '', cta: 'Reserva' },
    style: 'dinamico',
    styleReason: '',
    structure: '',
    hook: 'La mejor tortilla de todo Madrid y alrededores sin duda',
    shots: ids.map((id) => ({ candidateId: id, purpose: '', focusX: 0.5, focusY: 0.5, motion: 'push-in', text: `Texto ${id}` })),
    cta: 'Reserva tu mesa',
    endTitle: 'Bar Pepe',
    musicMood: 'energetic',
    grade: 'warm',
    source: 'ai',
    ...over,
  };
}

const music = (bpm = 120) => ({ trackId: 't', bpm, offset: 0, beats: beatGrid(bpm, 0, 64), volume: 0.8 });

describe('métricas', () => {
  it('distingue una imagen nítida de una plana', () => {
    const w = 40, h = 40;
    const flat = new Uint8ClampedArray(w * h * 4).fill(128);
    const checker = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const v = ((i % w) + Math.floor(i / w)) % 2 ? 255 : 0;
      checker.set([v, v, v, 255], i * 4);
    }
    expect(sharpness(toLuma(checker, w, h), w, h)).toBeGreaterThan(0.9);
    expect(sharpness(toLuma(flat, w, h), w, h)).toBe(0);
    expect(brightness(toLuma(flat, w, h))).toBeCloseTo(128 / 255, 2);
  });
  it('detecta cortes de escena', () => {
    const a = new Float32Array(100).fill(10);
    const b = new Float32Array(100).fill(200);
    expect(frameDifference(a, b)).toBeGreaterThan(0.7);
    expect(detectSceneCuts([0, 1, 2, 3, 4], [0, 0.01, 0.02, 0.6, 0.01])).toEqual([3]);
  });
  it('puntúa peor un plano oscuro y borroso', () => {
    expect(shotQuality({ sharpness: 0.05, brightness: 0.08, motion: 0.02 })).toBeLessThan(shotQuality({ sharpness: 0.7, brightness: 0.5, motion: 0.03 }));
  });
});

describe('ritmo', () => {
  it('detecta 120 BPM en un metrónomo', () => {
    const sr = 22050;
    const s = new Float32Array(sr * 12);
    for (let t = 0.25; t < 12; t += 0.5) {
      const o = Math.floor(t * sr);
      for (let i = 0; i < 400; i++) s[o + i] = Math.sin(i / 3) * Math.exp(-i / 120);
    }
    const r = detectBeats(s, sr);
    expect(Math.abs(r.bpm - 120)).toBeLessThan(3);
    const d = (((r.offset - 0.25) % 0.5) + 0.5) % 0.5;
    expect(Math.min(d, 0.5 - d)).toBeLessThan(0.05);
  });
});

describe('candidatos', () => {
  it('divide por escenas y elige ventanas sin solapar', () => {
    expect(sceneRanges(10, [4])).toEqual([[0, 4], [4, 10]]);
    const media: MediaItem = { id: 'v', kind: 'video', name: 'v.mp4', width: 1920, height: 1080, duration: 10 };
    const samples = Array.from({ length: 20 }, (_, i) => ({ t: i * 0.5, sharpness: i < 8 ? 0.1 : 0.8, brightness: 0.5, motion: 0.03, saturation: 0.4 }));
    const out = videoCandidates(media, { mediaId: 'v', samples, sceneCuts: [] }, () => 'x');
    expect(out.length).toBeGreaterThan(0);
    for (let i = 1; i < out.length; i++) expect(out[i].start).toBeGreaterThanOrEqual(out[i - 1].end);
    // el mejor tramo está en la parte nítida
    expect(Math.max(...out.map((c) => c.score))).toBeGreaterThan(0.6);
  });
  it('limita el total sin dejar fuera archivos', () => {
    const all = [cand('a', 'photo', 0, 0.9), cand('b', 'photo', 0, 0.2), cand('c', 'photo', 0, 0.8)];
    const out = limitCandidates(all, 2);
    expect(out).toHaveLength(2);
  });
});

describe('reglas de oficio', () => {
  it('corta siempre en golpes de música y respeta la duración', () => {
    const cs = Array.from({ length: 12 }, (_, i) => cand(`c${i}`, i % 2 ? 'photo' : 'video', 6));
    const { edl } = buildEdl({ plan: plan(cs.map((c) => c.id)), candidates: cs, brand, music: music(120), targetSeconds: 30 });
    const beatFrames = (60 / 120) * FPS;
    for (const c of edl.clips) expect((c.from / beatFrames) % 1).toBeCloseTo(0, 5);
    const secs = edl.durationInFrames / FPS;
    expect(secs).toBeGreaterThan(27);
    expect(secs).toBeLessThan(33);
    expect(edl.endCard.from + edl.endCard.durationInFrames).toBe(edl.durationInFrames);
  });
  it('limita transiciones, palabras y duración por plano según el estilo', () => {
    const cs = Array.from({ length: 10 }, (_, i) => cand(`c${i}`, 'photo'));
    const p = plan(cs.map((c) => c.id));
    p.shots.forEach((s) => (s.transitionIn = 'zoom'));
    const { edl } = buildEdl({ plan: p, candidates: cs, brand, music: music(100), targetSeconds: 30 });
    const rules = STYLES[edl.style];
    expect(edl.clips.filter((c) => c.transitionIn !== 'cut').length).toBeLessThanOrEqual(rules.maxTransitions);
    expect(edl.clips[0].transitionIn).toBe('cut');
    for (const t of edl.texts) expect(t.text.replace('…', '').split(' ').length).toBeLessThanOrEqual(7);
    for (const c of edl.clips) expect(c.durationInFrames / FPS).toBeLessThanOrEqual(rules.maxShotSec + 0.61);
  });
  it('no usa más metraje del que tiene un vídeo', () => {
    const cs = [cand('a', 'video', 1.0), cand('b', 'video', 1.0), cand('c', 'video', 1.0)];
    const { edl, warnings } = buildEdl({ plan: plan(['a', 'b', 'c'], { style: 'cinematic' }), candidates: cs, brand, music: music(120), targetSeconds: 30 });
    for (const c of edl.clips) {
      const used = (c.durationInFrames / FPS) * c.playbackRate;
      expect(used).toBeLessThanOrEqual(1.0 + 1e-6);
      expect(c.playbackRate).toBeGreaterThanOrEqual(0.5);
    }
    expect(warnings.length).toBe(1);
  });
  it('aplica ediciones del usuario: orden, textos y estilo', () => {
    const cs = Array.from({ length: 5 }, (_, i) => cand(`c${i}`, 'photo'));
    const { edl } = buildEdl({
      plan: plan(cs.map((c) => c.id)),
      candidates: cs,
      brand,
      music: music(),
      targetSeconds: 15,
      edits: { order: ['c3', 'c1'], hook: 'Hola', style: 'elegante', cta: 'Llama ya' },
    });
    expect(edl.clips.map((c) => c.candidateId)).toEqual(['c3', 'c1']);
    expect(edl.texts[0].text).toBe('Hola');
    expect(edl.style).toBe('elegante');
    expect(edl.endCard.cta).toBe('Llama ya');
  });
  it('descarta escenas malas y abre con una buena aunque la IA diga otra cosa', () => {
    const cs = [cand('malo', 'photo', 0, 0.15), cand('flojo', 'photo', 0, 0.4), cand('top', 'photo', 0, 0.9), cand('ok', 'photo', 0, 0.7)];
    const { edl, warnings } = buildEdl({ plan: plan(['malo', 'flojo', 'top', 'ok']), candidates: cs, brand, music: music(), targetSeconds: 15 });
    const ids = edl.clips.map((c) => c.candidateId);
    expect(ids).not.toContain('malo');
    expect(ids[0]).toBe('top');
    expect(warnings.some((w) => w.includes('descartado'))).toBe(true);
  });
  it('recorta textos largos', () => {
    expect(clampWords('uno dos tres cuatro cinco seis siete ocho', 7)).toBe('uno dos tres cuatro cinco seis siete…');
  });
});

describe('director', () => {
  const input: DirectorInput = { sector: 'restaurante', stylePref: 'auto', brand, note: '', mode: 'reel', targetSeconds: 30, candidates: [cand('a', 'video'), cand('b', 'photo', 0, 0.9), cand('c', 'photo', 0, 0.4)] };
  it('valida y limpia la respuesta de la IA', () => {
    const raw = { ...plan(['b', 'zzz', 'a', 'b']), motion: 'x' };
    raw.shots[0].motion = 'volar' as never;
    const p = parsePlan(JSON.stringify(raw), input, 'm');
    expect(p.shots.map((s) => s.candidateId)).toEqual(['b', 'a']);
    expect(p.shots[0].motion).toBe('push-in');
    expect(p.source).toBe('ai');
  });
  it('rechaza un plan sin escenas válidas', () => {
    expect(() => parsePlan(plan(['nope']), input)).toThrow();
  });
  it('el plan de respaldo abre con la mejor escena y usa todas las buenas', () => {
    const p = fallbackPlan(input);
    expect(p.shots[0].candidateId).toBe('b');
    expect(p.source).toBe('fallback');
    expect(new Set(p.shots.map((s) => s.candidateId)).size).toBe(p.shots.length);
  });
});

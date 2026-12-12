// Elige los mejores fragmentos de cada vídeo y las mejores fotos.
import { shotQuality } from './metrics';
import type { Candidate, FrameSample, MediaAnalysis, MediaItem } from './types';

export interface CandidateOptions {
  minLen: number;
  idealLen: number;
  maxPerVideo: number;
  maxTotal: number;
}

export const DEFAULT_CANDIDATE_OPTIONS: CandidateOptions = {
  minLen: 1.2,
  idealLen: 3,
  maxPerVideo: 4,
  maxTotal: 24,
};

function avg(samples: FrameSample[], key: keyof FrameSample): number {
  if (!samples.length) return 0;
  return samples.reduce((s, x) => s + (x[key] as number), 0) / samples.length;
}

/** Divide un vídeo en tramos separados por cortes de escena. */
export function sceneRanges(duration: number, cuts: number[]): Array<[number, number]> {
  const points = [0, ...cuts.filter((c) => c > 0.2 && c < duration - 0.2), duration];
  const out: Array<[number, number]> = [];
  for (let i = 0; i < points.length - 1; i++) out.push([points[i], points[i + 1]]);
  return out;
}

/**
 * Para cada vídeo busca ventanas dentro de cada escena con la mejor nota.
 * No solapa ventanas y se queda con las mejores por vídeo.
 */
export function videoCandidates(
  media: MediaItem,
  analysis: MediaAnalysis,
  thumbFor: (t: number) => string,
  opts: CandidateOptions = DEFAULT_CANDIDATE_OPTIONS,
): Candidate[] {
  const windows: Array<{ start: number; end: number; score: number; stats: Candidate['stats'] }> = [];
  for (const [a, b] of sceneRanges(media.duration, analysis.sceneCuts)) {
    const len = b - a;
    if (len < opts.minLen) continue;
    const win = Math.min(opts.idealLen, len);
    const step = Math.max(0.5, win / 2);
    for (let s = a; s + win <= b + 1e-6; s += step) {
      const inside = analysis.samples.filter((x) => x.t >= s && x.t <= s + win);
      if (!inside.length) continue;
      // el peor fotograma cuenta: un tramo con un momento borroso no es bueno
      const minSharp = Math.min(...inside.map((x) => x.sharpness));
      const stats = {
        sharpness: (avg(inside, 'sharpness') + minSharp) / 2,
        brightness: avg(inside, 'brightness'),
        motion: avg(inside, 'motion'),
      };
      const score = shotQuality({ ...stats, saturation: avg(inside, 'saturation') });
      windows.push({ start: s, end: s + win, score, stats });
    }
  }
  windows.sort((x, y) => y.score - x.score);
  const chosen: typeof windows = [];
  for (const w of windows) {
    if (chosen.length >= opts.maxPerVideo) break;
    if (chosen.some((c) => w.start < c.end + 0.3 && w.end > c.start - 0.3)) continue;
    chosen.push(w);
  }
  chosen.sort((x, y) => x.start - y.start);
  return chosen.map((w, i) => ({
    id: `${media.id}_v${i}`,
    mediaId: media.id,
    kind: 'video',
    start: round(w.start),
    end: round(w.end),
    score: round(w.score),
    thumb: thumbFor((w.start + w.end) / 2),
    stats: { sharpness: round(w.stats.sharpness), brightness: round(w.stats.brightness), motion: round(w.stats.motion) },
  }));
}

export function photoCandidate(media: MediaItem, sample: FrameSample, thumb: string): Candidate {
  const stats = { sharpness: sample.sharpness, brightness: sample.brightness, motion: 0 };
  return {
    id: `${media.id}_p`,
    mediaId: media.id,
    kind: 'photo',
    start: 0,
    end: 0,
    score: round(shotQuality({ ...stats, motion: 0.03, saturation: sample.saturation })),
    thumb,
    stats: { sharpness: round(stats.sharpness), brightness: round(stats.brightness), motion: 0 },
  };
}

/** Limita el total quedándose con los mejores, pero sin dejar fuera ningún archivo entero si se puede. */
export function limitCandidates(all: Candidate[], maxTotal: number): Candidate[] {
  if (all.length <= maxTotal) return all;
  const byMedia = new Map<string, Candidate[]>();
  for (const c of all) byMedia.set(c.mediaId, [...(byMedia.get(c.mediaId) ?? []), c]);
  const keep = new Set<string>();
  // el mejor de cada archivo primero
  const bests = [...byMedia.values()].map((list) => [...list].sort((a, b) => b.score - a.score)[0]);
  bests.sort((a, b) => b.score - a.score);
  for (const c of bests) if (keep.size < maxTotal) keep.add(c.id);
  for (const c of [...all].sort((a, b) => b.score - a.score)) {
    if (keep.size >= maxTotal) break;
    keep.add(c.id);
  }
  return all.filter((c) => keep.has(c.id));
}

function round(x: number): number {
  return Math.round(x * 1000) / 1000;
}

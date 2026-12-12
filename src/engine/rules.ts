// Reglas de oficio: convierten el plan del director en un guion de montaje exacto.
// Aquí se garantiza que el vídeo nunca sale mal montado, decida lo que decida la IA.
import { STYLES } from './styles';
import type {
  BrandKit,
  Candidate,
  Clip,
  DirectorPlan,
  EditDecisionList,
  Motion,
  MusicChoice,
  PlannedShot,
  TextOverlay,
  Transition,
  UserEdits,
} from './types';

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const MAX_WORDS = 7;
export const MIN_SCORE = 0.32;
export const HOOK_MIN_SCORE = 0.5;

export interface BuildInput {
  plan: DirectorPlan;
  candidates: Candidate[];
  brand: BrandKit;
  music: MusicChoice;
  edits?: UserEdits;
  targetSeconds?: number;
}

export interface BuildResult {
  edl: EditDecisionList;
  warnings: string[];
}

export function clampWords(text: string, max = MAX_WORDS): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= max) return words.join(' ');
  return words.slice(0, max).join(' ').replace(/[,;:.]+$/, '') + '…';
}

interface Planned {
  cand: Candidate;
  shot: PlannedShot;
  beats: number;
  rate: number;
}

export function buildEdl(input: BuildInput): BuildResult {
  const warnings: string[] = [];
  const edits = input.edits ?? {};
  const styleId = edits.style ?? input.plan.style;
  const rules = STYLES[styleId];
  const period = 60 / input.music.bpm;
  const target = edits.targetSeconds ?? input.targetSeconds ?? 30;

  const byId = new Map(input.candidates.map((c) => [c.id, c]));
  const planShots = new Map(input.plan.shots.map((s) => [s.candidateId, s]));
  let orderIds = (edits.order ?? input.plan.shots.map((s) => s.candidateId)).filter(
    (id, i, arr) => byId.has(id) && arr.indexOf(id) === i,
  );
  if (orderIds.length === 0) throw new Error('No hay escenas utilizables para montar el vídeo.');
  if (!edits.order) {
    // control de calidad: fuera escenas muy oscuras o borrosas aunque las pida la IA
    const good = orderIds.filter((id) => byId.get(id)!.score >= MIN_SCORE);
    if (good.length >= 2 && good.length < orderIds.length) {
      const n = orderIds.length - good.length;
      warnings.push(`Se ${n === 1 ? 'ha descartado 1 escena oscura o borrosa' : `han descartado ${n} escenas oscuras o borrosas`}.`);
      orderIds = good;
    }
    // el gancho tiene que ser de las mejores imágenes
    const first = byId.get(orderIds[0])!;
    const best = orderIds.map((id) => byId.get(id)!).reduce((a, b) => (b.score > a.score ? b : a));
    if (first.score < HOOK_MIN_SCORE && best.score - first.score > 0.15) {
      orderIds = [best.id, ...orderIds.filter((id) => id !== best.id)];
    }
  }

  // cierre de marca: al menos 2,4 s, en golpes enteros
  const endBeats = Math.max(2, Math.ceil(2.4 / period));
  const endSec = endBeats * period;
  const contentTarget = Math.max(period * 2, target - endSec);

  const beatsFor = (sec: number) => Math.max(1, Math.round(sec / period));
  const minBeats = beatsFor(rules.minShotSec);
  const maxBeats = Math.max(minBeats, Math.floor(rules.maxShotSec / period));

  // 1. duración de cada plano según el patrón del estilo
  let items: Planned[] = orderIds.map((id, i) => {
    const cand = byId.get(id)!;
    const shot = planShots.get(id) ?? defaultShot(id, i);
    let beats = rules.beatsPattern[i % rules.beatsPattern.length];
    if (i === 0) beats = Math.min(beats, Math.max(1, Math.floor(2 / period))); // el gancho entra rápido
    beats = clamp(beats, minBeats, maxBeats);
    return { cand, shot, beats, rate: 1 };
  });

  // 2. si sobran planos, quita los de menor nota (nunca el primero ni los dos últimos)
  const total = () => items.reduce((s, x) => s + x.beats * period, 0);
  while (total() > contentTarget + period * 0.5 && items.length > 3) {
    const middle = items.slice(1, -2);
    if (!middle.length) break;
    const worst = middle.reduce((a, b) => (b.cand.score < a.cand.score ? b : a));
    items = items.filter((x) => x !== worst);
  }
  // si aún sobra, recorta golpes empezando por los planos más largos
  while (total() > contentTarget + period * 0.5) {
    const longest = items.reduce((a, b) => (b.beats > a.beats ? b : a));
    if (longest.beats <= 1) break;
    longest.beats--;
  }
  // 3. si falta, alarga planos dentro de los límites del estilo
  let guard = 0;
  while (total() < contentTarget - period * 0.5 && guard++ < 500) {
    const extendable = items.filter((x) => x.beats < maxBeats && fitsVideo(x, x.beats + 1, period));
    if (!extendable.length) break;
    const shortest = extendable.reduce((a, b) => (b.beats < a.beats ? b : a));
    shortest.beats++;
  }
  // 4. vídeos más cortos que su plano: menos golpes o cámara lenta suave
  for (const it of items) {
    if (it.cand.kind !== 'video') continue;
    const available = it.cand.end - it.cand.start;
    while (!fitsVideo(it, it.beats, period) && it.beats > 1) it.beats--;
    const need = it.beats * period;
    if (available < need) it.rate = Math.max(0.5, available / need);
  }

  if (total() < contentTarget - period * 1.5) {
    warnings.push(
      `Con este material el vídeo dura ${Math.round(total() + endSec)} s en vez de ${target} s. Sube más fotos o vídeos para alargarlo.`,
    );
  }

  // 5. transiciones: pocas y bien colocadas
  const transitionSlots = pickTransitionSlots(items, rules.maxTransitions);

  const clips: Clip[] = [];
  let frame = 0;
  items.forEach((it, i) => {
    const dur = Math.round(it.beats * period * FPS);
    const needSec = (it.beats * period) * it.rate;
    const available = it.cand.end - it.cand.start;
    const trimStart = it.cand.kind === 'video' ? it.cand.start + Math.max(0, (available - needSec) / 2) : 0;
    let transitionIn: Transition = 'cut';
    if (i > 0 && transitionSlots.has(i)) {
      const wanted = it.shot.transitionIn;
      transitionIn = wanted && wanted !== 'cut' && rules.transitions.includes(wanted)
        ? wanted
        : rules.transitions[i % rules.transitions.length];
    }
    clips.push({
      id: `clip_${i}_${it.cand.id}`,
      candidateId: it.cand.id,
      mediaId: it.cand.mediaId,
      kind: it.cand.kind,
      from: frame,
      durationInFrames: dur,
      trimStart: round(trimStart),
      playbackRate: round(it.rate),
      motion: chooseMotion(it, i, rules.motions),
      focusX: clamp01(it.shot.focusX),
      focusY: clamp01(it.shot.focusY),
      transitionIn,
    });
    frame += dur;
  });

  const contentFrames = frame;
  const endFrames = Math.round(endSec * FPS);

  // 6. textos: gancho al principio, frases cortas en algunos planos, nunca encima del cierre
  const texts: TextOverlay[] = [];
  const hook = clampWords(edits.hook ?? input.plan.hook);
  if (hook) {
    const hookEnd = Math.min(contentFrames, Math.max(clips[0].durationInFrames, Math.round(2.2 * FPS)));
    texts.push({ id: 'hook', from: 0, durationInFrames: hookEnd, text: hook, role: 'hook', position: 'center' });
  }
  let lastTextEnd = texts[0] ? texts[0].durationInFrames : 0;
  clips.forEach((c, i) => {
    if (i === 0) return;
    const raw = edits.shotTexts?.[c.candidateId] ?? planShots.get(c.candidateId)?.text;
    if (!raw || !raw.trim()) return;
    if (c.from < lastTextEnd + Math.round(0.4 * FPS)) return; // deja respirar entre textos
    const dur = Math.max(c.durationInFrames, Math.round(1.4 * FPS));
    const end = Math.min(contentFrames, c.from + dur);
    if (end - c.from < Math.round(0.8 * FPS)) return;
    texts.push({ id: `t_${c.candidateId}`, from: c.from, durationInFrames: end - c.from, text: clampWords(raw), role: 'line', position: 'lower' });
    lastTextEnd = end;
  });

  const edl: EditDecisionList = {
    fps: FPS,
    width: WIDTH,
    height: HEIGHT,
    durationInFrames: contentFrames + endFrames,
    style: styleId,
    grade: input.plan.grade ?? rules.defaultGrade,
    clips,
    texts,
    endCard: {
      from: contentFrames,
      durationInFrames: endFrames,
      title: clampWords(edits.endTitle ?? input.plan.endTitle ?? input.brand.name, 6),
      cta: clampWords(edits.cta ?? input.plan.cta, 6),
    },
    music: input.music,
    brand: input.brand,
  };
  return { edl, warnings };
}

function fitsVideo(it: Planned, beats: number, period: number): boolean {
  if (it.cand.kind !== 'video') return true;
  return it.cand.end - it.cand.start >= beats * period * 0.98;
}

function pickTransitionSlots(items: Planned[], max: number): Set<number> {
  const slots = new Set<number>();
  if (items.length < 3 || max <= 0) return slots;
  // primero donde el director las pidió
  items.forEach((it, i) => {
    if (i > 0 && slots.size < max && it.shot.transitionIn && it.shot.transitionIn !== 'cut') slots.add(i);
  });
  // si pidió ninguna, una a mitad de vídeo marca el cambio de sección
  if (slots.size === 0) slots.add(Math.floor(items.length / 2));
  return slots;
}

function chooseMotion(it: Planned, i: number, allowed: Motion[]): Motion {
  // un vídeo que ya se mueve no necesita más movimiento: se queda casi quieto
  if (it.cand.kind === 'video' && it.cand.stats.motion > 0.08) return 'static';
  if (it.shot.motion && allowed.includes(it.shot.motion)) return it.shot.motion;
  return allowed[i % allowed.length];
}

function defaultShot(candidateId: string, i: number): PlannedShot {
  return { candidateId, purpose: 'escena', focusX: 0.5, focusY: 0.45, motion: i % 2 ? 'pan-left' : 'push-in' };
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const clamp01 = (x: number) => (Number.isFinite(x) ? clamp(x, 0, 1) : 0.5);
const round = (x: number) => Math.round(x * 1000) / 1000;

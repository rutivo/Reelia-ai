// Director creativo: prepara la petición a la IA, valida su respuesta
// y ofrece un plan automático de respaldo si la IA no está disponible.
import { z } from 'zod';
import { SECTORS } from './sectors';
import { STYLES, STYLE_IDS } from './styles';
import type { BrandKit, Candidate, DirectorPlan, Sector, StyleId } from './types';

export interface DirectorInput {
  sector: Sector;
  stylePref: StyleId | 'auto';
  brand: BrandKit;
  /** lo que el usuario quiere anunciar (opcional) */
  note: string;
  /** modo: reel normal o anuncio con oferta */
  mode: 'reel' | 'anuncio';
  targetSeconds: number;
  candidates: Candidate[];
}

export interface DirectorRequest {
  system: string;
  prompt: string;
  images: Array<{ id: string; dataUrl: string }>;
  schema: Record<string, unknown>;
}

const MOTIONS = ['push-in', 'pull-out', 'pan-left', 'pan-right', 'rise', 'static'] as const;
const TRANSITIONS = ['cut', 'fade', 'zoom', 'whip', 'flash'] as const;
const GRADES = ['neutral', 'warm', 'cool', 'vivid', 'moody', 'clean'] as const;
const MOODS = ['energetic', 'chill', 'elegant', 'epic'] as const;

/** Esquema JSON que se exige a la IA. */
export const PLAN_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    brief: {
      type: 'object',
      properties: {
        business: { type: 'string' },
        message: { type: 'string' },
        audience: { type: 'string' },
        cta: { type: 'string' },
      },
      required: ['business', 'message', 'audience', 'cta'],
    },
    style: { type: 'string', enum: STYLE_IDS },
    styleReason: { type: 'string' },
    structure: { type: 'string' },
    hook: { type: 'string' },
    shots: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          candidateId: { type: 'string' },
          purpose: { type: 'string' },
          focusX: { type: 'number' },
          focusY: { type: 'number' },
          motion: { type: 'string', enum: [...MOTIONS] },
          text: { type: 'string' },
          transitionIn: { type: 'string', enum: [...TRANSITIONS] },
        },
        required: ['candidateId', 'purpose', 'focusX', 'focusY', 'motion'],
      },
    },
    cta: { type: 'string' },
    endTitle: { type: 'string' },
    musicMood: { type: 'string', enum: [...MOODS] },
    grade: { type: 'string', enum: [...GRADES] },
  },
  required: ['brief', 'style', 'styleReason', 'structure', 'hook', 'shots', 'cta', 'endTitle', 'musicMood', 'grade'],
};

export function buildDirectorRequest(input: DirectorInput): DirectorRequest {
  const sector = SECTORS[input.sector];
  const styleList = STYLE_IDS.map((id) => `- ${id}: ${STYLES[id].name}. ${STYLES[id].description}`).join('\n');
  const system = [
    'Eres el director creativo de Reelia, un editor profesional de anuncios verticales (Reels, TikTok, Shorts) para pequeños negocios en España.',
    'Tu trabajo: mirar las escenas disponibles, entender el negocio y decidir un montaje que venda, con personalidad propia, nunca una plantilla.',
    'Reglas:',
    '- El primer plano debe parar el scroll: la imagen más fuerte, con movimiento o detalle apetecible.',
    '- Elige solo escenas buenas. Descarta borrosas, oscuras, repetidas o sin interés. No repitas escenas.',
    '- Ordena con criterio narrativo, no por orden de archivo.',
    '- Textos en español natural de España, cortos (máximo 6 palabras), sin emojis, sin hashtags, sin inventar precios, datos ni promesas que no se vean en el material o en la nota del cliente.',
    '- No pongas texto en todas las escenas: 2 a 4 frases en total, aparte del gancho.',
    '- focusX y focusY (0 a 1) marcan dónde está lo importante en la imagen original, para reencuadrar en vertical sin cortarlo.',
    '- Transiciones: casi todo cortes. Como mucho 2 escenas con transitionIn distinto de "cut".',
    '- Respeta el producto real: nada de exagerar resultados.',
    '- Responde solo con el JSON pedido.',
  ].join('\n');

  const scenes = input.candidates
    .map(
      (c) =>
        `${c.id}: ${c.kind === 'video' ? `vídeo, ${(c.end - c.start).toFixed(1)} s` : 'foto'}, nitidez ${pct(c.stats.sharpness)}, luz ${pct(c.stats.brightness)}, movimiento ${pct(c.stats.motion * 5)}, nota técnica ${pct(c.score)}`,
    )
    .join('\n');

  const prompt = [
    `Negocio: ${input.brand.name || 'sin nombre indicado'}. Sector: ${sector.name}.`,
    input.brand.address ? `Ubicación: ${input.brand.address}.` : '',
    input.note ? `Lo que el cliente quiere comunicar: «${input.note}».` : 'El cliente no ha escrito mensaje: dedúcelo del material.',
    input.mode === 'anuncio'
      ? 'Formato: anuncio de producto o promoción. Si hay una oferta en la nota, debe quedar clara en un texto y en el cierre.'
      : 'Formato: Reel promocional.',
    `Duración objetivo: ${input.targetSeconds} segundos (incluido un cierre de marca de unos 3 s). Elige escenas suficientes para llenarla.`,
    '',
    `Criterio del sector: ${sector.guide}`,
    `Estructura habitual: ${sector.structure}`,
    `Ejemplos de llamada a la acción: ${sector.ctaExamples.join(', ')}.`,
    '',
    'Estilos disponibles:',
    styleList,
    input.stylePref === 'auto'
      ? 'Recomienda el estilo que mejor encaje con este material y negocio, y explica por qué en styleReason (una frase).'
      : `El cliente ha elegido el estilo "${input.stylePref}". Úsalo y explica en styleReason cómo lo aplicas.`,
    '',
    'Escenas disponibles (después van sus imágenes, cada una precedida de su id):',
    scenes,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    system,
    prompt,
    images: input.candidates.map((c) => ({ id: c.id, dataUrl: c.thumb })),
    schema: PLAN_JSON_SCHEMA,
  };
}

const shotSchema = z.object({
  candidateId: z.string(),
  purpose: z.string().catch(''),
  focusX: z.number().catch(0.5),
  focusY: z.number().catch(0.45),
  motion: z.enum(MOTIONS).catch('push-in'),
  text: z.string().optional().catch(undefined),
  transitionIn: z.enum(TRANSITIONS).optional().catch(undefined),
});

const planSchema = z.object({
  brief: z.object({
    business: z.string().catch(''),
    message: z.string().catch(''),
    audience: z.string().catch(''),
    cta: z.string().catch(''),
  }),
  style: z.enum(STYLE_IDS as [StyleId, ...StyleId[]]),
  styleReason: z.string().catch(''),
  structure: z.string().catch(''),
  hook: z.string().catch(''),
  shots: z.array(shotSchema),
  cta: z.string().catch(''),
  endTitle: z.string().catch(''),
  musicMood: z.enum(MOODS).catch('energetic'),
  grade: z.enum(GRADES).catch('neutral'),
});

/** Valida y limpia la respuesta de la IA. Lanza error si no es usable. */
export function parsePlan(raw: unknown, input: DirectorInput, model?: string): DirectorPlan {
  const parsed = planSchema.parse(typeof raw === 'string' ? JSON.parse(raw) : raw);
  const valid = new Set(input.candidates.map((c) => c.id));
  const seen = new Set<string>();
  const shots = parsed.shots.filter((s) => {
    if (!valid.has(s.candidateId) || seen.has(s.candidateId)) return false;
    seen.add(s.candidateId);
    return true;
  });
  if (shots.length === 0) throw new Error('La IA no eligió ninguna escena válida.');
  const sector = SECTORS[input.sector];
  return {
    ...parsed,
    style: input.stylePref === 'auto' ? parsed.style : input.stylePref,
    shots,
    cta: parsed.cta || sector.ctaExamples[0],
    endTitle: parsed.endTitle || input.brand.name,
    source: 'ai',
    model,
  };
}

/**
 * Plan de respaldo sin IA: usa la nota técnica de cada escena y el criterio del sector.
 * Se usa si la IA falla o no hay conexión, para que el usuario siempre reciba un vídeo.
 */
export function fallbackPlan(input: DirectorInput): DirectorPlan {
  const sector = SECTORS[input.sector];
  const style: StyleId = input.stylePref === 'auto' ? sector.styles[0] : input.stylePref;
  const sorted = [...input.candidates].sort((a, b) => b.score - a.score);
  const usable = sorted.filter((c) => c.score >= 0.35);
  const pool = usable.length >= 3 ? usable : sorted;
  // la mejor abre, la segunda mejor cierra, el resto alterna fotos y vídeos
  const [first, second, ...rest] = pool;
  const videos = rest.filter((c) => c.kind === 'video');
  const photos = rest.filter((c) => c.kind === 'photo');
  const middle: Candidate[] = [];
  while (videos.length || photos.length) {
    if (videos.length) middle.push(videos.shift()!);
    if (photos.length) middle.push(photos.shift()!);
  }
  const order = [first, ...middle, second].filter(Boolean) as Candidate[];
  const motions = STYLES[style].motions;
  const note = input.note.trim();
  return {
    brief: { business: input.brand.name, message: note, audience: '', cta: sector.ctaExamples[0] },
    style,
    styleReason: 'Montaje automático sin IA, según la calidad técnica de cada escena.',
    structure: sector.structure,
    hook: note ? note : input.brand.name || sector.name,
    shots: order.map((c, i) => ({
      candidateId: c.id,
      purpose: i === 0 ? 'gancho' : 'escena',
      focusX: 0.5,
      focusY: 0.45,
      motion: motions[i % motions.length],
      text: undefined,
    })),
    cta: sector.ctaExamples[0],
    endTitle: input.brand.name || sector.name,
    musicMood: STYLES[style].mood,
    grade: STYLES[style].defaultGrade,
    source: 'fallback',
  };
}

const pct = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`;

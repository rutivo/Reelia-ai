// Proceso completo de "Crear Reel": guardar, analizar, elegir escenas y dirigir.
import { analyzeFile, selectCandidates, type AnalyzedMedia } from '../engine/analyze';
import type { BrandKit, Candidate, DirectorPlan, EditDecisionList, MusicChoice, Sector, StyleId } from '../engine/types';
import { buildEdl } from '../engine/rules';
import { musicChoiceForTrack, trackUrl, TRACKS, tracksForMood } from '../engine/music';
import { ApiDirector, planWithFallback, type CreativeDirector } from '../providers/director';
import { getFile, newId, saveFile, saveProject, type Project } from './store';

export interface CreateOptions {
  mode: 'reel' | 'anuncio';
  sector: Sector;
  stylePref: StyleId | 'auto';
  note: string;
  targetSeconds: number;
  brand: BrandKit;
}

export interface Progress {
  step: 'guardar' | 'analizar' | 'dirigir' | 'montar';
  label: string;
  /** 0..1 global */
  value: number;
}

export const MAX_FILES = 20;
export const MAX_FILE_BYTES = 1024 * 1024 * 1024;

export async function createProject(
  files: File[],
  opts: CreateOptions,
  onProgress: (p: Progress) => void,
  signal?: AbortSignal,
  director: CreativeDirector = new ApiDirector(),
): Promise<Project> {
  if (!files.length) throw new Error('Elige al menos una foto o un vídeo.');
  if (files.length > MAX_FILES) throw new Error(`Como máximo ${MAX_FILES} archivos por vídeo.`);
  const warnings: string[] = [];
  const project: Project = {
    id: newId(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    title: opts.note.trim().slice(0, 40) || `${opts.mode === 'anuncio' ? 'Anuncio' : 'Reel'} ${new Date().toLocaleDateString('es-ES')}`,
    mode: opts.mode,
    sector: opts.sector,
    stylePref: opts.stylePref,
    note: opts.note,
    targetSeconds: opts.targetSeconds,
    media: [],
    candidates: [],
    edits: {},
    warnings,
    status: 'draft',
  };

  // 1. guardar originales en el dispositivo
  const ids: string[] = [];
  for (let i = 0; i < files.length; i++) {
    check(signal);
    const f = files[i];
    if (f.size > MAX_FILE_BYTES) {
      warnings.push(`«${f.name}» pesa más de 1 GB y se ha omitido.`);
      ids.push('');
      continue;
    }
    onProgress({ step: 'guardar', label: `Guardando ${i + 1} de ${files.length}`, value: 0.05 * (i / files.length) });
    const id = `m_${newId()}`;
    await saveFile(id, f);
    ids.push(id);
  }

  // 2. análisis técnico de cada archivo
  const analyzed: AnalyzedMedia[] = [];
  for (let i = 0; i < files.length; i++) {
    check(signal);
    if (!ids[i]) continue;
    onProgress({ step: 'analizar', label: `Analizando ${i + 1} de ${files.length}: ${files[i].name}`, value: 0.05 + 0.55 * (i / files.length) });
    const url = URL.createObjectURL(files[i]);
    try {
      analyzed.push(await analyzeFile(ids[i], files[i], files[i].name, url));
    } catch (e) {
      warnings.push(`No se pudo leer «${files[i].name}»: ${e instanceof Error ? e.message : 'formato no compatible'}.`);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (!analyzed.length) throw new Error('No se pudo leer ninguno de los archivos. Prueba con fotos JPG/PNG o vídeos MP4/MOV.');
  project.media = analyzed.map((a) => a.item);
  const all: Candidate[] = analyzed.flatMap((a) => a.candidates);
  project.candidates = selectCandidates(all);
  if (project.candidates.length < 3) {
    warnings.push('Hay poco material: con 5 o más fotos o vídeos el resultado mejora mucho.');
  }

  // 3. dirección creativa
  check(signal);
  onProgress({ step: 'dirigir', label: 'El director creativo está decidiendo el montaje', value: 0.65 });
  const { plan, warning } = await planWithFallback(
    director,
    { ...opts, candidates: project.candidates },
    signal,
  );
  if (warning) warnings.push(warning);
  project.plan = plan;
  project.status = 'ready';

  onProgress({ step: 'montar', label: 'Montando el vídeo', value: 0.95 });
  await saveProject(project);
  onProgress({ step: 'montar', label: 'Listo', value: 1 });
  return project;
}

/** Vuelve a pedir el plan a la IA para un proyecto existente (por ejemplo si se usó el respaldo). */
export async function redirect(project: Project, brand: BrandKit, signal?: AbortSignal): Promise<Project> {
  const { plan, warning } = await planWithFallback(
    new ApiDirector(),
    { mode: project.mode, sector: project.sector, stylePref: project.stylePref, note: project.note, targetSeconds: project.targetSeconds, brand, candidates: project.candidates },
    signal,
  );
  const warnings = project.warnings.filter((w) => !w.startsWith('El director creativo'));
  if (warning) warnings.push(warning);
  const next: Project = { ...project, plan, edits: { targetSeconds: project.edits.targetSeconds }, warnings };
  await saveProject(next);
  return next;
}

/** Música del proyecto: la del usuario, la elegida o una del ánimo que pidió el director. */
export async function resolveMusic(project: Project, plan: DirectorPlan): Promise<{ choice: MusicChoice; url: string; name: string }> {
  const wanted = project.edits.trackId;
  if (wanted === 'user' && project.userMusic) {
    const blob = await getFile(project.userMusic.key);
    if (blob) {
      const u = project.userMusic;
      return { choice: { trackId: 'user', bpm: u.bpm, offset: u.offset, beats: u.beats, volume: 0.8 }, url: URL.createObjectURL(blob), name: u.name };
    }
  }
  const def = TRACKS.find((t) => t.id === wanted) ?? pick(tracksForMood(plan.musicMood), project.id);
  return { choice: musicChoiceForTrack(def), url: await trackUrl(def.id), name: def.name };
}

export function buildForProject(project: Project, brand: BrandKit, music: MusicChoice): { edl: EditDecisionList; warnings: string[] } {
  if (!project.plan) throw new Error('El proyecto no tiene plan de montaje.');
  return buildEdl({
    plan: project.plan,
    candidates: project.candidates,
    brand,
    music,
    edits: project.edits,
    targetSeconds: project.targetSeconds,
  });
}

function pick<T>(list: T[], seed: string): T {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return list[Math.abs(h) % list.length];
}

function check(signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('Cancelado');
}

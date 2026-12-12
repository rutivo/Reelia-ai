// Análisis en el navegador: mide cada foto y cada vídeo sin subir nada a ningún servidor.
import { brightness, detectSceneCuts, frameDifference, saturation, sharpness, toLuma } from './metrics';
import { DEFAULT_CANDIDATE_OPTIONS, limitCandidates, photoCandidate, videoCandidates } from './candidates';
import type { Candidate, FrameSample, MediaAnalysis, MediaItem } from './types';

const METRIC_W = 160;
const THUMB_MAX = 384;
const MAX_SAMPLES = 60;

interface Grab {
  sample: FrameSample;
  luma: Float32Array;
  thumb: string;
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('El navegador no permite analizar imágenes.');
  return { c, ctx };
}

function grab(source: CanvasImageSource, sw: number, sh: number, t: number, prev?: Float32Array): Grab {
  const mh = Math.max(2, Math.round((METRIC_W * sh) / sw));
  const m = makeCanvas(METRIC_W, mh);
  m.ctx.drawImage(source, 0, 0, METRIC_W, mh);
  const px = m.ctx.getImageData(0, 0, METRIC_W, mh).data;
  const luma = toLuma(px, METRIC_W, mh);
  const scale = Math.min(1, THUMB_MAX / Math.max(sw, sh));
  const th = makeCanvas(Math.round(sw * scale), Math.round(sh * scale));
  th.ctx.drawImage(source, 0, 0, th.c.width, th.c.height);
  return {
    luma,
    thumb: th.c.toDataURL('image/jpeg', 0.72),
    sample: {
      t,
      sharpness: sharpness(luma, METRIC_W, mh),
      brightness: brightness(luma),
      saturation: saturation(px),
      motion: prev ? frameDifference(prev, luma) : 0,
    },
  };
}

export async function readPhoto(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file, { imageOrientation: 'from-image' });
}

function waitEvent(el: HTMLMediaElement, ev: string, timeout = 15000): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`El vídeo tardó demasiado (${ev}).`)), timeout);
    el.addEventListener(ev, () => { clearTimeout(t); resolve(); }, { once: true });
    el.addEventListener('error', () => { clearTimeout(t); reject(new Error('No se pudo leer el vídeo. Prueba con MP4 o MOV.')); }, { once: true });
  });
}

export async function loadVideo(url: string): Promise<HTMLVideoElement> {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.crossOrigin = 'anonymous';
  v.src = url;
  await waitEvent(v, 'loadeddata');
  return v;
}

async function seek(v: HTMLVideoElement, t: number) {
  if (Math.abs(v.currentTime - t) < 0.01) return;
  const p = waitEvent(v, 'seeked');
  v.currentTime = t;
  await p;
}

export interface AnalyzedMedia {
  item: MediaItem;
  analysis: MediaAnalysis;
  candidates: Candidate[];
}

/** Lee un archivo: medidas técnicas, cortes de escena y mejores fragmentos. */
export async function analyzeFile(id: string, file: File | Blob, name: string, url: string): Promise<AnalyzedMedia> {
  const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(name);
  if (!isVideo) {
    const bmp = await readPhoto(file);
    const g = grab(bmp, bmp.width, bmp.height, 0);
    const item: MediaItem = { id, kind: 'photo', name, width: bmp.width, height: bmp.height, duration: 0 };
    bmp.close();
    return {
      item,
      analysis: { mediaId: id, samples: [g.sample], sceneCuts: [] },
      candidates: [photoCandidate(item, g.sample, g.thumb)],
    };
  }
  const v = await loadVideo(url);
  const duration = Number.isFinite(v.duration) ? v.duration : 0;
  if (duration <= 0.3) throw new Error(`El vídeo «${name}» es demasiado corto.`);
  const step = Math.max(0.5, duration / MAX_SAMPLES);
  const grabs: Grab[] = [];
  let prev: Float32Array | undefined;
  for (let t = Math.min(0.05, duration / 2); t < duration - 0.05; t += step) {
    await seek(v, t);
    const g = grab(v, v.videoWidth, v.videoHeight, t, prev);
    prev = g.luma;
    grabs.push(g);
  }
  const item: MediaItem = { id, kind: 'video', name, width: v.videoWidth, height: v.videoHeight, duration };
  v.removeAttribute('src');
  v.load();
  const samples = grabs.map((g) => g.sample);
  const sceneCuts = detectSceneCuts(samples.map((s) => s.t), samples.map((s) => s.motion));
  const analysis = { mediaId: id, samples, sceneCuts };
  const thumbFor = (t: number) => grabs.reduce((a, b) => (Math.abs(b.sample.t - t) < Math.abs(a.sample.t - t) ? b : a)).thumb;
  return { item, analysis, candidates: videoCandidates(item, analysis, thumbFor) };
}

export function selectCandidates(all: Candidate[]): Candidate[] {
  return limitCandidates(all, DEFAULT_CANDIDATE_OPTIONS.maxTotal);
}

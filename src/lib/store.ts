// Almacenamiento local en el dispositivo (IndexedDB). Los originales no salen del dispositivo.
import { createStore, del, get, keys, set } from 'idb-keyval';
import type { BrandKit, Candidate, DirectorPlan, MediaItem, Sector, StyleId, UserEdits } from '../engine/types';

const files = createStore('reelia-files', 'files');
const data = createStore('reelia-data', 'data');

export interface Project {
  id: string;
  createdAt: number;
  updatedAt: number;
  title: string;
  mode: 'reel' | 'anuncio';
  sector: Sector;
  stylePref: StyleId | 'auto';
  note: string;
  targetSeconds: number;
  media: MediaItem[];
  candidates: Candidate[];
  plan?: DirectorPlan;
  edits: UserEdits;
  warnings: string[];
  /** música subida por el usuario, si la hay */
  userMusic?: { key: string; name: string; bpm: number; offset: number; beats: number[] };
  status: 'draft' | 'ready' | 'error';
  error?: string;
}

export const DEFAULT_BRAND: BrandKit = {
  name: '',
  primary: '#7c5cff',
  secondary: '#1b1440',
  font: 'montserrat',
  phone: '',
  web: '',
  instagram: '',
  address: '',
};

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export async function saveFile(key: string, blob: Blob) {
  await set(key, blob, files);
}
export async function getFile(key: string): Promise<Blob | undefined> {
  return get(key, files);
}
export async function deleteFile(key: string) {
  await del(key, files);
}

export async function getBrand(): Promise<BrandKit> {
  return { ...DEFAULT_BRAND, ...((await get('brand', data)) ?? {}) };
}
export async function saveBrand(b: BrandKit) {
  await set('brand', b, data);
}

export async function saveProject(p: Project) {
  await set(`project:${p.id}`, { ...p, updatedAt: Date.now() }, data);
}
export async function getProject(id: string): Promise<Project | undefined> {
  return get(`project:${id}`, data);
}
export async function listProjects(): Promise<Project[]> {
  const ks = (await keys(data)).filter((k) => String(k).startsWith('project:'));
  const ps = await Promise.all(ks.map((k) => get(k, data) as Promise<Project>));
  return ps.filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function deleteProject(p: Project) {
  await Promise.all(p.media.map((m) => deleteFile(m.id)));
  if (p.userMusic) await deleteFile(p.userMusic.key);
  await del(`project:${p.id}`, data);
}

/** URLs temporales de los archivos de un proyecto. */
export async function mediaUrls(items: MediaItem[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const m of items) {
    const b = await getFile(m.id);
    if (b) out[m.id] = URL.createObjectURL(b);
  }
  return out;
}

/** Pide al navegador que no borre los datos guardados. */
export async function requestPersistence() {
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* no disponible */
  }
}

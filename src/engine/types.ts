// Tipos centrales del motor de Reelia.
// El "guion de montaje" (EditDecisionList) es el contrato entre el director (IA),
// las reglas de oficio y el render. La vista previa y la exportación leen lo mismo.

export type Sector = 'restaurante' | 'peluqueria' | 'inmobiliaria' | 'tienda';
export type StyleId = 'cinematic' | 'viral' | 'elegante' | 'dinamico';
export type Motion = 'push-in' | 'pull-out' | 'pan-left' | 'pan-right' | 'rise' | 'static';
export type Transition = 'cut' | 'fade' | 'zoom' | 'whip' | 'flash';
export type Grade = 'neutral' | 'warm' | 'cool' | 'vivid' | 'moody' | 'clean';
export type MusicMood = 'energetic' | 'chill' | 'elegant' | 'epic';
export type TextRole = 'hook' | 'line' | 'offer';

export interface MediaItem {
  id: string;
  kind: 'video' | 'photo';
  name: string;
  width: number;
  height: number;
  /** segundos; 0 para fotos */
  duration: number;
  hasAudio?: boolean;
}

export interface FrameSample {
  t: number;
  sharpness: number;
  brightness: number;
  /** diferencia media con la muestra anterior (0..1) */
  motion: number;
  saturation: number;
}

export interface MediaAnalysis {
  mediaId: string;
  samples: FrameSample[];
  sceneCuts: number[];
}

export interface Candidate {
  id: string;
  mediaId: string;
  kind: 'video' | 'photo';
  start: number;
  end: number;
  score: number;
  /** miniatura JPEG en dataURL para la IA y para la lista de escenas */
  thumb: string;
  /** datos técnicos resumidos que también se dan a la IA */
  stats: { sharpness: number; brightness: number; motion: number };
}

export interface Brief {
  business: string;
  message: string;
  audience: string;
  cta: string;
}

export interface PlannedShot {
  candidateId: string;
  purpose: string;
  /** punto de interés 0..1 dentro del encuadre original */
  focusX: number;
  focusY: number;
  motion: Motion;
  text?: string;
  transitionIn?: Transition;
}

export interface DirectorPlan {
  brief: Brief;
  style: StyleId;
  styleReason: string;
  structure: string;
  hook: string;
  shots: PlannedShot[];
  cta: string;
  endTitle: string;
  musicMood: MusicMood;
  grade: Grade;
  /** quién hizo el plan: la IA o el modo automático de respaldo */
  source: 'ai' | 'fallback';
  model?: string;
}

export interface Clip {
  id: string;
  candidateId: string;
  mediaId: string;
  kind: 'video' | 'photo';
  from: number;
  durationInFrames: number;
  /** segundo de inicio dentro del vídeo original */
  trimStart: number;
  playbackRate: number;
  motion: Motion;
  focusX: number;
  focusY: number;
  transitionIn: Transition;
}

export interface TextOverlay {
  id: string;
  from: number;
  durationInFrames: number;
  text: string;
  role: TextRole;
  position: 'top' | 'center' | 'lower';
}

export interface BrandKit {
  name: string;
  primary: string;
  secondary: string;
  font: FontId;
  phone: string;
  web: string;
  instagram: string;
  address: string;
  /** clave del logotipo en el almacenamiento local */
  logoKey?: string;
}

export type FontId = 'montserrat' | 'playfair' | 'bebas' | 'inter' | 'dmserif' | 'spacegrotesk';

export interface MusicChoice {
  trackId: string;
  bpm: number;
  /** segundo del primer golpe */
  offset: number;
  beats: number[];
  volume: number;
}

export interface EditDecisionList {
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  style: StyleId;
  grade: Grade;
  clips: Clip[];
  texts: TextOverlay[];
  endCard: { from: number; durationInFrames: number; title: string; cta: string };
  music: MusicChoice;
  brand: BrandKit;
}

export interface UserEdits {
  hook?: string;
  cta?: string;
  endTitle?: string;
  /** texto por candidato */
  shotTexts?: Record<string, string>;
  /** orden y selección de escenas (ids de candidato) */
  order?: string[];
  targetSeconds?: number;
  trackId?: string;
  style?: StyleId;
}

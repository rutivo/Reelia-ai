import type { FontId, Grade, Motion, MusicMood, StyleId, Transition } from './types';

export interface StyleRules {
  id: StyleId;
  name: string;
  description: string;
  /** duración de cada plano en golpes de música: patrón que se repite con variaciones */
  beatsPattern: number[];
  minShotSec: number;
  maxShotSec: number;
  /** máximo de transiciones vistosas (el resto son cortes) */
  maxTransitions: number;
  transitions: Transition[];
  motions: Motion[];
  /** fuerza del movimiento de cámara simulado (escala extra) */
  motionAmount: number;
  defaultGrade: Grade;
  mood: MusicMood;
  titleFont: FontId;
  textAnimation: 'rise' | 'pop' | 'fade' | 'slam';
  uppercase: boolean;
}

export const STYLES: Record<StyleId, StyleRules> = {
  cinematic: {
    id: 'cinematic',
    name: 'Cinematic Premium',
    description: 'Planos largos, movimientos lentos, color con contraste y textos elegantes.',
    beatsPattern: [4, 4, 2, 4, 6],
    minShotSec: 1.6,
    maxShotSec: 4.5,
    maxTransitions: 2,
    transitions: ['fade', 'zoom'],
    motions: ['push-in', 'pan-left', 'pan-right', 'pull-out'],
    motionAmount: 0.1,
    defaultGrade: 'moody',
    mood: 'epic',
    titleFont: 'playfair',
    textAnimation: 'fade',
    uppercase: false,
  },
  viral: {
    id: 'viral',
    name: 'Viral Social Media',
    description: 'Gancho inmediato, cortes rápidos al ritmo y textos grandes que golpean.',
    beatsPattern: [1, 1, 2, 1, 1, 2, 2],
    minShotSec: 0.45,
    maxShotSec: 2,
    maxTransitions: 3,
    transitions: ['whip', 'flash', 'zoom'],
    motions: ['push-in', 'pull-out', 'pan-left', 'pan-right'],
    motionAmount: 0.16,
    defaultGrade: 'vivid',
    mood: 'energetic',
    titleFont: 'bebas',
    textAnimation: 'slam',
    uppercase: true,
  },
  elegante: {
    id: 'elegante',
    name: 'Elegante',
    description: 'Ritmo pausado, colores limpios, mucho aire y tipografía serif.',
    beatsPattern: [4, 4, 4, 2, 4],
    minShotSec: 1.8,
    maxShotSec: 5,
    maxTransitions: 2,
    transitions: ['fade'],
    motions: ['push-in', 'rise', 'pan-left', 'pan-right'],
    motionAmount: 0.07,
    defaultGrade: 'clean',
    mood: 'elegant',
    titleFont: 'dmserif',
    textAnimation: 'fade',
    uppercase: false,
  },
  dinamico: {
    id: 'dinamico',
    name: 'Dinámico',
    description: 'Energía constante, cambios de ritmo y transiciones con movimiento.',
    beatsPattern: [2, 2, 1, 1, 2, 4, 2],
    minShotSec: 0.6,
    maxShotSec: 3,
    maxTransitions: 3,
    transitions: ['zoom', 'whip', 'fade'],
    motions: ['push-in', 'pan-right', 'pull-out', 'pan-left', 'rise'],
    motionAmount: 0.13,
    defaultGrade: 'warm',
    mood: 'energetic',
    titleFont: 'montserrat',
    textAnimation: 'pop',
    uppercase: true,
  },
};

export const STYLE_IDS = Object.keys(STYLES) as StyleId[];

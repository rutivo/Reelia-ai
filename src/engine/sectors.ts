import type { Sector, StyleId } from './types';

export interface SectorGuide {
  id: Sector;
  name: string;
  emoji: string;
  /** estilos que suelen funcionar, en orden */
  styles: StyleId[];
  /** criterio de montaje que se da al director */
  guide: string;
  structure: string;
  ctaExamples: string[];
}

export const SECTORS: Record<Sector, SectorGuide> = {
  restaurante: {
    id: 'restaurante',
    name: 'Restaurante o bar',
    emoji: '🍽️',
    styles: ['cinematic', 'dinamico', 'elegante', 'viral'],
    guide:
      'Abre con el plato más apetecible en primer plano (vapor, salsa, corte, brindis). Alterna detalle de comida, ambiente del local y personas disfrutando. Evita platos a medio comer, mesas vacías y cocina desordenada. Muestra el producto tal cual es.',
    structure: 'Atmósfera → plato estrella → detalles → ambiente con gente → llamada a la acción',
    ctaExamples: ['Reserva tu mesa', 'Ven a probarlo', 'Te esperamos esta noche'],
  },
  peluqueria: {
    id: 'peluqueria',
    name: 'Peluquería o barbería',
    emoji: '💈',
    styles: ['viral', 'dinamico', 'elegante', 'cinematic'],
    guide:
      'Si hay un antes y un después, úsalo: el resultado final debe llegar en el momento fuerte. Muestra manos trabajando, herramientas y el acabado desde varios ángulos. Evita caras con mala luz y planos del suelo con pelo.',
    structure: 'Antes → proceso → resultado → reacción → llamada a la acción',
    ctaExamples: ['Pide tu cita', 'Reserva hoy', 'Tu nuevo look te espera'],
  },
  inmobiliaria: {
    id: 'inmobiliaria',
    name: 'Inmobiliaria',
    emoji: '🏡',
    styles: ['cinematic', 'elegante', 'dinamico', 'viral'],
    guide:
      'Abre con la estancia más espectacular o la fachada. Recorrido lógico: exterior, salón, cocina, dormitorios, baños, vistas. Planos amplios y movimientos lentos. Evita planos torcidos, oscuros o con desorden. Nunca alteres cómo es el inmueble.',
    structure: 'Lo mejor primero → recorrido por estancias → detalles de valor → vistas → llamada a la acción',
    ctaExamples: ['Agenda tu visita', 'Pide información', 'Visítala esta semana'],
  },
  tienda: {
    id: 'tienda',
    name: 'Tienda o comercio',
    emoji: '🛍️',
    styles: ['dinamico', 'viral', 'elegante', 'cinematic'],
    guide:
      'Producto protagonista: primero el más vistoso, luego detalles de calidad, producto en uso y el local. Si hay oferta o precio, que sea claro y legible. Evita estanterías vacías y productos cortados.',
    structure: 'Producto estrella → detalles → en uso → oferta → llamada a la acción',
    ctaExamples: ['Ven a la tienda', 'Descúbrelo hoy', 'Pídelo ya'],
  },
};

export const SECTOR_IDS = Object.keys(SECTORS) as Sector[];

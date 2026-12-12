import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/800.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/playfair-display/600-italic.css';
import '@fontsource/bebas-neue/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/700.css';
import '@fontsource/dm-serif-display/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import type { FontId } from '../engine/types';

export const FONT_FAMILY: Record<FontId, string> = {
  montserrat: "'Montserrat', sans-serif",
  playfair: "'Playfair Display', serif",
  bebas: "'Bebas Neue', sans-serif",
  inter: "'Inter', sans-serif",
  dmserif: "'DM Serif Display', serif",
  spacegrotesk: "'Space Grotesk', sans-serif",
};

export const FONT_WEIGHT: Record<FontId, number> = {
  montserrat: 800,
  playfair: 600,
  bebas: 400,
  inter: 700,
  dmserif: 400,
  spacegrotesk: 700,
};

export const FONT_LABEL: Record<FontId, string> = {
  montserrat: 'Montserrat (moderna)',
  playfair: 'Playfair (clásica)',
  bebas: 'Bebas (impacto)',
  inter: 'Inter (limpia)',
  dmserif: 'DM Serif (elegante)',
  spacegrotesk: 'Space Grotesk (tecnológica)',
};

/** Espera a que las tipografías estén cargadas antes de pintar fotogramas. */
export async function loadFonts(): Promise<void> {
  const specs = [
    "800 40px 'Montserrat'",
    "600 40px 'Montserrat'",
    "600 40px 'Playfair Display'",
    "400 40px 'Bebas Neue'",
    "500 40px 'Inter'",
    "700 40px 'Inter'",
    "400 40px 'DM Serif Display'",
    "700 40px 'Space Grotesk'",
  ];
  await Promise.all(specs.map((s) => document.fonts.load(s).catch(() => undefined)));
}

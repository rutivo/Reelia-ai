// Medidas de calidad de imagen sobre píxeles RGBA. Funciones puras (se prueban sin navegador).

/** Luma 0..255 por píxel. */
export function toLuma(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let i = 0, p = 0; p < out.length; i += 4, p++) {
    out[p] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
  }
  return out;
}

/** Brillo medio normalizado 0..1. */
export function brightness(luma: Float32Array): number {
  let s = 0;
  for (let i = 0; i < luma.length; i++) s += luma[i];
  return luma.length ? s / luma.length / 255 : 0;
}

/**
 * Nitidez: varianza del laplaciano. Imágenes borrosas dan valores bajos.
 * Se normaliza de forma aproximada a 0..1 (300 o más ya es muy nítido a 160 px).
 */
export function sharpness(luma: Float32Array, width: number, height: number): number {
  if (width < 3 || height < 3) return 0;
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const lap = luma[i - width] + luma[i + width] + luma[i - 1] + luma[i + 1] - 4 * luma[i];
      sum += lap;
      sumSq += lap * lap;
      n++;
    }
  }
  const mean = sum / n;
  const variance = sumSq / n - mean * mean;
  return Math.min(1, variance / 300);
}

/** Saturación media 0..1. */
export function saturation(rgba: Uint8ClampedArray | Uint8Array): number {
  let s = 0;
  let n = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    s += max === 0 ? 0 : (max - min) / max;
    n++;
  }
  return n ? s / n : 0;
}

/** Diferencia media absoluta entre dos fotogramas (0..1). Sirve para movimiento y cambios de escena. */
export function frameDifference(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length / 255;
}

/** Puntuación de calidad de un plano 0..1 a partir de sus medidas. */
export function shotQuality(stats: { sharpness: number; brightness: number; motion: number; saturation?: number }): number {
  const sharp = Math.min(1, stats.sharpness * 1.4);
  // exposición ideal hacia 0.5; penaliza muy oscuro o quemado
  const exposure = 1 - Math.min(1, Math.abs(stats.brightness - 0.5) / 0.42);
  // algo de movimiento da vida; demasiado suele ser temblor o barrido
  const m = stats.motion;
  const motion = m < 0.01 ? 0.55 : m < 0.08 ? 1 : m < 0.18 ? 0.7 : 0.3;
  const colour = stats.saturation === undefined ? 0.6 : Math.min(1, 0.4 + stats.saturation * 1.5);
  return 0.42 * sharp + 0.3 * exposure + 0.18 * motion + 0.1 * colour;
}

/** Detecta cortes de escena: picos de diferencia claramente por encima de la mediana. */
export function detectSceneCuts(times: number[], diffs: number[], threshold = 0.18): number[] {
  const sorted = [...diffs].sort((x, y) => x - y);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const cuts: number[] = [];
  for (let i = 1; i < diffs.length; i++) {
    if (diffs[i] > threshold && diffs[i] > median * 3) cuts.push(times[i]);
  }
  return cuts;
}

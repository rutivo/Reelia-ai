// Detección de ritmo para música subida por el usuario. Funciones puras sobre muestras de audio mono.

/** Envolvente de energía (flujo de inicio) en ventanas de `hop` muestras. */
export function onsetEnvelope(samples: Float32Array, sampleRate: number, hop = 512): { env: Float32Array; fps: number } {
  const frames = Math.floor(samples.length / hop);
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let s = 0;
    const o = f * hop;
    for (let i = 0; i < hop; i++) s += samples[o + i] * samples[o + i];
    energy[f] = Math.sqrt(s / hop);
  }
  const env = new Float32Array(frames);
  for (let f = 1; f < frames; f++) env[f] = Math.max(0, energy[f] - energy[f - 1]);
  return { env, fps: sampleRate / hop };
}

/** Estima BPM (70..180) por autocorrelación de la envolvente y la fase del primer golpe. */
export function estimateTempo(env: Float32Array, fps: number): { bpm: number; offset: number } {
  const minLag = Math.floor((fps * 60) / 180);
  const maxLag = Math.ceil((fps * 60) / 70);
  const score = new Float64Array(maxLag + 2);
  let bestLag = minLag;
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    if (lag < 1) continue;
    let s = 0;
    for (let i = lag; i < env.length; i++) s += env[i] * env[i - lag];
    // ligera preferencia por tempos de baile habituales (~120)
    const bpm = (60 * fps) / lag;
    score[lag] = s * Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
    if (lag >= minLag && lag <= maxLag && score[lag] > score[bestLag]) bestLag = lag;
  }
  // afinado con interpolación parabólica: el periodo real rara vez es un número entero de ventanas
  const a = score[bestLag - 1] ?? 0, b = score[bestLag], c = score[bestLag + 1] ?? 0;
  const denom = a - 2 * b + c;
  const lagF = bestLag + (denom !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / denom)) : 0);
  // fase: desplazamiento que más energía acumula en golpes
  let bestPhase = 0;
  let bestSum = -Infinity;
  for (let p = 0; p < Math.ceil(lagF); p++) {
    let s = 0;
    for (let k = 0; ; k++) {
      const i = Math.round(p + k * lagF);
      if (i >= env.length) break;
      s += env[i] + 0.5 * ((env[i - 1] ?? 0) + (env[i + 1] ?? 0));
    }
    if (s > bestSum) {
      bestSum = s;
      bestPhase = p;
    }
  }
  return { bpm: Math.round(((60 * fps) / lagF) * 10) / 10, offset: bestPhase / fps };
}

/** Lista de tiempos de golpe hasta `duration` segundos. */
export function beatGrid(bpm: number, offset: number, duration: number): number[] {
  const period = 60 / bpm;
  const beats: number[] = [];
  for (let t = offset; t <= duration + 1e-6; t += period) beats.push(Math.round(t * 1000) / 1000);
  return beats;
}

export function detectBeats(samples: Float32Array, sampleRate: number): { bpm: number; offset: number; beats: number[] } {
  const { env, fps } = onsetEnvelope(samples, sampleRate);
  const { bpm, offset } = estimateTempo(env, fps);
  return { bpm, offset, beats: beatGrid(bpm, offset, samples.length / sampleRate) };
}

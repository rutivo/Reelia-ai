// "Enchufe" del director creativo. Hoy: Gemini a través de /api/director.
// Para cambiar de proveedor basta con otra implementación de CreativeDirector.
import { buildDirectorRequest, fallbackPlan, parsePlan, type DirectorInput } from '../engine/director';
import type { DirectorPlan } from '../engine/types';

export interface CreativeDirector {
  name: string;
  plan(input: DirectorInput, signal?: AbortSignal): Promise<DirectorPlan>;
}

export class ApiDirector implements CreativeDirector {
  name = 'gemini';
  private endpoint: string;
  constructor(endpoint = '/api/director') {
    this.endpoint = endpoint;
  }
  async plan(input: DirectorInput, signal?: AbortSignal): Promise<DirectorPlan> {
    const req = buildDirectorRequest(input);
    let lastErr: Error = new Error('Sin respuesta');
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await sleep(1500 * attempt, signal);
      let res: Response;
      try {
        res = await fetch(this.endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(req),
          signal,
        });
      } catch (e) {
        if (signal?.aborted) throw e;
        lastErr = new Error('Sin conexión con el director creativo.');
        continue;
      }
      const body = (await res.json().catch(() => ({}))) as { plan?: unknown; model?: string; error?: string };
      if (!res.ok) {
        lastErr = new Error(body.error || `Error ${res.status}`);
        // sin clave configurada o petición mala: no tiene sentido reintentar
        if (res.status === 503 || res.status === 400) break;
        continue;
      }
      try {
        return parsePlan(body.plan, input, body.model);
      } catch (e) {
        lastErr = e instanceof Error ? e : new Error('Respuesta no válida');
      }
    }
    throw lastErr;
  }
}

/** Pide el plan a la IA; si falla, usa el montaje automático y lo dice. */
export async function planWithFallback(
  director: CreativeDirector,
  input: DirectorInput,
  signal?: AbortSignal,
): Promise<{ plan: DirectorPlan; warning?: string }> {
  try {
    return { plan: await director.plan(input, signal) };
  } catch (e) {
    if (signal?.aborted) throw e;
    const why = e instanceof Error ? e.message : 'error desconocido';
    return {
      plan: fallbackPlan(input),
      warning: `El director creativo con IA no respondió (${why}). Se ha usado el montaje automático; puedes volver a intentarlo con IA.`,
    };
  }
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(new Error('Cancelado')); }, { once: true });
  });
}

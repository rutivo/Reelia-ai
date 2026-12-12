// Llamada a Gemini desde el servidor. La clave nunca llega al navegador.
// Se usa igual desde la función de Cloudflare Pages y desde el servidor de desarrollo.

export interface DirectorBody {
  system: string;
  prompt: string;
  images: Array<{ id: string; dataUrl: string }>;
  schema: Record<string, unknown>;
}

export interface GeminiEnv {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_FALLBACK_MODEL?: string;
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const MAX_IMAGES = 30;
const MAX_IMAGE_BYTES = 400_000;

export function validateBody(body: unknown): DirectorBody {
  const b = body as DirectorBody;
  if (!b || typeof b.system !== 'string' || typeof b.prompt !== 'string' || !Array.isArray(b.images) || typeof b.schema !== 'object') {
    throw new HttpError(400, 'Petición no válida.');
  }
  if (b.images.length > MAX_IMAGES) throw new HttpError(400, 'Demasiadas imágenes.');
  for (const img of b.images) {
    if (typeof img.id !== 'string' || typeof img.dataUrl !== 'string' || !img.dataUrl.startsWith('data:image/jpeg;base64,')) {
      throw new HttpError(400, 'Imagen no válida.');
    }
    if (img.dataUrl.length > MAX_IMAGE_BYTES * 1.4) throw new HttpError(400, 'Imagen demasiado grande.');
  }
  if (b.prompt.length > 20_000 || b.system.length > 10_000) throw new HttpError(400, 'Texto demasiado largo.');
  return b;
}

async function callModel(model: string, key: string, body: DirectorBody, withSchema: boolean): Promise<Response> {
  const parts: unknown[] = [{ text: body.prompt }];
  for (const img of body.images) {
    parts.push({ text: `Escena ${img.id}:` });
    parts.push({ inline_data: { mime_type: 'image/jpeg', data: img.dataUrl.slice('data:image/jpeg;base64,'.length) } });
  }
  const generationConfig: Record<string, unknown> = { responseMimeType: 'application/json', temperature: 0.9 };
  if (withSchema) generationConfig.responseJsonSchema = body.schema;
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: body.system }] },
      contents: [{ role: 'user', parts }],
      generationConfig,
    }),
  });
}

/** Devuelve el plan en JSON y el modelo que lo hizo. Prueba un modelo de reserva si el principal falla. */
export async function runDirector(raw: unknown, env: GeminiEnv): Promise<{ plan: unknown; model: string }> {
  const body = validateBody(raw);
  const key = env.GEMINI_API_KEY;
  if (!key) throw new HttpError(503, 'Falta configurar la clave de Gemini (GEMINI_API_KEY).');
  const models = [env.GEMINI_MODEL || 'gemini-3.8-flash', env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite'];
  let lastError = 'Error desconocido';
  let lastStatus = 502;
  for (const model of models) {
    let res = await callModel(model, key, body, true);
    // algunos modelos no aceptan el esquema: se repite pidiendo solo JSON
    if (res.status === 400) res = await callModel(model, key, body, false);
    if (!res.ok) {
      lastStatus = res.status === 429 ? 429 : 502;
      lastError = `Gemini (${model}) respondió ${res.status}: ${(await res.text()).slice(0, 300)}`;
      continue;
    }
    const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    try {
      return { plan: JSON.parse(stripFences(text)), model };
    } catch {
      lastError = `Gemini (${model}) devolvió una respuesta que no es JSON.`;
    }
  }
  throw new HttpError(lastStatus, lastError);
}

function stripFences(text: string): string {
  return text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
}

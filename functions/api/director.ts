// Función de Cloudflare Pages: POST /api/director
import { HttpError, runDirector, type GeminiEnv } from '../../server/gemini.ts';

export const onRequestPost = async (context: { request: Request; env: GeminiEnv }): Promise<Response> => {
  try {
    const body = await context.request.json();
    const result = await runDirector(body, context.env);
    return Response.json(result);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    const message = e instanceof Error ? e.message : 'Error inesperado';
    return Response.json({ error: message }, { status });
  }
};

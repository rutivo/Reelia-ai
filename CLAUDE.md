# Reelia AI
Editor de vídeo automático con IA para pequeños negocios (Reels publicitarios).

## Reglas
- Responder en español sencillo y breve. Sin explicaciones largas mientras se programa.
- Fases pequeñas y verificables; no pasar de fase sin probarla.
- Calidad de edición primero. Nada simulado.
- Decisiones técnicas: leer/escribir solo en docs/decisiones.md (breve).
- Skills bajo demanda: solo la que toque la tarea (vídeo → reelia-ai-director + ffmpeg/remotion).
- Leer fragmentos, no archivos enteros; no re-explorar lo ya conocido.
- Tareas repetitivas → script en scripts/, no instrucciones largas.
- Sin código duplicado: buscar antes de crear.
- Tareas rutinarias → modelo económico (Haiku/Sonnet); arquitectura y edición creativa → Opus.
- Contexto alto → /compact conservando decisiones.

## Comandos
- `npm run dev` (con `GEMINI_API_KEY` en `.env`), `npm test`, `npm run build`.
- Prueba completa en Chrome: `node scripts/e2e.mjs <carpeta-material> <salida> [--mock-ai]` con el servidor de desarrollo arrancado.

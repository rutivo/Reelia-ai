# Decisiones técnicas (una línea cada una)
- 2026-12: Skills del proyecto en .claude/skills/ (se cargan solo cuando hacen falta).
- 2026-12: Remotion tiene licencia propia: gratis hasta 3 empleados; empresas mayores o render como servicio pueden requerir licencia de pago. Revisar antes de usarlo en producción.
- 2026-12: Coste cero. App web instalable (Vite + React) publicada en Cloudflare Pages; sin servidor de vídeo.
- 2026-12: Originales y proyectos en el dispositivo (IndexedDB). A la IA solo van miniaturas JPEG.
- 2026-12: Director creativo = Gemini (plan gratuito) vía /api/director (functions/). Si falla, plan automático de respaldo (engine/director.ts) y aviso al usuario.
- 2026-12: El "guion de montaje" (EditDecisionList) es el contrato: IA → reglas de oficio (engine/rules.ts) → Remotion. Vista previa y exportación usan la misma composición.
- 2026-12: Exportación en el navegador con @remotion/web-renderer (licenseKey 'free-license'). En el render no se dibujan degradados radiales: usar colores sólidos.
- 2026-12: Música: pistas generadas en el navegador (sin derechos de terceros) o música del usuario con detección de ritmo. Catálogo con licencia: pendiente.

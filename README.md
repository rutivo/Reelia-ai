# Reelia AI

Editor de vídeo automático con IA para pequeños negocios. Sube fotos y vídeos, elige tu negocio y pulsa «Crear vídeo»: Reelia analiza el material, un director creativo con IA decide el montaje y unas reglas de editor profesional lo convierten en un Reel vertical 1080p, con vista previa y edición sencilla.

## Cómo funciona

1. **Análisis en el dispositivo**: nitidez, luz, movimiento y cambios de escena de cada foto y vídeo (`src/engine/analyze.ts`).
2. **Mejores fragmentos**: se eligen los mejores tramos de cada vídeo y las mejores fotos (`src/engine/candidates.ts`).
3. **Director creativo con IA**: Gemini ve miniaturas de esas escenas y decide estilo, orden, textos y música (`src/engine/director.ts`, `server/gemini.ts`). Si la IA no responde, hay un montaje automático de respaldo.
4. **Reglas de oficio**: cortes en los golpes de la música, duración mínima y máxima por plano, pocas transiciones, textos cortos en zona segura, cierre con la marca (`src/engine/rules.ts`).
5. **Vídeo**: composición de Remotion (`src/video/Reel.tsx`) para la vista previa y para exportar el MP4 en el propio navegador (`src/video/export.ts`).

Los originales se quedan en el dispositivo del usuario. A la IA solo se envían miniaturas.

## Puesta en marcha

```bash
npm install
cp .env.example .env   # pon tu clave gratuita de https://aistudio.google.com/apikey
npm run dev
```

Sin clave, la app funciona con el montaje automático de respaldo.

## Pruebas

```bash
npm test                                   # pruebas del motor
node scripts/e2e.mjs carpeta-material salida --mock-ai   # vídeo real exportado en Chrome
```

## Publicar gratis (Cloudflare Pages)

1. En Cloudflare, *Workers & Pages* → *Create* → *Pages* → conectar este repositorio.
2. Comando de compilación `npm run build`, carpeta de salida `dist`.
3. En *Settings → Variables*, añade `GEMINI_API_KEY` como secreto.

La carpeta `functions/` publica `/api/director` automáticamente.

## Licencias

- Remotion: licencia gratuita para personas y empresas de hasta 3 personas ([condiciones](https://www.remotion.dev/license)).
- Plan gratuito de Gemini: Google puede usar el contenido enviado para mejorar sus productos; la app lo avisa.

# Kit de skills de Reelia AI
Copiar la carpeta `.claude/`, `CLAUDE.md` y `docs/` a la raíz del repositorio de Reelia.
Claude Code detecta solo las skills de `.claude/skills/` y carga cada una solo cuando la tarea la necesita.

| Skill | Especialidad | Origen (licencia) |
|---|---|---|
| frontend-design | 1 Diseño frontend | github.com/anthropics/skills (Apache-2.0) |
| senior-fullstack | 2 Full stack | github.com/alirezarezvani/claude-skills (MIT) |
| ffmpeg | 3 Vídeo y FFmpeg | github.com/wyattowalsh/agents (MIT) |
| claude-api (ya incluida en Claude Code) | 4 Ingeniería IA | Anthropic |
| senior-computer-vision | 5 Visión artificial | github.com/alirezarezvani/claude-skills (MIT) |
| remotion-best-practices | 6 Motion graphics | github.com/remotion-dev/skills (licencia Remotion) |
| vercel-react-best-practices | 7 Rendimiento | github.com/vercel-labs/agent-skills (MIT) |
| test-driven-development (+ /security-review incluida) | 8 Pruebas y seguridad | github.com/obra/superpowers (MIT) |
| reelia-ai-director | Propia | Creada para Reelia |

Dependencias (instalar solo cuando se usen): ffmpeg/ffprobe; Python 3; Node 22 + remotion (motion);
numpy, onnxruntime y opcionalmente torch (visión).

// Exportación del vídeo final dentro del navegador del usuario (sin servidores).
import { canRenderMediaOnWeb, renderMediaOnWeb } from '@remotion/web-renderer';
import { Reel, type ReelProps } from './Reel';

export async function checkExportSupport(): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined') {
    return 'Este navegador no puede exportar vídeo. Usa Chrome, Edge o Safari actualizados.';
  }
  const res = await canRenderMediaOnWeb({ width: 1080, height: 1920, container: 'mp4' });
  if (!res.canRender) return res.issues.map((i) => i.message).join(' ');
  return null;
}

export async function exportReel(
  props: ReelProps,
  onProgress: (p: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const { edl } = props;
  const { getBlob } = await renderMediaOnWeb({
    composition: {
      id: 'reelia-reel',
      component: Reel,
      durationInFrames: edl.durationInFrames,
      fps: edl.fps,
      width: edl.width,
      height: edl.height,
      defaultProps: props,
    },
    inputProps: props,
    container: 'mp4',
    videoBitrate: 'high',
    signal,
    licenseKey: 'free-license',
    delayRenderTimeoutInMilliseconds: 60000,
    onProgress: (p) => onProgress(p.progress),
  });
  return getBlob();
}

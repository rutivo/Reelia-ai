// Composición de Remotion: dibuja el guion de montaje. La misma composición sirve
// para la vista previa en vivo y para la exportación final en el navegador.
import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Img, Sequence, continueRender, delayRender, interpolate, spring, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import { Audio, Video } from '@remotion/media';
import { STYLES } from '../engine/styles';
import type { Clip, EditDecisionList, Grade, TextOverlay } from '../engine/types';
import { FONT_FAMILY, FONT_WEIGHT, loadFonts } from './fonts';

export interface ReelProps extends Record<string, unknown> {
  edl: EditDecisionList;
  /** mediaId → URL del archivo original */
  sources: Record<string, string>;
  /** dimensiones originales por mediaId para el encuadre inteligente */
  sizes: Record<string, { w: number; h: number }>;
  musicUrl?: string;
  logoUrl?: string;
}

const T_FRAMES = 9; // duración de una transición vistosa

const GRADE_FILTER: Record<Grade, string> = {
  neutral: 'contrast(1.05) saturate(1.04)',
  warm: 'contrast(1.07) saturate(1.12) sepia(0.12) brightness(1.02)',
  cool: 'contrast(1.06) saturate(1.04) hue-rotate(-6deg) brightness(1.01)',
  vivid: 'contrast(1.1) saturate(1.28)',
  moody: 'contrast(1.16) saturate(0.88) brightness(0.94)',
  clean: 'contrast(1.03) saturate(1.06) brightness(1.05)',
};

export const Reel: React.FC<ReelProps> = ({ edl, sources, sizes, musicUrl, logoUrl }) => {
  const [handle] = useState(() => delayRender('Cargando tipografías'));
  useEffect(() => {
    loadFonts().then(() => continueRender(handle));
  }, [handle]);
  const style = STYLES[edl.style];
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <AbsoluteFill style={{ filter: GRADE_FILTER[edl.grade] }}>
        {edl.clips.map((c) => {
          const lead = c.transitionIn === 'cut' || c.transitionIn === 'flash' ? 0 : Math.min(T_FRAMES, c.from);
          return (
            <Sequence key={c.id} from={c.from - lead} durationInFrames={c.durationInFrames + lead} premountFor={30}>
              <Scene clip={c} lead={lead} src={sources[c.mediaId]} size={sizes[c.mediaId]} amount={style.motionAmount} />
            </Sequence>
          );
        })}
      </AbsoluteFill>
      {edl.clips.filter((c) => c.transitionIn === 'flash').map((c) => (
        <Sequence key={`fl_${c.id}`} from={Math.max(0, c.from - 3)} durationInFrames={8}>
          <Flash />
        </Sequence>
      ))}
      {edl.texts.map((t) => (
        <Sequence key={t.id} from={t.from} durationInFrames={t.durationInFrames}>
          <TextLayer overlay={t} edl={edl} />
        </Sequence>
      ))}
      <Sequence from={edl.endCard.from} durationInFrames={edl.endCard.durationInFrames}>
        <EndCard edl={edl} logoUrl={logoUrl} />
      </Sequence>
      {musicUrl && (
        <Audio
          src={musicUrl}
          trimBefore={Math.round(edl.music.offset * edl.fps)}
          volume={(f) =>
            edl.music.volume *
            interpolate(f, [0, 6, edl.durationInFrames - edl.fps * 1.2, edl.durationInFrames], [0, 1, 1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
          }
        />
      )}
    </AbsoluteFill>
  );
};

const Scene: React.FC<{ clip: Clip; lead: number; src?: string; size?: { w: number; h: number }; amount: number }> = ({
  clip,
  lead,
  src,
  size,
  amount,
}) => {
  const frame = useCurrentFrame();
  const { width: W, height: H, fps } = useVideoConfig();
  const total = clip.durationInFrames + lead;
  const p = interpolate(frame, [0, total], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.sin) });

  // movimiento de cámara simulado
  let zoom = 1.02;
  let dx = 0;
  let dy = 0;
  switch (clip.motion) {
    case 'push-in': zoom = 1 + amount * p; break;
    case 'pull-out': zoom = 1 + amount * (1 - p); break;
    case 'pan-left': zoom = 1 + amount; dx = amount * (0.5 - p); break;
    case 'pan-right': zoom = 1 + amount; dx = amount * (p - 0.5); break;
    case 'rise': zoom = 1 + amount; dy = amount * (0.5 - p) * 0.8; break;
    case 'static': zoom = 1.02; break;
  }

  // transición de entrada
  let opacity = 1;
  let enterScale = 1;
  let enterX = 0;
  if (lead > 0) {
    const e = interpolate(frame, [0, lead], [0, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
    if (clip.transitionIn === 'fade') opacity = e;
    if (clip.transitionIn === 'zoom') { opacity = e; enterScale = 1.35 - 0.35 * e; }
    if (clip.transitionIn === 'whip') enterX = (1 - e) * W;
  }

  // encuadre inteligente: cubrir 9:16 manteniendo el punto de interés dentro
  const mw = size?.w ?? W;
  const mh = size?.h ?? H;
  const base = Math.max(W / mw, H / mh) * zoom * enterScale;
  const dw = mw * base;
  const dh = mh * base;
  const left = clamp(W / 2 - clip.focusX * dw + dx * W, W - dw, 0);
  const top = clamp(H / 2 - clip.focusY * dh + dy * H, H - dh, 0);
  const style: React.CSSProperties = { position: 'absolute', left, top, width: dw, height: dh, maxWidth: 'none' };

  if (!src) return <AbsoluteFill style={{ backgroundColor: '#111' }} />;
  return (
    <AbsoluteFill style={{ opacity, transform: enterX ? `translateX(${enterX}px)` : undefined, overflow: 'hidden' }}>
      {clip.kind === 'video' ? (
        <Video
          src={src}
          muted
          trimBefore={Math.max(0, Math.round((clip.trimStart - (lead / fps) * clip.playbackRate) * fps))}
          playbackRate={clip.playbackRate}
          objectFit="cover"
          style={style}
        />
      ) : (
        <Img src={src} style={{ ...style, objectFit: 'cover' }} />
      )}
    </AbsoluteFill>
  );
};

const Flash: React.FC = () => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, 3, 8], [0, 0.85, 0], { extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ backgroundColor: '#fff', opacity: o }} />;
};

const TextLayer: React.FC<{ overlay: TextOverlay; edl: EditDecisionList }> = ({ overlay, edl }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const style = STYLES[edl.style];
  const font = style.titleFont;
  const isHook = overlay.role === 'hook';
  const exit = interpolate(frame, [overlay.durationInFrames - 6, overlay.durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const s = spring({ frame, fps, config: { damping: 14, stiffness: 160, mass: 0.6 } });
  let transform = '';
  let opacity = exit;
  switch (style.textAnimation) {
    case 'rise': transform = `translateY(${(1 - s) * 50}px)`; opacity *= s; break;
    case 'pop': transform = `scale(${0.6 + 0.4 * s})`; opacity *= Math.min(1, s * 1.5); break;
    case 'fade': opacity *= interpolate(frame, [0, 10], [0, 1], { extrapolateRight: 'clamp' }); transform = `translateY(${interpolate(frame, [0, 14], [18, 0], { extrapolateRight: 'clamp' })}px)`; break;
    case 'slam': {
      const k = interpolate(frame, [0, 5], [1.7, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.quad) });
      transform = `scale(${k})`;
      opacity *= interpolate(frame, [0, 3], [0, 1], { extrapolateRight: 'clamp' });
      break;
    }
  }
  const size = isHook ? (font === 'bebas' ? 138 : 92) : font === 'bebas' ? 100 : 66;
  const highlight = style.id === 'viral' || style.id === 'dinamico';
  const pos: React.CSSProperties =
    overlay.position === 'center'
      ? { top: '36%' }
      : overlay.position === 'top'
        ? { top: '14%' }
        : { bottom: '25%' };
  const text = style.uppercase ? overlay.text.toUpperCase() : overlay.text;
  return (
    <AbsoluteFill style={{ alignItems: 'center' }}>
      <div style={{ position: 'absolute', left: 90, right: 90, display: 'flex', justifyContent: 'center', ...pos }}>
        <div
          style={{
            fontFamily: FONT_FAMILY[font],
            fontWeight: FONT_WEIGHT[font],
            fontStyle: font === 'playfair' && !isHook ? 'italic' : 'normal',
            fontSize: size,
            lineHeight: 1.05,
            letterSpacing: font === 'bebas' ? 2 : style.uppercase ? 1 : 0,
            color: '#fff',
            textAlign: 'center',
            opacity,
            transform,
            padding: highlight ? '14px 30px 18px' : 0,
            backgroundColor: highlight ? edl.brand.primary : 'transparent',
            borderRadius: highlight ? 18 : 0,
            textShadow: highlight ? 'none' : '0 4px 24px rgba(0,0,0,0.65), 0 2px 6px rgba(0,0,0,0.5)',
          }}
        >
          {text}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const EndCard: React.FC<{ edl: EditDecisionList; logoUrl?: string }> = ({ edl, logoUrl }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = edl.brand;
  const bg = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: 'clamp' });
  const s1 = spring({ frame: frame - 2, fps, config: { damping: 16, stiffness: 120 } });
  const s2 = spring({ frame: frame - 8, fps, config: { damping: 16, stiffness: 120 } });
  const s3 = spring({ frame: frame - 14, fps, config: { damping: 18, stiffness: 120 } });
  const contacts = [b.phone, b.web, b.instagram && (b.instagram.startsWith('@') ? b.instagram : `@${b.instagram}`), b.address].filter(Boolean) as string[];
  const titleFont = b.font;
  return (
    <AbsoluteFill style={{ opacity: bg, backgroundColor: b.secondary, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', width: 1300, height: 1300, borderRadius: '50%', backgroundColor: b.primary, opacity: 0.18, left: -110, top: -560, transform: `scale(${0.9 + 0.1 * s1})` }} />
    <AbsoluteFill
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column',
        gap: 44,
        padding: 90,
      }}
    >
      {logoUrl && (
        <Img src={logoUrl} style={{ maxWidth: 420, maxHeight: 300, objectFit: 'contain', opacity: s1, transform: `scale(${0.8 + 0.2 * s1})` }} />
      )}
      <div
        style={{
          fontFamily: FONT_FAMILY[titleFont],
          fontWeight: FONT_WEIGHT[titleFont],
          fontSize: titleFont === 'bebas' ? 130 : 96,
          color: '#fff',
          textAlign: 'center',
          lineHeight: 1.05,
          opacity: s1,
          transform: `translateY(${(1 - s1) * 40}px)`,
        }}
      >
        {edl.endCard.title}
      </div>
      {edl.endCard.cta && (
        <div
          style={{
            fontFamily: FONT_FAMILY.montserrat,
            fontWeight: 800,
            fontSize: 56,
            color: '#fff',
            backgroundColor: b.primary,
            padding: '26px 56px',
            borderRadius: 999,
            opacity: s2,
            transform: `scale(${0.85 + 0.15 * s2})`,
            boxShadow: `0 20px 60px ${b.primary}66`,
          }}
        >
          {edl.endCard.cta}
        </div>
      )}
      {contacts.length > 0 && (
        <div style={{ opacity: s3, textAlign: 'center', fontFamily: FONT_FAMILY.inter, fontWeight: 500, fontSize: 46, color: '#ffffffe6', lineHeight: 1.45 }}>
          {contacts.map((c) => (
            <div key={c}>{c}</div>
          ))}
        </div>
      )}
    </AbsoluteFill>
    </AbsoluteFill>
  );
};

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

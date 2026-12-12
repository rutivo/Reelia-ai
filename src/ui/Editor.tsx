import { useEffect, useMemo, useRef, useState } from 'react';
import { Player } from '@remotion/player';
import { go } from '../App';
import { analyzeUserMusic, TRACKS } from '../engine/music';
import { SECTORS } from '../engine/sectors';
import { STYLES, STYLE_IDS } from '../engine/styles';
import type { BrandKit, MusicChoice, UserEdits } from '../engine/types';
import { buildForProject, redirect, resolveMusic } from '../lib/pipeline';
import { getBrand, getFile, getProject, mediaUrls, newId, saveFile, saveProject, type Project } from '../lib/store';
import { Reel, type ReelProps } from '../video/Reel';
import { checkExportSupport, exportReel } from '../video/export';
import { Chips, Notice, ProgressBar, TopBar } from './common';

type Tab = 'textos' | 'escenas' | 'musica' | 'estilo';

export function Editor({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [brand, setBrand] = useState<BrandKit | null>(null);
  const [sources, setSources] = useState<Record<string, string>>({});
  const [logoUrl, setLogoUrl] = useState<string>();
  const [music, setMusic] = useState<{ choice: MusicChoice; url: string; name: string } | null>(null);
  const [tab, setTab] = useState<Tab>('textos');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState('');
  const [exporting, setExporting] = useState<number | null>(null);
  const [result, setResult] = useState<{ url: string; file: File } | null>(null);
  const [exportError, setExportError] = useState('');
  const exportAbort = useRef<AbortController | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);

  // carga inicial
  useEffect(() => {
    let urls: Record<string, string> = {};
    let logo: string | undefined;
    (async () => {
      const p = await getProject(id);
      if (!p) return setLoadError('No se encuentra este proyecto en este dispositivo.');
      const b = await getBrand();
      urls = await mediaUrls(p.media);
      if (b.logoKey) {
        const blob = await getFile(b.logoKey);
        if (blob) logo = URL.createObjectURL(blob);
      }
      setBrand(b);
      setSources(urls);
      setLogoUrl(logo);
      setProject(p);
    })().catch((e) => setLoadError(e instanceof Error ? e.message : 'No se pudo abrir el proyecto.'));
    return () => {
      Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
      if (logo) URL.revokeObjectURL(logo);
      exportAbort.current?.abort();
    };
  }, [id]);

  // música: se resuelve cuando cambia la pista elegida
  const trackKey = project ? `${project.edits.trackId ?? ''}|${project.plan?.musicMood}|${project.userMusic?.key ?? ''}` : '';
  useEffect(() => {
    if (!project?.plan) return;
    let alive = true;
    resolveMusic(project, project.plan).then((m) => alive && setMusic(m));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackKey]);

  const built = useMemo(() => {
    if (!project || !brand || !music) return null;
    try {
      return { ...buildForProject(project, brand, music.choice), error: '' };
    } catch (e) {
      return { edl: null, warnings: [], error: e instanceof Error ? e.message : 'Error de montaje' };
    }
  }, [project, brand, music]);

  const sizes = useMemo(
    () => Object.fromEntries((project?.media ?? []).map((m) => [m.id, { w: m.width, h: m.height }])),
    [project?.media],
  );

  const inputProps: ReelProps | null = useMemo(
    () => (built?.edl ? { edl: built.edl, sources, sizes, musicUrl: music?.url, logoUrl } : null),
    [built, sources, sizes, music, logoUrl],
  );

  const update = (edits: Partial<UserEdits>, extra: Partial<Project> = {}) => {
    if (!project) return;
    const next = { ...project, ...extra, edits: { ...project.edits, ...edits } };
    setProject(next);
    setResult(null);
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => saveProject(next), 400);
  };

  if (loadError) {
    return (
      <main className="page narrow">
        <TopBar title="Proyecto" />
        <Notice kind="error">{loadError}</Notice>
        <button className="btn" onClick={() => go({ name: 'home' })}>Ir al inicio</button>
      </main>
    );
  }
  if (!project || !brand || !built) {
    return (
      <main className="page narrow">
        <TopBar title="Proyecto" />
        <div className="card processing"><div className="pulse-orb" /><p className="muted">Preparando la vista previa…</p></div>
      </main>
    );
  }

  const plan = project.plan!;
  const edl = built.edl;
  const usedIds = edl ? edl.clips.map((c) => c.candidateId) : [];
  const unused = project.candidates.filter((c) => !usedIds.includes(c.id));
  const candById = new Map(project.candidates.map((c) => [c.id, c]));
  const styleId = project.edits.style ?? plan.style;
  const seconds = project.edits.targetSeconds ?? project.targetSeconds;
  const warnings = [...project.warnings, ...built.warnings];

  const moveScene = (cid: string, dir: -1 | 1) => {
    const order = [...usedIds];
    const i = order.indexOf(cid);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    update({ order });
  };

  const doExport = async () => {
    if (!inputProps) return;
    setExportError('');
    const problem = await checkExportSupport();
    if (problem) return setExportError(problem);
    exportAbort.current = new AbortController();
    setExporting(0);
    try {
      const blob = await exportReel(inputProps, setExporting, exportAbort.current.signal);
      const name = `reelia-${(brand.name || project.title).toLowerCase().replace(/[^a-z0-9áéíóúñü]+/gi, '-').slice(0, 30)}.mp4`;
      const file = new File([blob], name, { type: 'video/mp4' });
      setResult({ url: URL.createObjectURL(blob), file });
    } catch (e) {
      if (!exportAbort.current.signal.aborted) setExportError(`No se pudo exportar: ${e instanceof Error ? e.message : 'error desconocido'}`);
    } finally {
      setExporting(null);
    }
  };

  const share = async () => {
    if (!result) return;
    try {
      await navigator.share({ files: [result.file], title: brand.name || 'Mi Reel' });
    } catch {
      /* el usuario canceló */
    }
  };
  const canShare = !!result && typeof navigator.canShare === 'function' && navigator.canShare({ files: [result.file] });

  const redo = async () => {
    setBusy('El director creativo está revisando el montaje…');
    try {
      const next = await redirect(project, brand);
      setProject(next);
      setResult(null);
    } finally {
      setBusy('');
    }
  };

  const uploadMusic = async (file: File | undefined) => {
    if (!file) return;
    setBusy('Analizando el ritmo de tu música…');
    try {
      const key = `mu_${newId()}`;
      const choice = await analyzeUserMusic(file, 'user');
      await saveFile(key, file);
      update({ trackId: 'user' }, { userMusic: { key, name: file.name, bpm: choice.bpm, offset: choice.offset, beats: choice.beats } });
    } catch {
      setExportError('No se pudo leer esa música. Prueba con un MP3 o M4A.');
    } finally {
      setBusy('');
    }
  };

  return (
    <main className="page editor">
      <TopBar title={project.title} right={<span className="pill">{SECTORS[project.sector].emoji} {STYLES[styleId].name}</span>} />

      <div className="editor-grid">
        <section className="preview-col">
          <div className="player-wrap">
            {inputProps ? (
              <Player
                component={Reel as React.FC<Record<string, unknown>>}
                inputProps={inputProps}
                durationInFrames={inputProps.edl.durationInFrames}
                fps={inputProps.edl.fps}
                compositionWidth={inputProps.edl.width}
                compositionHeight={inputProps.edl.height}
                controls
                loop
                style={{ width: '100%', aspectRatio: '9 / 16', borderRadius: 20, overflow: 'hidden', background: '#000' }}
                acknowledgeRemotionLicense
              />
            ) : (
              <Notice kind="error">{built.error}</Notice>
            )}
          </div>

          <div className="export-box">
            {exporting !== null ? (
              <>
                <p className="muted">Exportando en 1080p… {Math.round(exporting * 100)}%</p>
                <ProgressBar value={exporting} />
                <p className="muted small">Mantén esta pestaña abierta.</p>
                <button className="btn btn-ghost" onClick={() => exportAbort.current?.abort()}>Cancelar</button>
              </>
            ) : result ? (
              <div className="row">
                <a className="btn btn-primary" href={result.url} download={result.file.name}>⬇ Descargar</a>
                {canShare && <button className="btn" onClick={share}>Compartir</button>}
                <button className="btn btn-ghost" onClick={doExport}>Volver a exportar</button>
              </div>
            ) : (
              <button className="btn btn-primary btn-big" onClick={doExport} disabled={!inputProps}>
                Exportar vídeo 1080p
              </button>
            )}
            {exportError && <Notice kind="error">{exportError}</Notice>}
          </div>
        </section>

        <section className="panel-col">
          <div className="card director-card">
            <p className="eyebrow">{plan.source === 'ai' ? 'Director creativo IA' : 'Montaje automático'}</p>
            <p className="director-reason">{plan.styleReason}</p>
            {plan.brief.message && <p className="muted small">Mensaje: {plan.brief.message}</p>}
            <p className="muted small">Estructura: {plan.structure}</p>
          </div>

          {warnings.map((w) => (
            <Notice key={w} kind="warn">{w}</Notice>
          ))}
          {busy && <Notice>{busy}</Notice>}

          <div className="tabs" role="tablist">
            {(['textos', 'escenas', 'musica', 'estilo'] as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={`tab ${tab === t ? 'tab-on' : ''}`} onClick={() => setTab(t)}>
                {t === 'textos' ? 'Textos' : t === 'escenas' ? 'Escenas' : t === 'musica' ? 'Música' : 'Estilo'}
              </button>
            ))}
          </div>

          {tab === 'textos' && (
            <div className="card">
              <label className="field">
                <span>Gancho inicial</span>
                <input value={project.edits.hook ?? plan.hook} maxLength={60} onChange={(e) => update({ hook: e.target.value })} />
              </label>
              {edl?.clips.slice(1).map((c, i) => {
                const cand = candById.get(c.candidateId);
                const planned = plan.shots.find((s) => s.candidateId === c.candidateId)?.text ?? '';
                return (
                  <label key={c.id} className="field field-row">
                    {cand && <img className="mini" src={cand.thumb} alt="" />}
                    <span className="grow">
                      <span>Escena {i + 2}</span>
                      <input
                        value={project.edits.shotTexts?.[c.candidateId] ?? planned}
                        placeholder="Sin texto"
                        maxLength={60}
                        onChange={(e) => update({ shotTexts: { ...project.edits.shotTexts, [c.candidateId]: e.target.value } })}
                      />
                    </span>
                  </label>
                );
              })}
              <label className="field">
                <span>Título del cierre</span>
                <input value={project.edits.endTitle ?? plan.endTitle} maxLength={40} onChange={(e) => update({ endTitle: e.target.value })} />
              </label>
              <label className="field">
                <span>Llamada a la acción</span>
                <input value={project.edits.cta ?? plan.cta} maxLength={40} onChange={(e) => update({ cta: e.target.value })} />
              </label>
              <p className="muted small">Máximo 7 palabras por texto para que se lea bien en el móvil.</p>
            </div>
          )}

          {tab === 'escenas' && (
            <div className="card">
              <ul className="scene-list">
                {usedIds.map((cid, i) => {
                  const c = candById.get(cid)!;
                  return (
                    <li key={cid} className="scene">
                      <img src={c.thumb} alt="" />
                      <span className="grow">
                        <strong>{i === 0 ? 'Gancho' : `Escena ${i + 1}`}</strong>
                        <span className="muted small">{c.kind === 'video' ? `Vídeo ${(c.end - c.start).toFixed(1)} s` : 'Foto'} · calidad {Math.round(c.score * 100)}</span>
                      </span>
                      <button className="icon-btn" aria-label="Subir" disabled={i === 0} onClick={() => moveScene(cid, -1)}>↑</button>
                      <button className="icon-btn" aria-label="Bajar" disabled={i === usedIds.length - 1} onClick={() => moveScene(cid, 1)}>↓</button>
                      <button className="icon-btn" aria-label="Quitar" disabled={usedIds.length <= 1} onClick={() => update({ order: usedIds.filter((x) => x !== cid) })}>×</button>
                    </li>
                  );
                })}
              </ul>
              {unused.length > 0 && (
                <>
                  <h4 className="sub">Escenas sin usar</h4>
                  <div className="thumb-grid">
                    {unused.map((c) => (
                      <button
                        key={c.id}
                        className="thumb"
                        onClick={() => update({ order: [...usedIds.slice(0, -1), c.id, ...usedIds.slice(-1)] })}
                        title="Añadir al vídeo"
                      >
                        <img src={c.thumb} alt="" />
                        <span className="badge">＋</span>
                      </button>
                    ))}
                  </div>
                  <p className="muted small">Si añades escenas y no caben, alarga la duración en «Estilo».</p>
                </>
              )}
            </div>
          )}

          {tab === 'musica' && (
            <div className="card">
              <ul className="track-list">
                {TRACKS.map((t) => (
                  <li key={t.id}>
                    <button className={`track ${music?.choice.trackId === t.id ? 'track-on' : ''}`} onClick={() => update({ trackId: t.id })}>
                      <span>♪ {t.name}</span>
                      <span className="muted small">{t.bpm} BPM</span>
                    </button>
                  </li>
                ))}
                {project.userMusic && (
                  <li>
                    <button className={`track ${music?.choice.trackId === 'user' ? 'track-on' : ''}`} onClick={() => update({ trackId: 'user' })}>
                      <span>♪ {project.userMusic.name}</span>
                      <span className="muted small">{Math.round(project.userMusic.bpm)} BPM</span>
                    </button>
                  </li>
                )}
              </ul>
              <label className="btn btn-ghost file-btn">
                Subir mi música
                <input type="file" accept="audio/*" hidden onChange={(e) => uploadMusic(e.target.files?.[0])} />
              </label>
              <p className="muted small">
                Las pistas de Reelia se crean en tu dispositivo y puedes usarlas en anuncios. Si subes tu música, usa solo canciones que tengas derecho a usar.
              </p>
            </div>
          )}

          {tab === 'estilo' && (
            <div className="card">
              <div className="style-grid">
                {STYLE_IDS.map((sid) => (
                  <button key={sid} className={`style-card ${styleId === sid ? 'style-on' : ''}`} onClick={() => update({ style: sid })}>
                    <strong>{STYLES[sid].name}</strong>
                    {plan.style === sid && <span className="pill pill-ai">Recomendado</span>}
                    <span className="muted small">{STYLES[sid].description}</span>
                  </button>
                ))}
              </div>
              <h4 className="sub">Duración</h4>
              <Chips options={[15, 30, 45].map((s) => ({ id: String(s), label: `${s} s` }))} value={String(seconds)} onChange={(v) => update({ targetSeconds: Number(v) })} />
              <button className="btn btn-ghost" disabled={!!busy} onClick={redo}>✦ Volver a dirigir con IA</button>
              <p className="muted small">Pide un montaje nuevo al director creativo. Se pierden los cambios manuales.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

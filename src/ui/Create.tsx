import { useEffect, useMemo, useRef, useState } from 'react';
import { go } from '../App';
import { SECTORS, SECTOR_IDS } from '../engine/sectors';
import { STYLES, STYLE_IDS } from '../engine/styles';
import type { BrandKit, Sector, StyleId } from '../engine/types';
import { createProject, MAX_FILES, type Progress } from '../lib/pipeline';
import { getBrand } from '../lib/store';
import { Chips, Notice, ProgressBar, TopBar } from './common';

const STEPS: Array<{ id: Progress['step']; label: string }> = [
  { id: 'guardar', label: 'Guardar tu material' },
  { id: 'analizar', label: 'Analizar nitidez, luz, movimiento y escenas' },
  { id: 'dirigir', label: 'Dirección creativa con IA' },
  { id: 'montar', label: 'Montaje al ritmo de la música' },
];

export function Create({ mode }: { mode: 'reel' | 'anuncio' }) {
  const [files, setFiles] = useState<File[]>([]);
  const [sector, setSector] = useState<Sector>('restaurante');
  const [style, setStyle] = useState<StyleId | 'auto'>('auto');
  const [seconds, setSeconds] = useState(mode === 'anuncio' ? 15 : 30);
  const [note, setNote] = useState('');
  const [brand, setBrand] = useState<BrandKit | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getBrand().then(setBrand);
    return () => abort.current?.abort();
  }, []);

  const previews = useMemo(() => files.map((f) => ({ f, url: URL.createObjectURL(f) })), [files]);
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews]);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files, ...Array.from(list).filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/') || /\.(mov|mp4|m4v|heic|jpe?g|png|webp)$/i.test(f.name))];
    setFiles(next.slice(0, MAX_FILES));
    if (next.length > MAX_FILES) setError(`Como máximo ${MAX_FILES} archivos. Se han dejado fuera los últimos.`);
  };

  const start = async () => {
    if (!brand) return;
    setError('');
    abort.current = new AbortController();
    setProgress({ step: 'guardar', label: 'Empezando', value: 0 });
    try {
      const p = await createProject(files, { mode, sector, stylePref: style, note, targetSeconds: seconds, brand }, setProgress, abort.current.signal);
      go({ name: 'editor', id: p.id });
    } catch (e) {
      setProgress(null);
      if (!abort.current.signal.aborted) setError(e instanceof Error ? e.message : 'Algo ha fallado. Inténtalo de nuevo.');
    }
  };

  if (progress) {
    const current = STEPS.findIndex((s) => s.id === progress.step);
    return (
      <main className="page narrow">
        <TopBar title="Creando tu vídeo" back={false} />
        <div className="card processing">
          <div className="pulse-orb" />
          <h2>{Math.round(progress.value * 100)}%</h2>
          <ProgressBar value={progress.value} />
          <p className="muted">{progress.label}</p>
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li key={s.id} className={i < current ? 'done' : i === current ? 'now' : ''}>
                <span className="step-dot">{i < current ? '✓' : i + 1}</span>
                {s.label}
              </li>
            ))}
          </ol>
          <button className="btn btn-ghost" onClick={() => { abort.current?.abort(); setProgress(null); }}>
            Cancelar
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="page narrow">
      <TopBar title={mode === 'anuncio' ? 'Crear anuncio' : 'Crear Reel'} />

      <section className="card">
        <h3 className="card-title"><span className="num">1</span> Tu material</h3>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          hidden
          onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }}
        />
        {files.length === 0 ? (
          <button className="drop" onClick={() => inputRef.current?.click()}>
            <span className="drop-icon">＋</span>
            <span>Elegir fotos y vídeos</span>
            <span className="muted small">Hasta {MAX_FILES}. Cuantos más planos distintos, mejor.</span>
          </button>
        ) : (
          <>
            <div className="thumb-grid">
              {previews.map(({ f, url }, i) => (
                <div key={url} className="thumb">
                  {f.type.startsWith('video/') ? <video src={url} muted playsInline preload="metadata" /> : <img src={url} alt="" />}
                  {f.type.startsWith('video/') && <span className="badge">▶</span>}
                  <button className="thumb-x" aria-label="Quitar" onClick={() => setFiles(files.filter((_, j) => j !== i))}>×</button>
                </div>
              ))}
              {files.length < MAX_FILES && (
                <button className="thumb thumb-add" onClick={() => inputRef.current?.click()} aria-label="Añadir más">＋</button>
              )}
            </div>
            <p className="muted small">{files.length} archivo{files.length === 1 ? '' : 's'}</p>
          </>
        )}
      </section>

      <section className="card">
        <h3 className="card-title"><span className="num">2</span> Tu negocio</h3>
        <Chips
          options={SECTOR_IDS.map((id) => ({ id, label: `${SECTORS[id].emoji} ${SECTORS[id].name}` }))}
          value={sector}
          onChange={setSector}
        />
        <label className="field">
          <span>{mode === 'anuncio' ? 'Producto, servicio u oferta' : '¿Qué quieres contar? (opcional)'}</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={280}
            rows={2}
            placeholder={mode === 'anuncio' ? 'Ej.: Menú del día a 12 €, de lunes a viernes' : 'Ej.: Nueva carta de otoño'}
          />
        </label>
        {brand && !brand.name && (
          <Notice>
            Consejo: rellena <a href="#/marca">Mi marca</a> para que el vídeo cierre con tu logotipo y tus datos.
          </Notice>
        )}
      </section>

      <section className="card">
        <h3 className="card-title"><span className="num">3</span> Estilo y duración</h3>
        <Chips
          options={[
            { id: 'auto' as const, label: '✦ Que elija la IA' },
            ...STYLE_IDS.map((id) => ({ id, label: STYLES[id].name, hint: STYLES[id].description })),
          ]}
          value={style}
          onChange={setStyle}
        />
        <Chips
          options={[15, 30, 45].map((s) => ({ id: String(s), label: `${s} s` }))}
          value={String(seconds)}
          onChange={(v) => setSeconds(Number(v))}
        />
      </section>

      {error && <Notice kind="error">{error}</Notice>}

      <div className="sticky-cta">
        <button className="btn btn-primary btn-big" disabled={!files.length || !brand} onClick={start}>
          ✦ Crear vídeo
        </button>
      </div>
    </main>
  );
}

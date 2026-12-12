import { useEffect, useState } from 'react';
import { go } from '../App';
import { getBrand, listProjects, type Project } from '../lib/store';
import { TopBar } from './common';

export function Home() {
  const [recent, setRecent] = useState<Project[]>([]);
  const [brandName, setBrandName] = useState('');
  useEffect(() => {
    listProjects().then((p) => setRecent(p.slice(0, 4)));
    getBrand().then((b) => setBrandName(b.name));
  }, []);

  return (
    <main className="page">
      <TopBar back={false} />
      <section className="hero">
        <p className="eyebrow">Director creativo con IA</p>
        <h1>
          Tu próximo anuncio,
          <br />
          <span className="grad-text">listo en minutos.</span>
        </h1>
        <p className="lead">Sube fotos y vídeos de tu negocio. Reelia los analiza, elige lo mejor y lo monta como un editor profesional.</p>
      </section>

      <section className="tiles">
        <button className="tile tile-main" onClick={() => go({ name: 'create', mode: 'reel' })}>
          <span className="tile-icon">✦</span>
          <span className="tile-title">Crear Reel</span>
          <span className="tile-sub">Para Instagram, TikTok y Shorts</span>
        </button>
        <button className="tile" onClick={() => go({ name: 'create', mode: 'anuncio' })}>
          <span className="tile-icon">◎</span>
          <span className="tile-title">Crear anuncio</span>
          <span className="tile-sub">Producto, servicio u oferta</span>
        </button>
        <button className="tile" onClick={() => go({ name: 'projects' })}>
          <span className="tile-icon">▤</span>
          <span className="tile-title">Mis proyectos</span>
          <span className="tile-sub">{recent.length ? `${recent.length} recientes` : 'Aún no hay ninguno'}</span>
        </button>
        <button className="tile" onClick={() => go({ name: 'brand' })}>
          <span className="tile-icon">◆</span>
          <span className="tile-title">Mi marca</span>
          <span className="tile-sub">{brandName || 'Logo, colores y contacto'}</span>
        </button>
      </section>

      {recent.length > 0 && (
        <section className="section">
          <h2 className="section-title">Recientes</h2>
          <div className="recent-row">
            {recent.map((p) => (
              <button key={p.id} className="recent" onClick={() => go({ name: 'editor', id: p.id })}>
                {p.candidates[0] && <img src={p.candidates[0].thumb} alt="" />}
                <span>{p.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      <footer className="foot">Tus vídeos se guardan y se montan en tu dispositivo. Al director con IA (plan gratuito de Google Gemini) solo se le envían miniaturas, que Google puede usar para mejorar sus servicios.</footer>
    </main>
  );
}

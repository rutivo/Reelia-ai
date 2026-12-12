import { useEffect, useState } from 'react';
import { go } from '../App';
import { SECTORS } from '../engine/sectors';
import { deleteProject, listProjects, type Project } from '../lib/store';
import { TopBar } from './common';

export function Projects() {
  const [items, setItems] = useState<Project[] | null>(null);
  const [confirm, setConfirm] = useState<string>('');
  useEffect(() => {
    listProjects().then(setItems);
  }, []);

  const remove = async (p: Project) => {
    if (confirm !== p.id) return setConfirm(p.id);
    await deleteProject(p);
    setConfirm('');
    setItems(await listProjects());
  };

  return (
    <main className="page">
      <TopBar title="Mis proyectos" />
      {items && items.length === 0 && (
        <div className="card empty">
          <p>Todavía no has creado ningún vídeo.</p>
          <button className="btn btn-primary" onClick={() => go({ name: 'create', mode: 'reel' })}>✦ Crear mi primer Reel</button>
        </div>
      )}
      <div className="project-grid">
        {items?.map((p) => (
          <article key={p.id} className="project">
            <button className="project-open" onClick={() => go({ name: 'editor', id: p.id })}>
              {p.candidates[0] ? <img src={p.candidates[0].thumb} alt="" /> : <div className="project-ph" />}
              <span className="project-title">{p.title}</span>
              <span className="muted small">
                {SECTORS[p.sector].emoji} {new Date(p.updatedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
              </span>
            </button>
            <button className={`btn btn-small ${confirm === p.id ? 'btn-danger' : 'btn-ghost'}`} onClick={() => remove(p)}>
              {confirm === p.id ? '¿Borrar? Pulsa otra vez' : 'Borrar'}
            </button>
          </article>
        ))}
      </div>
    </main>
  );
}

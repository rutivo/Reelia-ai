import { useEffect, useState } from 'react';
import { Home } from './ui/Home';
import { Create } from './ui/Create';
import { Editor } from './ui/Editor';
import { BrandScreen } from './ui/BrandScreen';
import { Projects } from './ui/Projects';
import { requestPersistence } from './lib/store';

// Navegación simple con el hash de la URL, para que funcione el botón "atrás" del móvil.
export type Route =
  | { name: 'home' }
  | { name: 'create'; mode: 'reel' | 'anuncio' }
  | { name: 'editor'; id: string }
  | { name: 'brand' }
  | { name: 'projects' };

function parse(hash: string): Route {
  const [, a, b] = hash.replace(/^#/, '').split('/');
  if (a === 'crear') return { name: 'create', mode: b === 'anuncio' ? 'anuncio' : 'reel' };
  if (a === 'proyecto' && b) return { name: 'editor', id: b };
  if (a === 'marca') return { name: 'brand' };
  if (a === 'proyectos') return { name: 'projects' };
  return { name: 'home' };
}

export function go(r: Route) {
  const h =
    r.name === 'create' ? `#/crear/${r.mode}` : r.name === 'editor' ? `#/proyecto/${r.id}` : r.name === 'brand' ? '#/marca' : r.name === 'projects' ? '#/proyectos' : '#/';
  if (location.hash !== h) location.hash = h;
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parse(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    requestPersistence();
    return () => window.removeEventListener('hashchange', on);
  }, []);

  return (
    <div className="app">
      <div className="bg-orbs" aria-hidden />
      {route.name === 'home' && <Home />}
      {route.name === 'create' && <Create key={route.mode} mode={route.mode} />}
      {route.name === 'editor' && <Editor key={route.id} id={route.id} />}
      {route.name === 'brand' && <BrandScreen />}
      {route.name === 'projects' && <Projects />}
    </div>
  );
}

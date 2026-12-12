import { useEffect, useState } from 'react';
import type { BrandKit, FontId } from '../engine/types';
import { deleteFile, getBrand, getFile, newId, saveBrand, saveFile } from '../lib/store';
import { FONT_FAMILY, FONT_LABEL, FONT_WEIGHT } from '../video/fonts';
import { Notice, TopBar } from './common';

export function BrandScreen() {
  const [brand, setBrand] = useState<BrandKit | null>(null);
  const [logo, setLogo] = useState<string>();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getBrand().then(async (b) => {
      setBrand(b);
      if (b.logoKey) {
        const blob = await getFile(b.logoKey);
        if (blob) setLogo(URL.createObjectURL(blob));
      }
    });
  }, []);

  if (!brand) return <main className="page narrow"><TopBar title="Mi marca" /></main>;

  const set = <K extends keyof BrandKit>(k: K, v: BrandKit[K]) => {
    setBrand({ ...brand, [k]: v });
    setSaved(false);
  };

  const onLogo = async (f?: File) => {
    if (!f) return;
    const key = `logo_${newId()}`;
    await saveFile(key, f);
    if (brand.logoKey) await deleteFile(brand.logoKey);
    set('logoKey', key);
    setLogo(URL.createObjectURL(f));
  };

  const save = async () => {
    await saveBrand(brand);
    setSaved(true);
  };

  return (
    <main className="page narrow">
      <TopBar title="Mi marca" />

      <section className="card brand-preview" style={{ background: `radial-gradient(circle at 50% 20%, ${brand.secondary} 0%, #05050a 80%)` }}>
        {logo && <img src={logo} alt="Logotipo" className="brand-logo" />}
        <div style={{ fontFamily: FONT_FAMILY[brand.font], fontWeight: FONT_WEIGHT[brand.font], fontSize: 30 }}>{brand.name || 'Nombre de tu negocio'}</div>
        <span className="brand-cta" style={{ background: brand.primary }}>Reserva ahora</span>
        <span className="muted small">Así se verá el cierre de tus vídeos</span>
      </section>

      <section className="card">
        <label className="field">
          <span>Nombre comercial</span>
          <input value={brand.name} onChange={(e) => set('name', e.target.value)} maxLength={40} placeholder="Ej.: La Taberna de Ana" />
        </label>
        <div className="field">
          <span>Logotipo</span>
          <div className="row">
            <label className="btn btn-ghost file-btn">
              {logo ? 'Cambiar logotipo' : 'Subir logotipo'}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => onLogo(e.target.files?.[0])} />
            </label>
            {logo && (
              <button className="btn btn-ghost" onClick={() => { set('logoKey', undefined); setLogo(undefined); }}>Quitar</button>
            )}
          </div>
          <span className="muted small">Mejor en PNG con fondo transparente.</span>
        </div>
        <div className="row">
          <label className="field color-field">
            <span>Color principal</span>
            <input type="color" value={brand.primary} onChange={(e) => set('primary', e.target.value)} />
          </label>
          <label className="field color-field">
            <span>Color de fondo</span>
            <input type="color" value={brand.secondary} onChange={(e) => set('secondary', e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>Tipografía</span>
          <select value={brand.font} onChange={(e) => set('font', e.target.value as FontId)}>
            {(Object.keys(FONT_LABEL) as FontId[]).map((f) => (
              <option key={f} value={f}>{FONT_LABEL[f]}</option>
            ))}
          </select>
        </label>
      </section>

      <section className="card">
        <h3 className="card-title">Datos de contacto</h3>
        <label className="field"><span>Teléfono</span><input value={brand.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" /></label>
        <label className="field"><span>Web</span><input value={brand.web} onChange={(e) => set('web', e.target.value)} placeholder="tunegocio.es" /></label>
        <label className="field"><span>Instagram</span><input value={brand.instagram} onChange={(e) => set('instagram', e.target.value)} placeholder="@tunegocio" /></label>
        <label className="field"><span>Dirección</span><input value={brand.address} onChange={(e) => set('address', e.target.value)} /></label>
      </section>

      {saved && <Notice>Guardado. Se usará en tus próximos vídeos y en los que abras.</Notice>}
      <div className="sticky-cta">
        <button className="btn btn-primary btn-big" onClick={save}>Guardar mi marca</button>
      </div>
    </main>
  );
}

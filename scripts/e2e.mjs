// Prueba de extremo a extremo en Chrome real: crea un Reel con material de prueba y exporta el MP4.
// Uso: node scripts/e2e.mjs <carpeta-con-material> <carpeta-salida> [--mock-ai]
// Requiere el servidor de desarrollo en http://localhost:5173 y Chrome instalado (CHROME_PATH).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const [mediaDir, outDir] = process.argv.slice(2);
const mockAi = process.argv.includes('--mock-ai');
const style = process.argv.find((a) => a.startsWith('--style='))?.split('=')[1];
const seconds = process.argv.find((a) => a.startsWith('--seconds='))?.split('=')[1] ?? '15';
const base = process.env.BASE_URL ?? 'http://localhost:5173';
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader'],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

if (mockAi) {
  // simula la respuesta de la IA usando los ids que manda la app
  await page.route('**/api/director', async (route) => {
    const req = route.request().postDataJSON();
    const ids = req.images.map((i) => i.id);
    const plan = {
      brief: { business: 'Prueba', message: 'Probar el motor', audience: 'Todos', cta: 'Ven hoy' },
      style: style ?? 'viral',
      styleReason: 'Material con mucho color y movimiento: pide ritmo rápido.',
      structure: 'Gancho → detalles → cierre',
      hook: 'Esto no te lo esperas',
      shots: ids.reverse().map((id, i) => ({
        candidateId: id,
        purpose: i === 0 ? 'gancho' : 'detalle',
        focusX: 0.5,
        focusY: 0.4,
        motion: ['push-in', 'pan-left', 'pull-out', 'pan-right'][i % 4],
        text: i === 2 ? 'Hecho con cariño' : i === 5 ? 'Solo esta semana' : undefined,
        transitionIn: i === 3 ? 'whip' : i === 6 ? 'zoom' : 'cut',
      })),
      cta: 'Reserva ya',
      endTitle: 'Reelia Test',
      musicMood: 'energetic',
      grade: 'vivid',
    };
    await route.fulfill({ json: { plan, model: 'mock' } });
  });
}

const t0 = Date.now();
await page.goto(`${base}/#/marca`);
await page.getByPlaceholder('Ej.: La Taberna de Ana').fill('Bar de Prueba');
await page.getByPlaceholder('@tunegocio').fill('@bardeprueba');
await page.locator('input[type=color]').nth(0).fill('#ff3d7f');
await page.locator('input[type=color]').nth(1).fill('#3a1d8f');
const logo = process.argv.find((a) => a.startsWith('--logo='))?.split('=')[1];
if (logo) {
  await page.locator('input[type=file]').setInputFiles(logo);
  await page.waitForSelector('img.brand-logo');
}
await page.getByRole('button', { name: 'Guardar mi marca' }).click();
await page.waitForSelector('text=Guardado');

await page.goto(`${base}/#/crear/reel`);
const files = fs.readdirSync(mediaDir).filter((f) => !f.startsWith('.')).map((f) => path.join(mediaDir, f));
await page.locator('input[type=file]').setInputFiles(files);
await page.getByRole('button', { name: /Restaurante/ }).click();
await page.getByRole('button', { name: `${seconds} s` }).click();
await page.getByRole('button', { name: '✦ Crear vídeo' }).click();
await page.waitForURL(/#\/proyecto\//, { timeout: 180000 });
const tCreate = Date.now();
await page.waitForSelector('.player-wrap', { timeout: 60000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(outDir, 'editor.png'), fullPage: true });

const warnings = await page.locator('.notice-warn').allInnerTexts();
const reason = await page.locator('.director-reason').innerText();

const downloadPromise = page.waitForEvent('download', { timeout: 600000 });
await page.getByRole('button', { name: 'Exportar vídeo 1080p' }).click();
await page.getByRole('link', { name: '⬇ Descargar' }).waitFor({ timeout: 600000 }).catch(async (e) => {
  await page.screenshot({ path: path.join(outDir, 'export-error.png'), fullPage: true });
  throw e;
});
const tExport = Date.now();
await page.getByRole('link', { name: '⬇ Descargar' }).click();
const dl = await downloadPromise;
const out = path.join(outDir, 'reel.mp4');
await dl.saveAs(out);

fs.writeFileSync(path.join(outDir, 'console.log'), logs.join('\n'));
console.log(JSON.stringify({ reason, warnings, createSeconds: (tCreate - t0) / 1000, exportSeconds: (tExport - tCreate) / 1000, out }, null, 2));
await browser.close();

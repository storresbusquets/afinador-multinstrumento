// Comprueba que la configuración offline esté completa: que el Service Worker
// guarde todos los archivos de la app y que el manifest apunte a íconos reales.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function precacheList() {
  const source = read('service-worker.js');
  const block = /const PRECACHE = \[([\s\S]*?)\];/.exec(source);
  assert.ok(block, 'no se encontró la lista PRECACHE en service-worker.js');
  return [...block[1].matchAll(/'([^']+)'/g)].map(([, url]) => url);
}

function filesIn(dir) {
  return fs.readdirSync(path.join(root, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
}

test('todo archivo de la lista PRECACHE existe', () => {
  for (const url of precacheList()) {
    if (url === './') continue;
    assert.ok(fs.existsSync(path.join(root, url)), `PRECACHE incluye ${url}, que no existe`);
  }
});

test('todos los archivos de la app están en PRECACHE', () => {
  const listed = new Set(precacheList().map((url) => url.replace(/^\.\//, '')));
  // Las licencias (.txt) acompañan a los archivos pero la app no las necesita.
  const appFiles = ['index.html', 'manifest.json', ...filesIn('js'), ...filesIn('css'), ...filesIn('assets')]
    .filter((file) => !file.endsWith('.txt'));
  const missing = appFiles.filter((file) => !listed.has(file));
  assert.deepEqual(missing, [], 'faltan en PRECACHE de service-worker.js (y hay que subir VERSION)');
});

test('el manifest es válido y sus íconos existen', () => {
  const manifest = JSON.parse(read('manifest.json'));
  for (const key of ['name', 'short_name', 'start_url', 'display', 'icons']) {
    assert.ok(manifest[key], `falta "${key}" en manifest.json`);
  }
  const sizes = manifest.icons.map((icon) => icon.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'), 'se necesitan íconos de 192 y 512');
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(root, icon.src)), `el ícono ${icon.src} no existe`);
  }
});

test('la página enlaza el manifest y el ícono de iOS', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="manifest" href="manifest.json"/);
  assert.match(html, /<link rel="apple-touch-icon" href="assets\/icons\/icon-180.png"/);
});

test('la app no carga nada desde otros sitios', () => {
  const sources = [read('index.html'), read('css/styles.css'), ...filesIn('js').map(read)];
  for (const source of sources) {
    assert.doesNotMatch(source, /(src|href)=["']https?:|url\(["']?https?:|import .* from ["']https?:/);
  }
});

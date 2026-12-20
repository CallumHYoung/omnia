// Turns worlds/*.json into worlds.json, the list every world reads.
//   node tools/build.mjs          check every file and write worlds.json
//   node tools/build.mjs --check  check only
//   node tools/build.mjs --live   also check that every address answers
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { placeOf, cleanColor } from '../kit/omnia.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const REQUIRED = ['title', 'author', 'url', 'description', 'color'];
const OPTIONAL = ['image', 'added'];
const LIMITS = { title: 32, author: 32, description: 140 };

export function checkWorld(id, w) {
  if (!w || typeof w !== 'object' || Array.isArray(w)) return ['the file must hold one { ... } object'];
  const bad = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) bad.push('the file name must be lowercase words joined by dashes, like my-world.json');
  if (id === 'lobby') bad.push('"lobby" is taken, pick another file name');
  for (const key of REQUIRED) if (typeof w[key] !== 'string' || !w[key].trim()) bad.push(`"${key}" is missing`);
  for (const key of Object.keys(w)) if (![...REQUIRED, ...OPTIONAL].includes(key)) bad.push(`"${key}" is not a field Omnia knows`);
  for (const [key, max] of Object.entries(LIMITS)) if (w[key]?.length > max) bad.push(`"${key}" is longer than ${max} characters`);
  for (const key of ['url', 'image']) {
    if (w[key] === undefined || (key === 'url' && !w[key])) continue;
    let ok = false;
    try { ok = new URL(w[key]).protocol === 'https:'; } catch {}
    if (!ok) bad.push(`"${key}" must be a full https:// address`);
  }
  if (w.color && !cleanColor(w.color)) bad.push('"color" must look like #ff8800');
  if (w.added !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(w.added)) bad.push('"added" must be a date like 2026-12-31');
  return bad;
}

export async function build(root = ROOT) {
  const config = JSON.parse(await readFile(join(root, 'omnia.config.json'), 'utf8'));
  const problems = [];
  const worlds = [];
  const places = new Map([[placeOf(config.home), 'lobby']]);
  for (const file of (await readdir(join(root, 'worlds'))).sort()) {
    if (!file.endsWith('.json')) { problems.push(`worlds/${file}: only .json files go here`); continue; }
    const id = file.slice(0, -5);
    let w;
    try { w = JSON.parse(await readFile(join(root, 'worlds', file), 'utf8')); }
    catch (err) { problems.push(`worlds/${file}: not valid JSON (${err.message})`); continue; }
    const bad = checkWorld(id, w);
    const place = placeOf(w?.url);
    if (place && places.has(place)) bad.push(`this address is already used by "${places.get(place)}"`);
    places.set(place, id);
    if (bad.length) problems.push(...bad.map(b => `worlds/${file}: ${b}`));
    else worlds.push({ id, ...w, color: cleanColor(w.color) });
  }
  // Oldest first, so doors keep their place as the network grows.
  worlds.sort((a, b) => (a.added || '9999').localeCompare(b.added || '9999') || a.id.localeCompare(b.id));
  const lobby = { id: 'lobby', lobby: true, title: config.name + ' lobby', author: '', url: config.home, description: 'Where every portal meets.', color: '#ffc83d' };
  return { problems, data: { ...config, worlds: [lobby, ...worlds] } };
}

async function checkLive(worlds) {
  const problems = [];
  await Promise.all(worlds.filter(w => !w.lobby).map(async w => {
    for (const key of ['url', 'image']) {
      if (!w[key]) continue;
      try {
        const res = await fetch(w[key], { signal: AbortSignal.timeout(15000) });
        if (!res.ok) problems.push(`worlds/${w.id}.json: ${w[key]} answered ${res.status}. Is it published yet?`);
        else if (key === 'image' && res.headers.get('access-control-allow-origin') !== '*') {
          console.log(`Note: ${w.id}'s image host blocks other sites, so its door will show a plain colour.`);
        }
      } catch (err) { problems.push(`worlds/${w.id}.json: ${w[key]} did not answer (${err.cause?.code || err.name})`); }
    }
  }));
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { problems, data } = await build();
  if (process.argv.includes('--live')) problems.push(...await checkLive(data.worlds));
  if (problems.length) {
    for (const p of problems) console.error((process.env.GITHUB_ACTIONS ? '::error::' : '  ') + p);
    process.exit(1);
  }
  const check = process.argv.includes('--check') || process.argv.includes('--live');
  if (!check) await writeFile(join(ROOT, 'worlds.json'), JSON.stringify(data, null, 2) + '\n');
  console.log(`${data.worlds.length - 1} world(s) OK${check ? '' : ', wrote worlds.json'}`);
}

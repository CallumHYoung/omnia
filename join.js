// The join page: copy buttons, and the form that writes worlds/<id>.json.
import { safeUrl, findWorld } from './kit/omnia.js';

const $ = id => document.getElementById(id);
const registry = await fetch('worlds.json').then(r => r.json()).catch(() => ({ worlds: [] }));
const REPO = registry.repo || 'CallumHYoung/omnia';

// ---------- copy buttons ----------
async function copy(text, button) {
  const label = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; }
  catch { button.textContent = 'Press Ctrl+C'; prompt('Copy this:', text); }
  setTimeout(() => { button.textContent = label; }, 1600);
}
for (const block of document.querySelectorAll('.code')) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'button'; button.textContent = 'Copy';
  button.onclick = () => copy(block.querySelector('code').textContent, button);
  block.append(button);
}

// ---------- the form ----------
const FIELDS = ['title', 'author', 'url', 'description', 'color', 'image'];
const touched = new Set();
const values = () => Object.fromEntries(FIELDS.map(f => [f, $(f).value.trim()]));
const idOf = title => title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-world';
const isHttps = value => safeUrl(value)?.protocol === 'https:';

function problems(v) {
  const bad = {};
  if (!v.title) bad.title = 'Give it a name.';
  else if (registry.worlds.some(w => w.id === idOf(v.title))) bad.title = 'Another world already has this name.';
  if (!v.author) bad.author = 'Add your name, so people know whose it is.';
  if (!v.url) bad.url = 'Put it online first, then paste the address here.';
  else if (!isHttps(v.url)) bad.url = 'This needs to be a full address starting with https://';
  else if (findWorld(registry.worlds, v.url)?.lobby) bad.url = 'This is the lobby. Use the address of your own world.';
  if (!v.description) bad.description = 'Add one line about it.';
  if (v.image && !isHttps(v.image)) bad.image = 'This needs to be a full address starting with https://';
  return bad;
}

function fileOf(v) {
  const now = new Date();
  const added = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const world = { title: v.title, author: v.author, url: v.url, description: v.description, color: v.color };
  if (v.image) world.image = v.image;
  return JSON.stringify({ ...world, added }, null, 2) + '\n';
}

function draw() {
  const v = values();
  $('sign-title').textContent = v.title || 'Your world';
  $('sign-author').textContent = 'by ' + (v.author || 'you');
  $('sign-color').style.background = $('arch').style.backgroundColor = v.color;
  $('arch').style.backgroundImage = isHttps(v.image) ? `url(${JSON.stringify(safeUrl(v.image).href)})` : '';
  $('filename').textContent = `worlds/${idOf(v.title)}.json`;
  const bad = problems(v);
  for (const f of FIELDS) {
    const error = $(f + '-error');
    if (!error) continue;
    const text = touched.has(f) ? bad[f] : '';
    error.hidden = !text; error.textContent = text || '';
    $(f).setAttribute('aria-invalid', String(Boolean(text)));
  }
  return bad;
}

function ready() {
  FIELDS.forEach(f => touched.add(f));
  const bad = draw();
  const first = FIELDS.find(f => bad[f]);
  if (first) $(first).focus();
  return !first;
}

for (const f of FIELDS) {
  $(f).addEventListener('input', draw);
  $(f).addEventListener('change', () => { if ($(f).value) touched.add(f); draw(); });
}
$('form').onsubmit = e => {
  e.preventDefault();
  if (!ready()) return;
  const v = values();
  const query = new URLSearchParams({ filename: `worlds/${idOf(v.title)}.json`, value: fileOf(v) });
  window.open(`https://github.com/${REPO}/new/main?${query}`, '_blank', 'noopener');
};
$('copy').onclick = e => { if (ready()) copy(fileOf(values()), e.currentTarget); };
draw();

// Notices when a newer version of this page is out, so nobody is left on an old one that can't show what everyone else is doing.
/** Calls back once, when what's on the site no longer matches what this page is running. */
export function whenUpdated(tell, every = 180000) {
  const files = performance.getEntriesByType('resource').map(r => r.name).filter(u => u.startsWith(new URL('./', import.meta.url).href) && /\.(js|css)$/.test(u));
  const read = cache => Promise.all(files.map(async u => { const r = await fetch(u, { cache }); if (!r.ok) throw new Error(u); return r.text(); })).then(all => all.join('\n'));
  let running = null, looked = performance.now(), busy = false;
  read('force-cache').then(text => { running = text; }, () => {});
  async function look() {
    if (running === null || busy || performance.now() - looked < Math.min(every, 60000)) return;
    busy = true; looked = performance.now();
    try { if (await read('no-cache') !== running) { clearInterval(timer); removeEventListener('focus', look); tell(); } } catch { /* offline, or halfway through an update */ }
    busy = false;
  }
  const timer = setInterval(look, every); addEventListener('focus', look);
}

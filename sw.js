/* Workout Log service worker: open the app from a copy kept on the phone, so a relaunch (iOS often closes
   home-screen apps in the background) doesn't wait for the network. Each launch serves the saved copy at once
   and refreshes it from the network in the background (stale-while-revalidate).
   - The update check (?check=…) always goes to the network, so "New version available" still works.
   - Reload from the update bar (?v=…) goes to the network first, so it always gets the new build.
   - Only same-origin GETs are handled; sync (api.github.com) is never touched.
   Saved workout data lives in localStorage and is not affected by this cache. */
const CACHE = 'workout-shell-v1';
self.addEventListener('install', ()=> self.skipWaiting());
self.addEventListener('activate', e=> e.waitUntil((async ()=>{
  for(const k of await caches.keys()) if(k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e=>{
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.origin !== location.origin || url.searchParams.has('check')) return;
  const key = url.origin + url.pathname;            // one copy per file, ignoring ?v=…
  const networkFirst = url.searchParams.has('v');   // Reload from the update bar
  e.respondWith((async ()=>{
    const cache = await caches.open(CACHE);
    const cached = await cache.match(key);
    const fromNetwork = fetch(req.url, { cache: 'no-store', credentials: 'same-origin' }).then(res=>{
      if(res.ok) cache.put(key, res.clone());
      return res;
    });
    if(networkFirst || !cached){
      try { return await fromNetwork; } catch(err){ if(cached) return cached; throw err; }
    }
    e.waitUntil(fromNetwork.catch(()=>{}));
    return cached;
  })());
});

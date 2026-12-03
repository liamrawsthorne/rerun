/* Rerun: a small classic-telly app. No build step, no server: just static files. */
(() => {
'use strict';

const SHOWS = Array.isArray(window.RERUN_SHOWS) ? window.RERUN_SHOWS : [];
const $ = (s, r = document) => r.querySelector(s);
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const C4_ROWS = [
  { row: 'comedy', title: 'Channel 4 comedy' },
  { row: 'drama', title: 'Channel 4 drama' },
  { row: 'factual', title: 'Channel 4 factual and lifestyle' },
];
const C4_NOTE = 'Full episodes from official YouTube channels';
const IA_COLLECTIONS = 'classic_tv OR feature_films OR silent_films OR SciFi_Horror OR classic_cartoons OR prelinger';
const IA_FILTER = ' AND mediatype:movies AND licenseurl:*publicdomain* -title:(sex OR nude OR nudist OR erotic OR naked)';
const IA_ROWS = [
  { key: 'tv', title: 'Classic TV', note: 'Mostly American television from the 1940s to the 60s', q: 'collection:classic_tv' },
  { key: 'films', title: 'Feature films', note: 'Public-domain films from the Internet Archive', q: 'collection:feature_films' },
  { key: 'silent', title: 'Silent cinema', note: 'From the Internet Archive', q: 'collection:silent_films' },
  { key: 'scifi', title: 'Sci-fi and horror', note: 'From the Internet Archive', q: 'collection:SciFi_Horror' },
  { key: 'cartoons', title: 'Cartoons', note: 'From the Internet Archive', q: 'collection:classic_cartoons' },
  { key: 'pif', title: 'Public information films', note: 'Educational and industrial films from the Prelinger Archives', q: 'collection:prelinger' },
];

const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.5v15l13-7.5z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M12 5v14M5 12h14"/></svg>',
  tick: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

/* ---------- saved state (this browser only) ---------- */
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('rerun.' + k)); return v ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('rerun.' + k, JSON.stringify(v)); } catch (e) { /* private mode: keep going */ } },
};
let myList = store.get('list', {});
let progress = store.get('progress', {});
const metaFor = new Map(); // list key -> card details, filled as pages render

function saveProgress(key, t, d, meta) {
  if (!isFinite(t) || t < 5) return;
  progress[key] = { ...meta, t: Math.round(t), d: Math.round(d || meta.d || 0), at: Date.now() };
  const keys = Object.keys(progress);
  if (keys.length > 400) keys.sort((a, b) => progress[a].at - progress[b].at).slice(0, keys.length - 400).forEach(k => delete progress[k]);
  store.set('progress', progress);
}
const watched = p => p && p.d && p.t >= p.d - 60;
const pct = p => (p && p.d ? Math.min(1, p.t / p.d) : 0);

/* ---------- small helpers ---------- */
const ytImg = (v, q = 'hqdefault') => `https://i.ytimg.com/vi/${encodeURIComponent(v)}/${q}.jpg`;
const iaImg = id => `https://archive.org/services/img/${encodeURIComponent(id)}`;
const okId = id => /^[A-Za-z0-9._-]{1,120}$/.test(id || '');
function fmtDur(s) {
  s = Math.round(s || 0); if (!s) return '';
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? `${h} hr ${m} min` : `${Math.max(1, m)} min`;
}
const first = v => (Array.isArray(v) ? v[0] : v) ?? '';
const yearOf = d => String(d.year || first(d.date) || '').match(/\d{4}/)?.[0] || '';
const epCount = sh => sh.seasons.reduce((n, s) => n + s.eps.length, 0);
function plain(html) {
  const doc = new DOMParser().parseFromString(String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n'), 'text/html');
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

function screen(img, { four = false, p = 0, alt = '', fallback = '' } = {}) {
  const bar = p > 0.01 ? `<div class="bar"><i style="width:${(Math.max(0.04, p) * 100).toFixed(1)}%"></i></div>` : '';
  const pic = img
    ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async" data-label="${esc(alt)}"${fallback ? ` data-fallback="${esc(fallback)}"` : ''}>`
    : `<div class="blank">${esc(alt)}</div>`;
  return `<div class="screen${four ? ' four' : ''}">${pic}${bar}</div>`;
}
/* Broken or placeholder thumbnails: try the fallback, then show the title instead. */
function imgTrouble(img) {
  if (img.dataset.fallback) { const f = img.dataset.fallback; delete img.dataset.fallback; img.src = f; return; }
  const b = document.createElement('div'); b.className = 'blank'; b.textContent = img.dataset.label || ''; img.replaceWith(b);
}
document.addEventListener('error', e => { if (e.target instanceof HTMLImageElement && e.target.closest('.screen')) imgTrouble(e.target); }, true);
document.addEventListener('load', e => {
  const img = e.target;
  if (img instanceof HTMLImageElement && img.dataset.fallback && img.naturalWidth > 0 && img.naturalWidth <= 120) imgTrouble(img);
}, true);

const cache = new Map();
function getJSON(url) {
  if (cache.has(url)) return cache.get(url);
  const p = fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  cache.set(url, p); p.catch(() => cache.delete(url));
  return p;
}
async function iaSearch(q, rows = 24) {
  const url = 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(q + IA_FILTER) +
    '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=year&fl%5B%5D=date&sort%5B%5D=downloads+desc&rows=' + rows + '&page=1&output=json';
  const d = await getJSON(url);
  return (d.response?.docs || []).filter(x => okId(x.identifier) && x.title);
}

/* ---------- cards and rows ---------- */
function showCard(sh, cls = 'card') {
  const ep = sh.seasons[0]?.eps[0];
  return `<a class="${cls}" href="#/show/${esc(sh.id)}">${screen(ep ? ytImg(ep.v) : '', { alt: sh.title })}
    <div><h3>${esc(sh.title)}</h3><p>${esc(sh.years)}, ${epCount(sh)} episodes</p></div></a>`;
}
function iaCard(d, cls = 'card small') {
  const title = String(first(d.title)), y = yearOf(d);
  return `<a class="${cls}" href="#/ia/${encodeURIComponent(d.identifier)}">${screen(iaImg(d.identifier), { four: true, alt: title })}
    <div><h3>${esc(title)}</h3>${y ? `<p>${esc(y)}</p>` : ''}</div></a>`;
}
function savedCard(x, cls = 'card') {
  const four = x.kind === 'ia';
  return `<a class="${cls}${four ? ' small' : ''}" href="${esc(x.href)}">${screen(x.img, { four, p: x.t ? pct(x) : 0, alt: x.title })}
    <div><h3>${esc(x.title)}</h3>${x.sub ? `<p>${esc(x.sub)}</p>` : ''}</div></a>`;
}
function row(id, title, note, inner) {
  return `<section class="row wrap" aria-labelledby="h-${id}">
    <div class="rowhead"><div><h2 id="h-${id}">${esc(title)}</h2>${note ? `<p>${esc(note)}</p>` : ''}</div>
      <div class="arrows"><button type="button" data-scroll="-1" data-target="s-${id}" aria-label="Scroll ${esc(title)} back">‹</button><button type="button" data-scroll="1" data-target="s-${id}" aria-label="Scroll ${esc(title)} on">›</button></div></div>
    <div class="shelf" id="s-${id}">${inner}</div></section>`;
}
function continueItems() {
  return Object.entries(progress)
    .filter(([, p]) => p.t > 30 && !watched(p) && p.href)
    .sort((a, b) => b[1].at - a[1].at).slice(0, 14).map(([, p]) => p);
}
function listButton(key, meta) {
  metaFor.set(key, meta);
  const on = !!myList[key];
  return `<button class="btn quiet" type="button" data-list="${esc(key)}" aria-pressed="${on}">${on ? ICON.tick + ' In my list' : ICON.plus + ' Add to my list'}</button>`;
}
function toggleList(btn) {
  const key = btn.dataset.list;
  if (myList[key]) delete myList[key];
  else { const m = metaFor.get(key); if (!m) return; myList[key] = { ...m, at: Date.now() }; }
  store.set('list', myList);
  const on = !!myList[key];
  btn.setAttribute('aria-pressed', on);
  btn.innerHTML = on ? ICON.tick + ' In my list' : ICON.plus + ' Add to my list';
}

/* ---------- playback ---------- */
let current = null;
function stopPlayback() {
  if (!current) return;
  clearInterval(current.timer);
  try { current.player?.destroy(); } catch (e) { /* already gone */ }
  if (current.video) { current.video.pause(); current.video.removeAttribute('src'); current.video.load(); }
  current = null;
}
let ytLoading = null;
function loadYT() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytLoading) return ytLoading;
  ytLoading = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev && prev(); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytLoading = null; reject(new Error('YouTube player did not load')); };
    document.head.appendChild(s);
    setTimeout(() => reject(new Error('YouTube player timed out')), 15000);
  });
  return ytLoading;
}
function blocked(stage, text, href, label) {
  const d = document.createElement('div'); d.className = 'blocked';
  d.innerHTML = `<p></p><p><a class="btn play" target="_blank" rel="noopener"></a></p>`;
  d.querySelector('p').textContent = text;
  const a = d.querySelector('a'); a.href = href; a.textContent = label;
  stage.appendChild(d);
}

/* ---------- pages ---------- */
function setTitle(t) { document.title = t ? `${t} | Rerun` : 'Rerun'; }

function renderHome() {
  setTitle('');
  const pick = SHOWS[Math.floor(Math.random() * SHOWS.length)];
  let hero = '';
  if (pick) {
    const r = resumePoint(pick);
    const ep = pick.seasons[r.si].eps[r.ei];
    const label = r.resumed ? `Resume ${ep.l || ''}`.trim() : `Play ${ep.l || 'first episode'}`;
    hero = `<section class="wrap hero">
      <div><h1>${esc(pick.title)}</h1>
        <p class="about">${esc(pick.years)}, ${epCount(pick)} episodes</p>
        <p class="blurb">${esc(pick.blurb)}</p>
        <div class="acts"><a class="btn play" href="#/show/${esc(pick.id)}?s=${r.si}&e=${r.ei}&play=1">${ICON.play} ${esc(label)}</a>
        ${listButton('show:' + pick.id, showMeta(pick))}</div></div>
      <a class="herolink" href="#/show/${esc(pick.id)}" aria-label="Open ${esc(pick.title)}">${screen(ytImg(ep.v, 'maxresdefault'), { alt: pick.title, fallback: ytImg(ep.v) })}</a>
    </section>`;
  }
  const cont = continueItems();
  const saved = Object.values(myList).sort((a, b) => b.at - a.at);
  let html = hero;
  if (cont.length) html += row('continue', 'Continue watching', '', cont.map(x => savedCard(x)).join(''));
  if (saved.length) html += row('mylist', 'My list', '', saved.map(x => savedCard(x)).join(''));
  for (const r of C4_ROWS) {
    const shows = SHOWS.filter(s => s.row === r.row);
    if (shows.length) html += row(r.row, r.title, C4_NOTE, shows.map(s => showCard(s)).join(''));
  }
  for (const r of IA_ROWS) html += row(r.key, r.title, r.note, '<p class="loading">Tuning in…</p>');
  main.innerHTML = html;
  for (const r of IA_ROWS) {
    const shelf = $('#s-' + r.key);
    iaSearch(r.q).then(docs => {
      if (!shelf.isConnected) return;
      shelf.innerHTML = docs.length ? docs.map(d => iaCard(d)).join('') : '<p class="note">Nothing here right now.</p>';
    }).catch(() => {
      if (shelf.isConnected) shelf.innerHTML = '<p class="err">The Internet Archive didn’t answer. Check your connection, then reload the page.</p>';
    });
  }
}

const showMeta = sh => ({ kind: 'yt', title: sh.title, sub: `${sh.years}, ${epCount(sh)} episodes`, img: ytImg(sh.seasons[0].eps[0].v), href: '#/show/' + sh.id });
function resumePoint(sh) {
  let best = null;
  sh.seasons.forEach((s, si) => s.eps.forEach((ep, ei) => {
    const p = progress['yt:' + ep.v];
    if (p && (!best || p.at > best.p.at)) best = { si, ei, p };
  }));
  if (!best) return { si: 0, ei: 0, resumed: false };
  if (watched(best.p)) { // move on to the next episode
    const s = sh.seasons[best.si];
    if (best.ei + 1 < s.eps.length) return { si: best.si, ei: best.ei + 1, resumed: false };
    if (best.si + 1 < sh.seasons.length) return { si: best.si + 1, ei: 0, resumed: false };
  }
  return { si: best.si, ei: best.ei, resumed: !watched(best.p) };
}

function renderShow(id, params) {
  const sh = SHOWS.find(s => s.id === id);
  if (!sh) return renderMissing();
  setTitle(sh.title);
  const r = resumePoint(sh);
  let si = params.has('s') ? Math.min(Math.max(0, parseInt(params.get('s'), 10) || 0), sh.seasons.length - 1) : r.si;
  let ei = params.has('e') ? Math.min(Math.max(0, parseInt(params.get('e'), 10) || 0), sh.seasons[si].eps.length - 1) : (si === r.si ? r.ei : 0);
  const ep = sh.seasons[si].eps[ei];
  main.innerHTML = `<div class="wrap">
    <a class="back" href="#/">‹ All programmes</a>
    <div class="detail">
      <div class="stage"><div class="screen" id="stage">${posterHTML(ytImg(ep.v, 'maxresdefault'), ytImg(ep.v), sh.title)}</div><p class="nowplaying" id="now"></p></div>
      <div class="side"><h1>${esc(sh.title)}</h1>
        <p class="about">${esc(sh.years)}, ${epCount(sh)} episodes</p>
        <p class="blurb">${esc(sh.blurb)}</p>
        <div class="acts">${listButton('show:' + sh.id, showMeta(sh))}</div>
        <p class="credit">Episodes play from the <a href="${esc(sh.channelUrl)}" target="_blank" rel="noopener">${esc(sh.channel)}</a> channel on YouTube.</p>
      </div>
    </div>
    <section class="row" aria-label="Episodes">
      ${sh.seasons.length > 1 ? `<div class="tabs" role="tablist" aria-label="Series">${sh.seasons.map((s, i) => `<button type="button" role="tab" data-season="${i}" aria-selected="${i === si}">${esc(s.label)}</button>`).join('')}</div>` : ''}
      <ol class="eps" id="eps"></ol>
    </section></div>`;
  const state = { sh, si, ei };
  const drawEps = () => {
    const s = sh.seasons[state.si];
    $('#eps').innerHTML = s.eps.map((e, i) => {
      const p = progress['yt:' + e.v];
      return `<li><button type="button" class="ep" data-ep="${i}" aria-current="${state.playing && i === state.ei}">
        ${screen(ytImg(e.v, 'mqdefault'), { p: pct(p), alt: e.n })}
        <span><span class="lab">${esc(e.l || 'Episode ' + (i + 1))}</span><span class="nm">${esc(e.n)}</span>
        <span class="du">${esc(fmtDur(e.d))}${watched(p) ? ' <span class="done">Watched</span>' : ''}</span></span></button></li>`;
    }).join('');
  };
  drawEps();
  setNow(sh.title, ep);
  $('#stage .bigplay').addEventListener('click', () => playYT(state, drawEps));
  main.querySelector('.tabs')?.addEventListener('click', e => {
    const b = e.target.closest('[data-season]'); if (!b) return;
    state.si = +b.dataset.season;
    main.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    drawEps();
  });
  $('#eps').addEventListener('click', e => {
    const b = e.target.closest('[data-ep]'); if (!b) return;
    state.ei = +b.dataset.ep; playYT(state, drawEps);
    $('#stage').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  });
  if (params.get('play') === '1') playYT(state, drawEps);
}
function posterHTML(img, fallback, alt) {
  return `<img src="${esc(img)}" alt="" data-label="${esc(alt)}" data-fallback="${esc(fallback)}">
    <button type="button" class="bigplay" aria-label="Play"><span>${ICON.play}</span></button>`;
}
function setNow(title, ep, playing) {
  const n = $('#now'); if (!n) return;
  n.innerHTML = `${playing ? 'Now playing: ' : ''}${esc(ep.l ? ep.l + ', ' : '')}${esc(ep.n)}<small>${esc(fmtDur(ep.d))}</small>`;
}
async function playYT(state, redraw) {
  const { sh } = state;
  const s = sh.seasons[state.si], ep = s.eps[state.ei], key = 'yt:' + ep.v;
  const stage = $('#stage');
  stopPlayback();
  state.playing = true;
  stage.classList.add('on');
  stage.innerHTML = '<div id="ytp"></div>';
  setNow(sh.title, ep, true); redraw();
  history.replaceState(null, '', `#/show/${sh.id}?s=${state.si}&e=${state.ei}`);
  const saved = progress[key];
  const start = saved && !watched(saved) ? Math.max(0, saved.t - 3) : 0;
  const meta = { kind: 'yt', show: sh.id, title: sh.title, sub: [ep.l, ep.n].filter(Boolean).join(', '), img: ytImg(ep.v), href: `#/show/${sh.id}?s=${state.si}&e=${state.ei}&play=1`, d: ep.d };
  const watchUrl = 'https://www.youtube.com/watch?v=' + encodeURIComponent(ep.v);
  let YT;
  try { YT = await loadYT(); } catch (e) { blocked(stage, 'The YouTube player didn’t load. You can still watch this episode on YouTube.', watchUrl, 'Watch on YouTube'); return; }
  if (!stage.isConnected || !$('#ytp')) return;
  const player = new YT.Player('ytp', {
    host: 'https://www.youtube-nocookie.com', videoId: ep.v,
    playerVars: { autoplay: 1, start, rel: 0, playsinline: 1 },
    events: {
      onReady: e => { try { e.target.playVideo(); } catch (_) { /* needs a tap */ } },
      onStateChange: e => {
        if (e.data === YT.PlayerState.ENDED) {
          saveProgress(key, ep.d, ep.d, meta);
          if (state.ei + 1 < s.eps.length) { state.ei++; playYT(state, redraw); } else redraw();
        }
      },
      onError: () => blocked(stage, 'This episode won’t play inside Rerun. It may have been removed, or the channel only allows it on YouTube.', watchUrl, 'Watch on YouTube'),
    },
  });
  current = { player, timer: setInterval(() => {
    try { if (player.getPlayerState?.() === 1) saveProgress(key, player.getCurrentTime(), player.getDuration() || ep.d, meta); } catch (_) { /* player gone */ }
  }, 5000) };
}

/* Internet Archive items */
const RANK = { 'h.264': 0, 'MPEG4': 1, 'h.264 HD': 2, '512Kb MPEG4': 3, 'h.264 IA': 4 };
function iaEpisodes(id, meta) {
  const groups = new Map();
  for (const f of meta.files || []) {
    if (!/\.(mp4|m4v)$/i.test(f.name || '') || !(f.format in RANK) || f.private === 'true') continue;
    const base = f.name.replace(/\.(mp4|m4v)$/i, '').replace(/(_512kb|\.ia|_h264)$/i, '');
    const prev = groups.get(base);
    if (!prev || RANK[f.format] < RANK[prev.format]) groups.set(base, f);
  }
  const len = v => { v = String(v || ''); if (v.includes(':')) return v.split(':').reduce((a, x) => a * 60 + (parseFloat(x) || 0), 0); return parseFloat(v) || 0; };
  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true, sensitivity: 'base' }))
    .map(([base, f]) => ({
      name: base.split('/').pop().replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim(),
      file: f.name, d: len(f.length),
      url: `https://archive.org/download/${encodeURIComponent(id)}/${f.name.split('/').map(encodeURIComponent).join('/')}`,
    }));
}
async function renderIA(id, params) {
  if (!okId(id)) return renderMissing();
  setTitle('Loading');
  main.innerHTML = '<div class="wrap"><a class="back" href="#/">‹ All programmes</a><p class="loading">Tuning in…</p></div>';
  let meta;
  try { meta = await getJSON('https://archive.org/metadata/' + encodeURIComponent(id)); }
  catch (e) { main.innerHTML = `<div class="wrap"><a class="back" href="#/">‹ All programmes</a><p class="err">The Internet Archive didn’t answer. Check your connection and try again.</p></div>`; return; }
  if (location.hash.split('?')[0] !== '#/ia/' + encodeURIComponent(id)) return; // moved on while loading
  const m = meta?.metadata;
  if (!m) return renderMissing();
  const title = String(first(m.title) || id), y = yearOf(m);
  setTitle(title);
  const desc = plain(Array.isArray(m.description) ? m.description.join('\n\n') : (m.description || ''));
  const eps = iaEpisodes(id, meta);
  const restricted = meta.is_dark || m['access-restricted-item'] === 'true' || [].concat(m.collection || []).includes('inlibrary');
  const details = 'https://archive.org/details/' + encodeURIComponent(id);
  const listMeta = { kind: 'ia', title, sub: y, img: iaImg(id), href: '#/ia/' + encodeURIComponent(id) };
  let ei = Math.max(0, eps.findIndex(e => e.file === params.get('f')));
  if (!params.get('f')) { // resume the most recent episode of this item
    let best = -1, at = 0;
    eps.forEach((e, i) => { const p = progress[`ia:${id}/${e.file}`]; if (p && p.at > at) { at = p.at; best = i; } });
    if (best >= 0) ei = best;
  }
  main.innerHTML = `<div class="wrap">
    <a class="back" href="#/">‹ All programmes</a>
    <div class="detail">
      <div class="stage"><div class="screen four" id="stage">${eps.length && !restricted ? posterHTML(iaImg(id), '', title) : `<img src="${esc(iaImg(id))}" alt="" data-label="${esc(title)}">`}</div><p class="nowplaying" id="now"></p></div>
      <div class="side"><h1>${esc(title)}</h1>
        <p class="about">${esc([y, eps.length > 1 ? eps.length + ' episodes' : fmtDur(eps[0]?.d)].filter(Boolean).join(', '))}</p>
        ${desc ? `<p class="desc clip" id="desc"></p><button type="button" class="linkbtn" id="more" hidden>Read more</button>` : ''}
        <div class="acts">${listButton('ia:' + id, listMeta)}</div>
        <p class="credit">From the <a href="${esc(details)}" target="_blank" rel="noopener">Internet Archive</a>.</p>
      </div>
    </div>
    ${eps.length > 1 ? `<section class="row" aria-labelledby="eph"><div class="side"><h2 id="eph">Episodes</h2></div><ol class="eps" id="eps"></ol></section>` : ''}
  </div>`;
  if (desc) {
    const d = $('#desc'); d.textContent = desc;
    if (d.scrollHeight > d.clientHeight + 8) { const b = $('#more'); b.hidden = false; b.onclick = () => { d.classList.remove('clip'); b.remove(); }; } else d.classList.remove('clip');
  }
  const stage = $('#stage');
  if (restricted || !eps.length) {
    blocked(stage, restricted ? 'This item can’t be streamed here. It may still be viewable on the Internet Archive.' : 'There’s no browser-friendly video file for this item.', details, 'Open on the Internet Archive');
    return;
  }
  const state = { ei, playing: false };
  const drawEps = () => {
    const list = $('#eps'); if (!list) return;
    list.innerHTML = eps.map((e, i) => {
      const p = progress[`ia:${id}/${e.file}`];
      return `<li><button type="button" class="ep" data-ep="${i}" aria-current="${state.playing && i === state.ei}">
        ${screen(iaImg(id), { four: true, p: pct(p), alt: title })}
        <span><span class="lab">Part ${i + 1}</span><span class="nm">${esc(e.name)}</span>
        <span class="du">${esc(fmtDur(e.d))}${watched(p) ? ' <span class="done">Watched</span>' : ''}</span></span></button></li>`;
    }).join('');
  };
  const play = () => {
    stopPlayback();
    const e = eps[state.ei], key = `ia:${id}/${e.file}`;
    state.playing = true; drawEps();
    setNow(title, { l: eps.length > 1 ? `Part ${state.ei + 1}` : '', n: eps.length > 1 ? e.name : title, d: e.d }, true);
    history.replaceState(null, '', `#/ia/${encodeURIComponent(id)}?f=${encodeURIComponent(e.file)}`);
    stage.classList.add('on');
    stage.innerHTML = '';
    const v = document.createElement('video');
    v.controls = true; v.playsInline = true; v.preload = 'metadata'; v.poster = iaImg(id);
    stage.appendChild(v);
    const meta2 = { kind: 'ia', title, sub: eps.length > 1 ? e.name : y, img: iaImg(id), href: `#/ia/${encodeURIComponent(id)}?f=${encodeURIComponent(e.file)}&play=1`, d: e.d };
    const saved = progress[key];
    v.addEventListener('loadedmetadata', () => { if (saved && !watched(saved)) v.currentTime = Math.max(0, saved.t - 3); }, { once: true });
    let last = 0;
    v.addEventListener('timeupdate', () => { const now = Date.now(); if (now - last > 5000) { last = now; saveProgress(key, v.currentTime, v.duration || e.d, meta2); } });
    v.addEventListener('pause', () => saveProgress(key, v.currentTime, v.duration || e.d, meta2));
    v.addEventListener('ended', () => {
      saveProgress(key, v.duration || e.d, v.duration || e.d, meta2);
      if (state.ei + 1 < eps.length) { state.ei++; play(); } else drawEps();
    });
    v.addEventListener('error', () => blocked(stage, 'This video file won’t play in your browser.', details, 'Open on the Internet Archive'));
    v.src = e.url;
    v.play().catch(() => { /* the browser wants a tap on play */ });
    current = { video: v, timer: 0 };
  };
  drawEps();
  setNow(title, { l: eps.length > 1 ? `Part ${ei + 1}` : '', n: eps.length > 1 ? eps[ei].name : title, d: eps[ei].d });
  stage.querySelector('.bigplay')?.addEventListener('click', play);
  $('#eps')?.addEventListener('click', ev => {
    const b = ev.target.closest('[data-ep]'); if (!b) return;
    state.ei = +b.dataset.ep; play();
    stage.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  });
  if (params.get('play') === '1') play();
}

function renderSearch(q) {
  q = q.trim();
  setTitle(q ? `Search: ${q}` : 'Search');
  $('#q').value = q;
  const ql = q.toLowerCase();
  const shows = ql ? SHOWS.filter(s => s.title.toLowerCase().includes(ql) || s.blurb.toLowerCase().includes(ql)) : [];
  const words = q.replace(/[+\-!(){}\[\]^"~*?:\\/&|]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 8);
  main.innerHTML = `<div class="wrap"><div class="pagehead"><h1>${q ? 'Results for “' + esc(q) + '”' : 'Search'}</h1>
      <p>Channel 4 programmes and public-domain films and TV.</p></div>
    ${shows.length ? `<section class="row"><div class="rowhead"><h2>Channel 4</h2></div><div class="grid">${shows.map(s => showCard(s)).join('')}</div></section>` : ''}
    <section class="row"><div class="rowhead"><h2>From the Internet Archive</h2></div><div class="grid" id="iares"><p class="loading">Searching…</p></div></section></div>`;
  const box = $('#iares');
  if (!words.length) { box.innerHTML = '<p class="note">Type a title, a star or a year in the search box.</p>'; return; }
  const terms = words.map(w => `(title:(${w}) OR subject:(${w}) OR creator:(${w}))`).join(' AND ');
  iaSearch(`collection:(${IA_COLLECTIONS}) AND ${terms}`, 48).then(docs => {
    if (!box.isConnected) return;
    box.innerHTML = docs.length ? docs.map(d => iaCard(d, 'card')).join('') : `<p class="note">No public-domain films or TV match “${esc(q)}”. Try fewer words.</p>`;
  }).catch(() => { if (box.isConnected) box.innerHTML = '<p class="err">The Internet Archive didn’t answer. Check your connection and try again.</p>'; });
}

function renderList() {
  setTitle('My list');
  const saved = Object.values(myList).sort((a, b) => b.at - a.at);
  main.innerHTML = `<div class="wrap"><div class="pagehead"><h1>My list</h1><p>Saved in this browser.</p></div>
    ${saved.length ? `<div class="grid">${saved.map(x => savedCard(x)).join('')}</div>`
      : '<p class="empty">Nothing saved yet. Open any programme or film and choose “Add to my list”.</p>'}</div>`;
}
function renderMissing() {
  setTitle('Not found');
  main.innerHTML = '<div class="wrap"><a class="back" href="#/">‹ All programmes</a><p class="empty">That programme isn’t here. It may have moved, so try searching for it.</p></div>';
}

/* ---------- routing and global events ---------- */
let firstRoute = true;
function route() {
  stopPlayback();
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs = ''] = h.split('?');
  const params = new URLSearchParams(qs);
  let parts;
  try { parts = path.split('/').map(decodeURIComponent); } catch (e) { parts = ['']; }
  const page = parts[0] || '';
  document.querySelectorAll('[data-nav]').forEach(a => a.toggleAttribute('aria-current', (a.dataset.nav === 'home' && !page) || a.dataset.nav === page));
  document.querySelectorAll('[data-nav][aria-current]').forEach(a => a.setAttribute('aria-current', 'page'));
  if (page !== 'search') $('#q').value = '';
  if (page === 'show') renderShow(parts[1], params);
  else if (page === 'ia') renderIA(parts[1], params);
  else if (page === 'search') renderSearch(parts.slice(1).join('/'));
  else if (page === 'list') renderList();
  else renderHome();
  if (!firstRoute) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
  firstRoute = false;
}
window.addEventListener('hashchange', route);
$('#searchForm').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (q) location.hash = '#/search/' + encodeURIComponent(q);
});
document.addEventListener('click', e => {
  const s = e.target.closest('[data-scroll]');
  if (s) {
    const shelf = document.getElementById(s.dataset.target);
    shelf?.scrollBy({ left: +s.dataset.scroll * shelf.clientWidth * 0.85, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }
  const l = e.target.closest('[data-list]');
  if (l) toggleList(l);
});
window.addEventListener('pagehide', () => { if (current?.video) current.video.dispatchEvent(new Event('pause')); });
route();
})();

/* Rerun: a small classic-telly app. No build step, no server: just static files. */
(() => {
'use strict';

const SHOWS = Array.isArray(window.RERUN_SHOWS) ? window.RERUN_SHOWS : [];
const $ = (s, r = document) => r.querySelector(s);
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- catalogue rules ---------- */
const C4_ROWS = [
  { row: 'comedy', title: 'Channel 4 comedy' },
  { row: 'drama', title: 'Channel 4 drama' },
  { row: 'factual', title: 'Channel 4 factual and lifestyle' },
];
const C4_NOTE = 'Full episodes from official YouTube channels';

// Internet Archive: only items marked public domain (made before 1978, to weed out mislabelled modern films)
// or Creative Commons with a track record of downloads. Adult material is filtered out.
const IA_PD = '(licenseurl:*publicdomain* AND (year:[1880 TO 1977] OR (collection:prelinger -year:[0 TO 3000])))';
const IA_CC = '(licenseurl:*creativecommons* -licenseurl:*publicdomain* AND downloads:[1500 TO 1000000000])';
const IA_SAFE = ' -subject:(stag OR fetish OR erotic OR erotica OR nude OR nudity OR naked OR sex OR porn OR adult OR nudist OR burlesque OR xxx)' +
  ' -title:(stag OR fetish OR erotic OR nude OR nudity OR naked OR sex OR porn OR nudist OR burlesque OR xxx)';
const LICENCE = { all: `(${IA_PD} OR ${IA_CC})`, pd: IA_PD, cc: IA_CC };

const SOURCES = { all: 'All sources', ch4: 'Channel 4 shows', pd: 'Public domain (Internet Archive)', cc: 'Creative Commons (Internet Archive)' };
const TYPES = {
  all: ['Everything', 'feature_films OR silent_films OR SciFi_Horror OR classic_tv OR classic_cartoons OR short_films OR animationandcartoons OR prelinger'],
  films: ['Films', 'feature_films OR silent_films OR SciFi_Horror'],
  tv: ['TV', 'classic_tv'],
  shorts: ['Shorts and cartoons', 'classic_cartoons OR short_films OR animationandcartoons'],
  info: ['Public information films', 'prelinger'],
};
const GENRES = {
  comedy: ['Comedy', 'subject:(comedy OR comedies OR slapstick OR sitcom)', 'comedy'],
  drama: ['Drama', 'subject:(drama OR melodrama)', 'drama'],
  crime: ['Crime and noir', 'subject:(crime OR noir OR "film noir" OR "film-noir" OR mystery OR thriller OR detective OR suspense)'],
  horror: ['Horror', 'subject:(horror OR monster OR vampire OR zombie OR ghost)'],
  scifi: ['Sci-fi', 'subject:("science fiction" OR scifi OR "sci-fi" OR "sci fi")'],
  western: ['Westerns', 'subject:(western OR westerns OR cowboy)'],
  war: ['War', 'subject:(war OR "world war" OR wwii OR military)'],
  adventure: ['Action and adventure', 'subject:(adventure OR action OR swashbuckler)'],
  romance: ['Romance', 'subject:(romance OR romantic)'],
  musical: ['Musicals and music', 'subject:(musical OR musicals OR music)'],
  documentary: ['Documentary and factual', 'subject:(documentary OR documentaries OR educational)', 'factual'],
  animation: ['Animation', '(subject:(animation OR animated OR cartoon OR cartoons) OR collection:(classic_cartoons OR animationandcartoons))'],
  family: ['Family', 'subject:(family OR children OR kids)'],
};
GENRES.scifi_horror = ['Sci-fi and horror', `(${GENRES.scifi[1]} OR ${GENRES.horror[1]} OR collection:SciFi_Horror)`];
const DECADES = [['pre1920', 'Before 1920', 1880, 1919], ['1920', '1920s', 1920, 1929], ['1930', '1930s', 1930, 1939], ['1940', '1940s', 1940, 1949],
  ['1950', '1950s', 1950, 1959], ['1960', '1960s', 1960, 1969], ['1970', '1970s', 1970, 1979], ['1980', '1980s', 1980, 1989],
  ['1990', '1990s', 1990, 1999], ['2000', '2000s', 2000, 2009], ['2010', '2010s', 2010, 2019], ['2020', '2020s', 2020, 2029]];
const LENGTHS = { short: ['Under 30 minutes', 0, 30], mid: ['30 to 60 minutes', 30, 60], feature: ['1 hour to 1 hr 40', 60, 100], long: ['Over 1 hr 40', 100, 1e6] };
const RATINGS = { '0': 'Any rating', '3': 'Archive: 3 stars and up', '4': 'Archive: 4 stars and up', t6: 'TMDB: 6 and up', t7: 'TMDB: 7 and up', t8: 'TMDB: 8 and up' };
const SORTS = { popular: ['Most watched', 'downloads desc'], rated: ['Highest rated', 'avg_rating desc'], oldest: ['Oldest first', 'year asc'], newest: ['Newest first', 'year desc'], added: ['Recently added', 'publicdate desc'] };
const DEFAULTS = { src: 'all', type: 'all', genre: 'all', decade: 'all', len: 'all', rating: '0', sort: 'popular' };
const isArchiveRating = r => r === '3' || r === '4';
const tmdbMin = r => (/^t\d$/.test(r) ? +r.slice(1) : 0);

const HOME_IA_ROWS = [
  { key: 'toprated', title: 'Highest rated', note: 'Rated four stars or more by Internet Archive viewers', f: { rating: '4', sort: 'rated' } },
  { key: 'tv', title: 'Classic TV', note: 'Mostly American television from the 1940s to the 60s', f: { type: 'tv' } },
  { key: 'films', title: 'Classic films', note: 'Public-domain films from the Internet Archive', f: { type: 'films', src: 'pd' } },
  { key: 'crime', title: 'Crime and noir', note: 'From the Internet Archive', f: { type: 'films', genre: 'crime' } },
  { key: 'westerns', title: 'Westerns', note: 'From the Internet Archive', f: { type: 'films', genre: 'western' } },
  { key: 'scifi', title: 'Sci-fi and horror', note: 'From the Internet Archive', f: { type: 'films', genre: 'scifi_horror' } },
  { key: 'cc', title: 'Free to share', note: 'Creative Commons films whose makers let anyone show them', f: { src: 'cc' } },
  { key: 'shorts', title: 'Cartoons and shorts', note: 'From the Internet Archive', f: { type: 'shorts' } },
  { key: 'pif', title: 'Public information films', note: 'Educational and industrial films from the Prelinger Archives', f: { type: 'info' } },
];

const ELSEWHERE = [
  { name: 'BBC iPlayer', what: 'Films, free with a TV licence', url: 'https://www.bbc.co.uk/iplayer/categories/films/featured' },
  { name: 'Channel 4', what: 'Film4 films, free with ads', url: 'https://www.channel4.com/categories/film' },
  { name: 'ITVX', what: 'Films, free with ads', url: 'https://www.itv.com/watch/categories/films/all' },
  { name: 'TPTV Encore', what: 'Classic British films, free to register', url: 'https://www.tptvencore.co.uk' },
  { name: 'Tubi', what: 'Films and TV, free with ads', url: 'https://tubitv.com/' },
  { name: 'British Pathé', what: '85,000 newsreels on YouTube', url: 'https://www.youtube.com/user/britishpathe' },
];

const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.5v15l13-7.5z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M12 5v14M5 12h14"/></svg>',
  tick: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5"/></svg>',
};

/* ---------- saved state (this browser only) ---------- */
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('rerun.' + k)); return v ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('rerun.' + k, JSON.stringify(v)); } catch (e) { /* private mode: keep going */ } },
};
let myList = store.get('list', {});
let progress = store.get('progress', {});
const metaFor = new Map();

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
const okYT = id => /^[A-Za-z0-9_-]{11}$/.test(id || '');
const first = v => (Array.isArray(v) ? v[0] : v) ?? '';
const yearOf = d => String(d.year || first(d.date) || '').match(/\d{4}/)?.[0] || '';
const epCount = sh => sh.seasons.reduce((n, s) => n + s.eps.length, 0);
const showYear = sh => parseInt(sh.years, 10) || 0;
const showMins = sh => { const all = sh.seasons.flatMap(s => s.eps); return all.length ? all.reduce((n, e) => n + e.d, 0) / all.length / 60 : 0; };
const num = n => Number(n || 0).toLocaleString('en-GB');
function fmtDur(s) {
  s = Math.round(s || 0); if (!s) return '';
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? `${h} hr ${m} min` : `${Math.max(1, m)} min`;
}
// Archive running times come in many forms: "1:31:44", "92 min", "27 Min", "14:48", "1 hr 5 min".
function runtimeMin(r) {
  r = String(first(r) || '').toLowerCase(); if (!r) return null;
  let m = r.match(/(\d{1,2}):(\d{2}):(\d{2})/); if (m) return +m[1] * 60 + +m[2] + (+m[3] >= 30 ? 1 : 0);
  m = r.match(/(\d+)\s*h(?:ou)?r?s?\.?\s*(?:(\d+)\s*m)?/); if (m) return +m[1] * 60 + (+m[2] || 0);
  m = r.match(/(\d{1,3}):(\d{2})/); if (m) return +m[1] + (+m[2] >= 30 ? 1 : 0);
  m = r.match(/(\d{1,3})\s*(?:min|mins|minutes|m\b)/); if (m) return +m[1];
  m = r.match(/^\s*(\d{1,3})\s*$/); if (m) return +m[1];
  return null;
}
const minsText = m => (m ? (m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`) : '');
const stars = (r, n) => (r && n ? `★ ${(+r).toFixed(1)}` : '');
function plain(html) {
  const doc = new DOMParser().parseFromString(String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n'), 'text/html');
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}
function licenceName(url) {
  url = String(first(url) || '').toLowerCase();
  if (url.includes('publicdomain')) return 'Public domain';
  const m = url.match(/licenses\/([a-z-]+)\/([\d.]+)/);
  return m ? `Creative Commons ${m[1].toUpperCase()} ${m[2]}` : (url.includes('creativecommons') ? 'Creative Commons' : '');
}

function screen(img, { four = false, p = 0, alt = '', fallback = '' } = {}) {
  const bar = p > 0.01 ? `<div class="bar"><i style="width:${(Math.max(0.04, p) * 100).toFixed(1)}%"></i></div>` : '';
  const pic = img
    ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async" data-label="${esc(alt)}"${fallback ? ` data-fallback="${esc(fallback)}"` : ''}>`
    : `<div class="blank">${esc(alt)}</div>`;
  return `<div class="screen${four ? ' four' : ''}">${pic}${bar}</div>`;
}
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

/* ---------- Internet Archive search ---------- */
function iaQuery(f, words = []) {
  f = { ...DEFAULTS, ...f };
  const parts = ['mediatype:movies', LICENCE[f.src] || LICENCE.all, `collection:(${(TYPES[f.type] || TYPES.all)[1]})`];
  if (GENRES[f.genre]) parts.push(`(${GENRES[f.genre][1]})`);
  const d = DECADES.find(x => x[0] === f.decade); if (d) parts.push(`year:[${d[2]} TO ${d[3]}]`);
  if (isArchiveRating(String(f.rating))) parts.push(`avg_rating:[${f.rating} TO 5] AND num_reviews:[2 TO 100000000]`);
  else if (f.sort === 'rated') parts.push('num_reviews:[3 TO 100000000]');
  if (words.length) parts.push(words.map(w => `(title:(${w}) OR subject:(${w}) OR creator:(${w}))`).join(' AND '));
  return parts.join(' AND ') + IA_SAFE;
}
async function iaSearch(f, { page = 1, rows = 24, words = [] } = {}) {
  const sort = (SORTS[f.sort] || SORTS.popular)[1];
  const url = 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(iaQuery(f, words)) +
    ['identifier', 'title', 'year', 'date', 'avg_rating', 'num_reviews', 'runtime', 'licenseurl', 'collection'].map(x => '&fl%5B%5D=' + x).join('') +
    '&sort%5B%5D=' + encodeURIComponent(sort) + `&rows=${rows}&page=${page}&output=json`;
  const d = await getJSON(url);
  return { total: d.response?.numFound || 0, docs: (d.response?.docs || []).filter(x => okId(x.identifier) && x.title) };
}
function lengthOk(mins, len) {
  const L = LENGTHS[len]; if (!L) return true;
  return mins != null && mins >= L[1] && mins < L[2];
}

/* ---------- TMDB ratings and pictures (only with the viewer's own key, kept in this browser) ---------- */
const TMDB_IMG = 'https://image.tmdb.org/t/p/';
const tmKey = () => String(store.get('tmdbKey', '') || '').trim();
let tmBad = false;
let tmCache = store.get('tmdb', {});
let tmSaveT = 0;
function saveTmCache() {
  clearTimeout(tmSaveT);
  tmSaveT = setTimeout(() => {
    const keys = Object.keys(tmCache);
    if (keys.length > 3000) keys.sort((a, b) => tmCache[a].at - tmCache[b].at).slice(0, keys.length - 3000).forEach(k => delete tmCache[k]);
    store.set('tmdb', tmCache);
  }, 800);
}
let tmActive = 0;
const tmWaiting = [];
async function tmGet(path, params = {}, key = tmKey()) {
  if (!key) throw new Error('nokey');
  while (tmActive >= 4) await new Promise(r => tmWaiting.push(r));
  tmActive++;
  try {
    const url = new URL('https://api.themoviedb.org/3' + path);
    Object.entries(params).forEach(([a, b]) => url.searchParams.set(a, b));
    const bearer = key.length > 40; // the long "API Read Access Token"; the short one is the v3 API key
    if (!bearer) url.searchParams.set('api_key', key);
    const opts = { headers: bearer ? { Authorization: 'Bearer ' + key, accept: 'application/json' } : { accept: 'application/json' } };
    let r = await fetch(url, opts);
    if (r.status === 429) { await new Promise(x => setTimeout(x, 1500)); r = await fetch(url, opts); }
    if (r.status === 401) { if (key === tmKey()) tmBad = true; throw new Error('badkey'); }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { tmActive--; const next = tmWaiting.shift(); if (next) next(); }
}
const normTitle = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an) /, '');
function cleanTitle(t, kind) {
  t = String(t || '');
  const quoted = t.match(/["“]([^"”]{3,})["”]/); if (quoted) t = quoted[1];
  t = t.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\(.*$/, ' ');
  t = t.replace(/\b(720p|1080p|480p|hd|restored|remastered|colori[sz]ed|full movie|full length|public domain|feature film|dvd ?rip)\b/gi, ' ');
  if (kind === 'tv') {
    t = t.split(/\s+[-–:|]\s+/)[0];
    t = t.replace(/\b(s\d+\s*e\d+|\d+x\s*\d+|season \d+|episode \d+|ep\.? ?\d+|episodes?|tv[- ]?show|tv series|misc)\b.*$/i, ' ');
  } else t = t.split(/\s+\|\s+/)[0].replace(/\b(18|19|20)\d{2}\b/g, ' ');
  return t.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
}
async function tmSearch(kind, q, year) {
  const res = await tmGet(kind === 'tv' ? '/search/tv' : '/search/movie', { query: q, include_adult: 'false', language: 'en-GB' });
  const nq = normTitle(q);
  let best = null, bestScore = 0;
  for (const r of (res.results || []).slice(0, 10)) {
    const name = kind === 'tv' ? r.name : r.title, orig = kind === 'tv' ? r.original_name : r.original_title;
    const ry = parseInt((kind === 'tv' ? r.first_air_date : r.release_date) || '', 10) || 0;
    const nn = normTitle(name), no = normTitle(orig);
    let s;
    if (nn === nq || no === nq) s = 10;
    else if (nq.length >= 6 && nn.length >= 6 && (nn.includes(nq) || nq.includes(nn))) s = 5;
    else continue;
    if (year && ry) {
      const d = Math.abs(ry - year);
      if (kind === 'movie' && d > 1) continue;
      if (kind === 'tv' && (ry > year + 1 || ry < year - 15)) continue;
      s += d === 0 ? 3 : 1;
    } else if (!year && (s < 10 || (r.vote_count || 0) < 20)) continue; // no year: only confident, well-known matches
    s += Math.min(3, Math.log10((r.vote_count || 0) + 1));
    if (s > bestScore) {
      bestScore = s;
      best = { id: r.id, kind, r: r.vote_average || 0, n: r.vote_count || 0, bd: r.backdrop_path || '', ps: r.poster_path || '', t: name, y: ry, o: String(r.overview || '').slice(0, 700) };
    }
  }
  return best;
}
// Archive titles are messy, so try a few readings: the cleaned title, the part before a dash,
// and any alternative title given in brackets, such as an English title after a foreign one.
function titleCandidates(title, kind) {
  const out = [cleanTitle(title, kind)];
  if (kind === 'movie') {
    out.push(out[0].split(/\s+[-–]\s+/)[0]);
    for (const m of String(title).matchAll(/\(([^)]{6,})\)/g)) {
      const inner = m[1].trim();
      if (/[a-z]{3}/i.test(inner) && !/\b(restored|remaster|colou?ri[sz]ed|\d{4}|imdb|hd|720p|1080p)\b/i.test(inner)) out.push(cleanTitle(inner, kind));
    }
  }
  return [...new Set(out.filter(q => q.length >= 2))].slice(0, 3);
}
const tmPending = new Map();
function tmdbMatch(title, year, kind) {
  if (!tmKey() || tmBad) return Promise.resolve(null);
  const cands = titleCandidates(title, kind);
  if (!cands.length) return Promise.resolve(null);
  const q = cands[0];
  const ck = kind + '|' + normTitle(q) + '|' + (year || '');
  const c = tmCache[ck];
  if (c && Date.now() - c.at < 30 * 864e5) return Promise.resolve(c.none ? null : c);
  if (tmPending.has(ck)) return tmPending.get(ck);
  const p = (async () => { for (const c of cands) { const b = await tmSearch(kind, c, parseInt(year, 10) || 0); if (b) return b; } return null; })()
    .then(best => { tmCache[ck] = best ? { ...best, at: Date.now() } : { none: 1, at: Date.now() }; saveTmCache(); return best; })
    .catch(() => null)
    .finally(() => tmPending.delete(ck));
  tmPending.set(ck, p);
  return p;
}
const tmUsable = m => m && m.n >= 5 && m.r > 0;
const tmText = m => `TMDB ${(+m.r).toFixed(1)}`;
const tmUrl = m => `https://www.themoviedb.org/${m.kind === 'tv' ? 'tv' : 'movie'}/${encodeURIComponent(m.id)}`;
function applyTm(card, m) {
  if (!card.isConnected || !tmUsable(m)) return;
  const t = card.querySelector('.tm');
  if (t) { t.textContent = tmText(m); t.hidden = false; }
  card.querySelector('.ar')?.remove();
  const img = card.querySelector('.screen img');
  if (m.bd && img && !card.dataset.keepimg) { img.removeAttribute('data-fallback'); img.src = TMDB_IMG + 'w500' + m.bd; }
}
async function enrichCard(card) {
  const m = await tmdbMatch(card.dataset.tt, card.dataset.ty, card.dataset.tk);
  if (m) applyTm(card, m);
}
const tmObserver = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { tmObserver.unobserve(e.target); enrichCard(e.target); } }), { rootMargin: '400px' })
  : null;
function enrichAll() {
  if (!tmKey() || tmBad) return;
  document.querySelectorAll('.card[data-tt]:not([data-tmq])').forEach(c => { c.dataset.tmq = '1'; if (tmObserver) tmObserver.observe(c); else enrichCard(c); });
}
let enrichT = 0;
new MutationObserver(() => { clearTimeout(enrichT); enrichT = setTimeout(enrichAll, 120); }).observe(main, { childList: true, subtree: true });
// A line on detail pages: TMDB score with a link to its page.
async function tmDetail(title, year, kind, stage) {
  const m = await tmdbMatch(title, year, kind);
  const about = $('.side .about');
  if (!m || !about) return null;
  if (tmUsable(m)) {
    const line = document.createElement('p'); line.className = 'tmline';
    const a = document.createElement('a'); a.href = tmUrl(m); a.target = '_blank'; a.rel = 'noopener';
    a.textContent = `${tmText(m)} from ${num(m.n)} votes`;
    line.append(a); about.after(line);
  }
  const img = stage?.querySelector(':scope > img');
  if (img && m.bd && !stage.classList.contains('on')) { img.removeAttribute('data-fallback'); img.src = TMDB_IMG + 'w1280' + m.bd; }
  return m;
}

/* ---------- cards and rows ---------- */
function showCard(sh, cls = 'card') {
  const ep = sh.seasons[0]?.eps[0];
  return `<a class="${cls}" href="#/show/${esc(sh.id)}" data-tt="${esc(sh.title)}" data-ty="${showYear(sh) || ''}" data-tk="tv" data-keepimg="1">${screen(ep ? ytImg(ep.v) : '', { alt: sh.title })}
    <div><h3>${esc(sh.title)}</h3><p>${esc(sh.years)}, ${epCount(sh)} episodes <span class="tm" hidden></span></p></div></a>`;
}
function iaCard(d, cls = 'card small') {
  const title = String(first(d.title)), y = yearOf(d);
  const meta = [y, minsText(runtimeMin(d.runtime))].filter(Boolean).join(', ');
  const ar = stars(d.avg_rating, d.num_reviews);
  const kind = [].concat(d.collection || []).includes('classic_tv') ? 'tv' : 'movie';
  const lic = String(first(d.licenseurl)).toLowerCase();
  const cc = lic.includes('creativecommons') && !lic.includes('publicdomain') ? '<span class="tag">CC</span>' : '';
  return `<a class="${cls}" href="#/ia/${encodeURIComponent(d.identifier)}" data-tt="${esc(title)}" data-ty="${esc(y)}" data-tk="${kind}">${screen(iaImg(d.identifier), { four: true, alt: title })}
    <div><h3>${esc(title)}</h3><p>${esc(meta)}${meta && ar ? ', ' : ''}${ar ? `<span class="ar">${esc(ar)}</span>` : ''} <span class="tm" hidden></span> ${cc}</p></div></a>`;
}
function savedCard(x, cls = 'card') {
  const four = x.kind === 'ia';
  return `<a class="${cls}${four ? ' small' : ''}" href="${esc(x.href)}">${screen(x.img, { four, p: x.t ? pct(x) : 0, alt: x.title })}
    <div><h3>${esc(x.title)}</h3>${x.sub ? `<p>${esc(x.sub)}</p>` : ''}</div></a>`;
}
function elsewhereCard(e) {
  return `<a class="card out" href="${esc(e.url)}" target="_blank" rel="noopener">
    <div class="screen"><div class="blank brand">${esc(e.name)}</div></div>
    <div><h3>${esc(e.name)} ${ICON.out}</h3><p>${esc(e.what)}</p></div></a>`;
}
function row(id, title, note, inner, more) {
  return `<section class="row wrap" aria-labelledby="h-${id}">
    <div class="rowhead"><div><h2 id="h-${id}">${esc(title)}</h2>${note ? `<p>${esc(note)}</p>` : ''}</div>
      <div class="rowtools">${more ? `<a class="seeall" href="${esc(more)}">See all</a>` : ''}<div class="arrows"><button type="button" data-scroll="-1" data-target="s-${id}" aria-label="Scroll ${esc(title)} back">‹</button><button type="button" data-scroll="1" data-target="s-${id}" aria-label="Scroll ${esc(title)} on">›</button></div></div></div>
    <div class="shelf" id="s-${id}">${inner}</div></section>`;
}
function continueItems() {
  return Object.entries(progress).filter(([, p]) => p.t > 30 && !watched(p) && p.href)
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
  d.innerHTML = '<p></p><p><a class="btn play" target="_blank" rel="noopener"></a></p>';
  d.querySelector('p').textContent = text;
  const a = d.querySelector('a'); a.href = href; a.textContent = label;
  stage.appendChild(d);
}
// Plays one YouTube video in the stage and keeps its progress.
async function mountYT(stage, vid, meta, onEnd) {
  stopPlayback();
  stage.classList.add('on');
  stage.innerHTML = '<div id="ytp"></div>';
  const key = 'yt:' + vid, saved = progress[key];
  const start = saved && !watched(saved) ? Math.max(0, saved.t - 3) : 0;
  const watchUrl = 'https://www.youtube.com/watch?v=' + encodeURIComponent(vid);
  let YT;
  try { YT = await loadYT(); } catch (e) { blocked(stage, 'The YouTube player didn’t load. You can still watch this on YouTube.', watchUrl, 'Watch on YouTube'); return; }
  if (!stage.isConnected || !$('#ytp')) return;
  const player = new YT.Player('ytp', {
    host: 'https://www.youtube-nocookie.com', videoId: vid,
    playerVars: { autoplay: 1, start, rel: 0, playsinline: 1 },
    events: {
      onReady: e => { try { e.target.playVideo(); } catch (_) { /* needs a tap */ } },
      onStateChange: e => { if (e.data === YT.PlayerState.ENDED) { const d = meta.d || player.getDuration(); saveProgress(key, d, d, meta); onEnd && onEnd(); } },
      onError: () => blocked(stage, 'This video won’t play inside Rerun. It may have been removed, or its channel only allows it on YouTube.', watchUrl, 'Watch on YouTube'),
    },
  });
  current = { player, timer: setInterval(() => {
    try { if (player.getPlayerState?.() === 1) saveProgress(key, player.getCurrentTime(), player.getDuration() || meta.d, meta); } catch (_) { /* gone */ }
  }, 5000) };
}

/* ---------- pages ---------- */
function setTitle(t) { document.title = t ? `${t} | Rerun` : 'Rerun'; }
const filterURL = f => {
  const p = new URLSearchParams();
  for (const k of Object.keys(DEFAULTS)) if (f[k] != null && String(f[k]) !== String(DEFAULTS[k])) p.set(k, f[k]);
  const s = p.toString(); return '#/browse' + (s ? '?' + s : '');
};

function renderHome() {
  setTitle('');
  const pick = SHOWS[Math.floor(Math.random() * SHOWS.length)];
  let html = '';
  if (pick) {
    const r = resumePoint(pick);
    const ep = pick.seasons[r.si].eps[r.ei];
    const label = r.resumed ? `Resume ${ep.l || ''}`.trim() : `Play ${ep.l || 'first episode'}`;
    html += `<section class="wrap hero">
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
  if (cont.length) html += row('continue', 'Continue watching', '', cont.map(x => savedCard(x)).join(''));
  if (saved.length) html += row('mylist', 'My list', '', saved.map(x => savedCard(x)).join(''), '#/list');
  html += `<section class="wrap row" aria-labelledby="h-genres"><div class="rowhead"><h2 id="h-genres">Browse by genre</h2></div>
    <div class="chips">${Object.entries(GENRES).filter(([k]) => k !== 'scifi_horror').map(([k, g]) => `<a href="${esc(filterURL({ genre: k }))}">${esc(g[0])}</a>`).join('')}<a href="#/browse">Everything</a></div></section>`;
  for (const r of C4_ROWS) {
    const shows = SHOWS.filter(s => s.row === r.row);
    if (shows.length) html += row(r.row, r.title, C4_NOTE, shows.map(s => showCard(s)).join(''), filterURL({ src: 'ch4', genre: Object.keys(GENRES).find(k => GENRES[k][2] === r.row) }));
  }
  HOME_IA_ROWS.forEach((r, i) => {
    html += row(r.key, r.title, r.note, '<p class="loading">Tuning in…</p>', filterURL(r.f));
    if (i === 2) html += row('elsewhere', 'Watch free elsewhere', 'More free films on other UK services. These open in a new tab.', ELSEWHERE.map(elsewhereCard).join(''));
  });
  main.innerHTML = html;
  for (const r of HOME_IA_ROWS) {
    const shelf = $('#s-' + r.key);
    iaSearch({ ...DEFAULTS, ...r.f }).then(({ docs }) => {
      if (!shelf.isConnected) return;
      shelf.innerHTML = docs.length ? docs.map(d => iaCard(d)).join('') : '<p class="note">Nothing here right now.</p>';
    }).catch(() => { if (shelf.isConnected) shelf.innerHTML = '<p class="err">The Internet Archive didn’t answer. Check your connection, then reload the page.</p>'; });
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
  if (watched(best.p)) {
    const s = sh.seasons[best.si];
    if (best.ei + 1 < s.eps.length) return { si: best.si, ei: best.ei + 1, resumed: false };
    if (best.si + 1 < sh.seasons.length) return { si: best.si + 1, ei: 0, resumed: false };
  }
  return { si: best.si, ei: best.ei, resumed: !watched(best.p) };
}
function posterHTML(img, fallback, alt) {
  return `<img src="${esc(img)}" alt="" data-label="${esc(alt)}"${fallback ? ` data-fallback="${esc(fallback)}"` : ''}>
    <button type="button" class="bigplay" aria-label="Play"><span>${ICON.play}</span></button>`;
}
function setNow(ep, playing) {
  const n = $('#now'); if (!n) return;
  n.innerHTML = `${playing ? 'Now playing: ' : ''}${esc(ep.l ? ep.l + ', ' : '')}${esc(ep.n)}<small>${esc(ep.d ? fmtDur(ep.d) : '')}</small>`;
}
const toStage = () => $('#stage')?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });

function renderShow(id, params) {
  const sh = SHOWS.find(s => s.id === id);
  if (!sh) return renderMissing();
  setTitle(sh.title);
  const r = resumePoint(sh);
  const si = params.has('s') ? Math.min(Math.max(0, parseInt(params.get('s'), 10) || 0), sh.seasons.length - 1) : r.si;
  const ei = params.has('e') ? Math.min(Math.max(0, parseInt(params.get('e'), 10) || 0), sh.seasons[si].eps.length - 1) : (si === r.si ? r.ei : 0);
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
  const state = { si, ei, view: si, playing: false };
  const drawEps = () => {
    const s = sh.seasons[state.view];
    $('#eps').innerHTML = s.eps.map((e, i) => {
      const p = progress['yt:' + e.v];
      return `<li><button type="button" class="ep" data-ep="${i}" aria-current="${state.playing && state.view === state.si && i === state.ei}">
        ${screen(ytImg(e.v, 'mqdefault'), { p: pct(p), alt: e.n })}
        <span><span class="lab">${esc(e.l || 'Episode ' + (i + 1))}</span><span class="nm">${esc(e.n)}</span>
        <span class="du">${esc(fmtDur(e.d))}${watched(p) ? ' <span class="done">Watched</span>' : ''}</span></span></button></li>`;
    }).join('');
  };
  const play = () => {
    const s = sh.seasons[state.si], e = s.eps[state.ei];
    state.playing = true; state.view = state.si;
    main.querySelectorAll('.tabs button').forEach((b, i) => b.setAttribute('aria-selected', i === state.si));
    setNow(e, true); drawEps();
    history.replaceState(null, '', `#/show/${sh.id}?s=${state.si}&e=${state.ei}`);
    const meta = { kind: 'yt', show: sh.id, title: sh.title, sub: [e.l, e.n].filter(Boolean).join(', '), img: ytImg(e.v), href: `#/show/${sh.id}?s=${state.si}&e=${state.ei}&play=1`, d: e.d };
    mountYT($('#stage'), e.v, meta, () => { if (state.ei + 1 < s.eps.length) { state.ei++; play(); } else drawEps(); });
  };
  drawEps(); setNow(ep);
  tmDetail(sh.title, showYear(sh), 'tv');
  $('#stage .bigplay').addEventListener('click', play);
  main.querySelector('.tabs')?.addEventListener('click', e => {
    const b = e.target.closest('[data-season]'); if (!b) return;
    state.view = +b.dataset.season;
    main.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    drawEps();
  });
  $('#eps').addEventListener('click', e => {
    const b = e.target.closest('[data-ep]'); if (!b) return;
    state.si = state.view; state.ei = +b.dataset.ep; play(); toStage();
  });
  if (params.get('play') === '1') play();
}

/* A single YouTube video added by link */
async function renderYT(id, params) {
  if (!okYT(id)) return renderMissing();
  setTitle('YouTube');
  main.innerHTML = `<div class="wrap"><a class="back" href="#/list">‹ My list</a>
    <div class="detail"><div class="stage"><div class="screen" id="stage">${posterHTML(ytImg(id, 'maxresdefault'), ytImg(id), 'YouTube')}</div><p class="nowplaying" id="now"></p></div>
    <div class="side" id="side"><p class="loading">Tuning in…</p></div></div></div>`;
  let info = { title: 'YouTube video', author_name: '' };
  try { info = await getJSON('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id)); } catch (e) { /* keep fallback */ }
  if (!$('#side')) return;
  const title = String(info.title || 'YouTube video');
  setTitle(title);
  const meta = { kind: 'yt', title, sub: info.author_name ? 'From ' + info.author_name : 'YouTube', img: ytImg(id), href: `#/yt/${id}?play=1` };
  $('#side').innerHTML = `<h1></h1><p class="about"></p><div class="acts">${listButton('yt:' + id, { ...meta, href: '#/yt/' + id })}</div>
    <p class="credit">Plays from <a href="https://www.youtube.com/watch?v=${esc(id)}" target="_blank" rel="noopener">YouTube</a>.</p>`;
  $('#side h1').textContent = title;
  $('#side .about').textContent = info.author_name ? 'From ' + info.author_name : '';
  const play = () => { setNow({ n: title }, true); mountYT($('#stage'), id, meta); };
  setNow({ n: title });
  $('#stage .bigplay')?.addEventListener('click', play);
  if (params.get('play') === '1') play();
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
  catch (e) { main.innerHTML = '<div class="wrap"><a class="back" href="#/">‹ All programmes</a><p class="err">The Internet Archive didn’t answer. Check your connection and try again.</p></div>'; return; }
  if (location.hash.split('?')[0] !== '#/ia/' + encodeURIComponent(id)) return;
  const m = meta?.metadata;
  if (!m) return renderMissing();
  const title = String(first(m.title) || id), y = yearOf(m);
  setTitle(title);
  const desc = plain(Array.isArray(m.description) ? m.description.join('\n\n') : (m.description || ''));
  const eps = iaEpisodes(id, meta);
  const restricted = meta.is_dark || m['access-restricted-item'] === 'true' || [].concat(m.collection || []).includes('inlibrary');
  const details = 'https://archive.org/details/' + encodeURIComponent(id);
  const lic = licenceName(m.licenseurl);
  const reviews = (meta.reviews || []).map(r => +r.stars).filter(n => n > 0);
  const avg = reviews.length ? reviews.reduce((a, b) => a + b, 0) / reviews.length : 0;
  const listMeta = { kind: 'ia', title, sub: y, img: iaImg(id), href: '#/ia/' + encodeURIComponent(id) };
  let ei = Math.max(0, eps.findIndex(e => e.file === params.get('f')));
  if (!params.get('f')) {
    let best = -1, at = 0;
    eps.forEach((e, i) => { const p = progress[`ia:${id}/${e.file}`]; if (p && p.at > at) { at = p.at; best = i; } });
    if (best >= 0) ei = best;
  }
  main.innerHTML = `<div class="wrap">
    <a class="back" href="#/">‹ All programmes</a>
    <div class="detail">
      <div class="stage"><div class="screen four" id="stage">${eps.length && !restricted ? posterHTML(iaImg(id), '', title) : `<img src="${esc(iaImg(id))}" alt="" data-label="${esc(title)}">`}</div><p class="nowplaying" id="now"></p></div>
      <div class="side"><h1>${esc(title)}</h1>
        <p class="about">${esc([y, eps.length > 1 ? eps.length + ' parts' : fmtDur(eps[0]?.d), avg ? `★ ${avg.toFixed(1)} from ${reviews.length} ${reviews.length === 1 ? 'review' : 'reviews'}` : ''].filter(Boolean).join(', '))}</p>
        ${desc ? '<p class="desc clip" id="desc"></p><button type="button" class="linkbtn" id="more" hidden>Read more</button>' : ''}
        <div class="acts">${listButton('ia:' + id, listMeta)}</div>
        <p class="credit">From the <a href="${esc(details)}" target="_blank" rel="noopener">Internet Archive</a>${lic ? `. ${esc(lic)}` : ''}.</p>
      </div>
    </div>
    ${eps.length > 1 ? '<section class="row" aria-labelledby="eph"><div class="side"><h2 id="eph">Parts</h2></div><ol class="eps" id="eps"></ol></section>' : ''}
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
  const epInfo = i => ({ l: eps.length > 1 ? `Part ${i + 1}` : '', n: eps.length > 1 ? eps[i].name : title, d: eps[i].d });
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
    state.playing = true; drawEps(); setNow(epInfo(state.ei), true);
    history.replaceState(null, '', `#/ia/${encodeURIComponent(id)}?f=${encodeURIComponent(e.file)}`);
    stage.classList.add('on'); stage.innerHTML = '';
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
  drawEps(); setNow(epInfo(ei));
  tmDetail(title, y, [].concat(m.collection || []).includes('classic_tv') ? 'tv' : 'movie', stage).then(tm => {
    if (tm?.o && !desc && $('.side .acts')) { const d = document.createElement('p'); d.className = 'desc'; d.textContent = tm.o; $('.side .acts').before(d); }
  });
  stage.querySelector('.bigplay')?.addEventListener('click', play);
  $('#eps')?.addEventListener('click', ev => {
    const b = ev.target.closest('[data-ep]'); if (!b) return;
    state.ei = +b.dataset.ep; play(); toStage();
  });
  if (params.get('play') === '1') play();
}

/* Browse: filters across Channel 4 shows and the Internet Archive */
function readFilters(params) {
  const pick = (k, allowed) => { const v = params.get(k); return v != null && allowed.includes(v) ? v : DEFAULTS[k]; };
  return {
    src: pick('src', Object.keys(SOURCES)), type: pick('type', Object.keys(TYPES)),
    genre: pick('genre', ['all', ...Object.keys(GENRES)]), decade: pick('decade', ['all', ...DECADES.map(d => d[0])]),
    len: pick('len', ['all', ...Object.keys(LENGTHS)]), rating: pick('rating', Object.keys(RATINGS)), sort: pick('sort', Object.keys(SORTS)),
  };
}
function select(name, label, options, value) {
  return `<label class="field"><span>${esc(label)}</span><select name="${name}">${Object.entries(options).map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
}
function showMatches(sh, f) {
  if (!(f.src === 'all' || f.src === 'ch4') || !(f.type === 'all' || f.type === 'tv') || isArchiveRating(f.rating)) return false;
  if (f.genre !== 'all' && GENRES[f.genre]?.[2] !== sh.row) return false;
  const d = DECADES.find(x => x[0] === f.decade);
  if (d) { const y = showYear(sh); if (y < d[2] || y > d[3]) return false; }
  if (f.len !== 'all' && !lengthOk(Math.round(showMins(sh)), f.len)) return false;
  return true;
}
let browseToken = 0;
function renderBrowse(params) {
  const f = readFilters(params);
  setTitle('Browse');
  const genreOpts = { all: 'Any genre' }; Object.entries(GENRES).forEach(([k, g]) => { genreOpts[k] = g[0]; });
  const decadeOpts = { all: 'Any decade' }; DECADES.forEach(d => { decadeOpts[d[0]] = d[1]; });
  const lenOpts = { all: 'Any length' }; Object.entries(LENGTHS).forEach(([k, l]) => { lenOpts[k] = l[0]; });
  const typeOpts = {}; Object.entries(TYPES).forEach(([k, t]) => { typeOpts[k] = t[0]; });
  const sortOpts = {}; Object.entries(SORTS).forEach(([k, s]) => { sortOpts[k] = s[0]; });
  main.innerHTML = `<div class="wrap"><div class="pagehead"><h1>Browse</h1><p>Everything Rerun can play, from Channel 4 and the Internet Archive.</p></div>
    <form class="filters" id="filters" aria-label="Filters">
      ${select('genre', 'Genre', genreOpts, f.genre)}${select('type', 'Type', typeOpts, f.type)}${select('decade', 'Decade', decadeOpts, f.decade)}
      ${select('len', 'Length', lenOpts, f.len)}${select('rating', 'Rating', RATINGS, f.rating)}${select('src', 'Source', SOURCES, f.src)}
      ${select('sort', 'Sort by', sortOpts, f.sort)}
      <button type="button" class="linkbtn" id="reset">Clear filters</button>
    </form>
    <p class="count" id="count" aria-live="polite"></p>
    <div class="grid" id="results"></div>
    <p class="morewrap"><button type="button" class="btn quiet" id="loadmore" hidden>Show more</button></p></div>`;
  $('#filters').addEventListener('change', () => {
    const nf = { ...DEFAULTS };
    for (const [k, v] of new FormData($('#filters')).entries()) nf[k] = v;
    history.replaceState(null, '', filterURL(nf));
    loadBrowse(nf);
  });
  $('#reset').addEventListener('click', () => { history.replaceState(null, '', '#/browse'); renderBrowse(new URLSearchParams()); });
  loadBrowse(f);
}
async function loadBrowse(f) {
  const token = ++browseToken;
  const box = $('#results'), count = $('#count'), more = $('#loadmore');
  const minTm = tmdbMin(f.rating);
  more.hidden = true; count.classList.remove('err'); box.innerHTML = '';
  if (minTm && (!tmKey() || tmBad)) {
    count.textContent = '';
    box.innerHTML = `<p class="empty">${tmBad ? 'Your TMDB key isn’t working.' : 'TMDB ratings need your free TMDB key.'} <a href="#/settings">Add it in Settings</a>, or pick an Archive rating instead.</p>`;
    return;
  }
  const notes = [];
  if (isArchiveRating(f.rating) && (f.src === 'all' || f.src === 'ch4')) notes.push('Channel 4 shows have no Archive ratings, so they’re hidden while you filter by Archive rating.');
  if (f.len !== 'all' && f.src !== 'ch4') notes.push('Archive items with no running time listed are hidden while you filter by length.');
  if (minTm) notes.push('Only items Rerun could match on TMDB are shown.');
  let shows = SHOWS.filter(s => showMatches(s, f));
  if (minTm && shows.length) {
    count.textContent = 'Checking ratings…';
    const ms = await Promise.all(shows.map(sh => tmdbMatch(sh.title, showYear(sh), 'tv')));
    if (token !== browseToken) return;
    const kept = shows.map((sh, i) => [sh, ms[i]]).filter(([, m]) => tmUsable(m) && m.r >= minTm);
    shows = kept.map(([sh]) => sh);
    box.innerHTML = shows.map(s => showCard(s)).join('');
    box.querySelectorAll('.card').forEach((c, i) => { c.dataset.tmq = '1'; applyTm(c, kept[i][1]); });
  } else box.innerHTML = shows.map(s => showCard(s)).join('');
  if (f.src === 'ch4') {
    count.textContent = `${shows.length} Channel 4 ${shows.length === 1 ? 'show' : 'shows'}. ${notes.join(' ')}`;
    if (!shows.length) box.innerHTML = '<p class="empty">No Channel 4 shows match. Try fewer filters.</p>';
    return;
  }
  count.textContent = minTm ? 'Checking ratings…' : 'Searching…';
  const clientFilter = f.len !== 'all' || minTm;
  let page = 0, shown = 0, total = 0;
  const step = async () => {
    let added = 0, tries = 0;
    while (tries < 4) {
      page++; tries++;
      let res;
      try { res = await iaSearch(f, { page, rows: 60 }); } catch (e) {
        if (token !== browseToken) return;
        count.textContent = 'The Internet Archive didn’t answer. Check your connection and try again.'; count.classList.add('err'); return;
      }
      if (token !== browseToken) return;
      total = res.total;
      let docs = res.docs.filter(d => lengthOk(runtimeMin(d.runtime), f.len));
      if (minTm) {
        const kindOf = d => ([].concat(d.collection || []).includes('classic_tv') ? 'tv' : 'movie');
        const ms = await Promise.all(docs.map(d => tmdbMatch(String(first(d.title)), yearOf(d), kindOf(d))));
        if (token !== browseToken) return;
        const kept = docs.map((d, i) => [d, ms[i]]).filter(([, m]) => tmUsable(m) && m.r >= minTm);
        docs = kept.map(([d]) => d);
        box.insertAdjacentHTML('beforeend', docs.map(d => iaCard(d, 'card')).join(''));
        [...box.querySelectorAll('.card')].slice(-kept.length || box.children.length).forEach((c, i) => { if (kept[i]) { c.dataset.tmq = '1'; applyTm(c, kept[i][1]); } });
      } else box.insertAdjacentHTML('beforeend', docs.map(d => iaCard(d, 'card')).join(''));
      added += docs.length; shown += docs.length;
      if (!clientFilter || added >= 24 || page * 60 >= total) break;
      if (minTm) count.textContent = `Checking ratings… ${num(shown)} found so far`;
    }
    const parts = [];
    if (shows.length) parts.push(`${shows.length} Channel 4 ${shows.length === 1 ? 'show' : 'shows'}`);
    parts.push(clientFilter ? `${num(shown)} from the Internet Archive so far` : `${num(total)} from the Internet Archive`);
    count.textContent = parts.join(' and ') + '. ' + notes.join(' ');
    if (!shows.length && !shown && page * 60 >= total) box.innerHTML = '<p class="empty">Nothing matches all of those filters. Try removing one.</p>';
    more.hidden = page * 60 >= total;
  };
  more.onclick = () => { more.hidden = true; step(); };
  await step();
}

function renderSearch(q) {
  q = q.trim();
  setTitle(q ? `Search: ${q}` : 'Search');
  $('#q').value = q;
  const ql = q.toLowerCase();
  const shows = ql ? SHOWS.filter(s => s.title.toLowerCase().includes(ql) || s.blurb.toLowerCase().includes(ql)) : [];
  const words = q.replace(/[+\-!(){}\[\]^"~*?:\\/&|]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 8);
  main.innerHTML = `<div class="wrap"><div class="pagehead"><h1>${q ? 'Results for “' + esc(q) + '”' : 'Search'}</h1>
      <p>Channel 4 programmes, plus films and TV from the Internet Archive.</p></div>
    ${shows.length ? `<section class="row"><div class="rowhead"><h2>Channel 4</h2></div><div class="grid">${shows.map(s => showCard(s)).join('')}</div></section>` : ''}
    <section class="row"><div class="rowhead"><h2>From the Internet Archive</h2></div><div class="grid" id="iares"><p class="loading">Searching…</p></div></section></div>`;
  const box = $('#iares');
  if (!words.length) { box.innerHTML = '<p class="note">Type a title, a star or a year in the search box.</p>'; return; }
  iaSearch({ ...DEFAULTS }, { rows: 60, words }).then(({ docs }) => {
    if (!box.isConnected) return;
    box.innerHTML = docs.length ? docs.map(d => iaCard(d, 'card')).join('') : `<p class="note">Nothing on the Internet Archive matches “${esc(q)}”. Try fewer words.</p>`;
  }).catch(() => { if (box.isConnected) box.innerHTML = '<p class="err">The Internet Archive didn’t answer. Check your connection and try again.</p>'; });
}

function renderList() {
  setTitle('My list');
  const saved = Object.values(myList).sort((a, b) => b.at - a.at);
  main.innerHTML = `<div class="wrap"><div class="pagehead"><h1>My list</h1><p>Saved in this browser.</p></div>
    <form class="addyt" id="addyt"><label for="ytlink">Add a film or video from YouTube</label>
      <div><input id="ytlink" type="url" inputmode="url" placeholder="Paste a YouTube link" autocomplete="off"><button class="btn play" type="submit">Add</button></div>
      <p class="note" id="ytmsg">Only add videos posted by the people who own them, such as a studio’s or broadcaster’s official channel.</p></form>
    ${saved.length ? `<div class="grid">${saved.map(x => savedCard(x)).join('')}</div>`
      : '<p class="empty">Nothing saved yet. Open any programme or film and choose “Add to my list”.</p>'}</div>`;
  $('#addyt').addEventListener('submit', async e => {
    e.preventDefault();
    const raw = $('#ytlink').value.trim(), msg = $('#ytmsg');
    const m = raw.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/);
    const id = m ? m[1] : (okYT(raw) ? raw : '');
    if (!id) { msg.textContent = 'That doesn’t look like a YouTube video link. Copy the link from the Share button on YouTube and try again.'; msg.className = 'err'; return; }
    msg.textContent = 'Checking the video…'; msg.className = 'note';
    try {
      const info = await getJSON('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
      myList['yt:' + id] = { kind: 'yt', title: String(info.title || 'YouTube video'), sub: info.author_name ? 'From ' + info.author_name : 'YouTube', img: ytImg(id), href: '#/yt/' + id, at: Date.now() };
      store.set('list', myList);
      renderList();
    } catch (err) {
      msg.textContent = 'That video can’t be played on other websites, or it doesn’t exist. You can still watch it on YouTube.'; msg.className = 'err';
    }
  });
}
function renderSettings() {
  setTitle('Settings');
  const has = !!tmKey();
  main.innerHTML = `<div class="wrap"><div class="pagehead"><h1>Settings</h1><p>Saved in this browser only. Set them up on each device you use.</p></div>
    <section class="box" aria-labelledby="tmh">
      <h2 id="tmh">Ratings and pictures from TMDB</h2>
      <p>With a free TMDB key, Rerun shows TMDB ratings, film stills and summaries, and lets you filter Browse by TMDB rating.</p>
      <ol class="steps">
        <li>Sign up for a free account at <a href="https://www.themoviedb.org/signup" target="_blank" rel="noopener">themoviedb.org</a>.</li>
        <li>Go to <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">Settings → API</a> and request a Developer key for personal, non-commercial use.</li>
        <li>Copy the long code labelled <strong>API Read Access Token</strong> and paste it below.</li>
      </ol>
      <form id="tmform" autocomplete="off">
        <label for="tmkey">Your TMDB key</label>
        <div class="row2"><input id="tmkey" type="password" spellcheck="false" autocapitalize="off" placeholder="${has ? 'A key is saved. Paste a new one to replace it' : 'Paste your API Read Access Token'}">
        <button class="btn play" type="submit">Save and test</button>${has ? '<button class="btn quiet" type="button" id="tmremove">Remove key</button>' : ''}</div>
        <p class="note" id="tmmsg">${has ? (tmBad ? 'Your saved key isn’t working. Paste a new one.' : 'A key is saved in this browser.') : 'No key saved yet.'}</p>
      </form>
    </section>
    <section class="box credits" aria-labelledby="crh">
      <h2 id="crh">Credits</h2>
      <p><img src="tmdb-logo.svg" alt="TMDB" class="tmdblogo"></p>
      <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      <p>Films and old TV come from the Internet Archive. Channel 4 programmes play from their official YouTube channels.</p>
    </section></div>`;
  $('#tmform').addEventListener('submit', async e => {
    e.preventDefault();
    const key = $('#tmkey').value.trim(), msg = $('#tmmsg');
    if (!key) { msg.textContent = 'Paste your key first.'; msg.className = 'err'; return; }
    msg.textContent = 'Testing the key…'; msg.className = 'note';
    try {
      await tmGet('/configuration', {}, key);
      store.set('tmdbKey', key); tmBad = false; tmCache = {}; store.set('tmdb', {});
      $('#tmkey').value = '';
      msg.textContent = 'That works. TMDB ratings will now appear across Rerun.'; msg.className = 'ok';
    } catch (err) {
      msg.textContent = err.message === 'badkey' ? 'TMDB didn’t accept that key. Check you copied the whole API Read Access Token.' : 'Couldn’t reach TMDB. Check your connection and try again.';
      msg.className = 'err';
    }
  });
  $('#tmremove')?.addEventListener('click', () => { store.set('tmdbKey', ''); tmBad = false; renderSettings(); $('#tmmsg').textContent = 'Key removed from this browser.'; });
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
  document.querySelectorAll('[data-nav]').forEach(a => {
    const on = (a.dataset.nav === 'home' && !page) || a.dataset.nav === page;
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  if (page !== 'search') $('#q').value = '';
  if (page === 'show') renderShow(parts[1], params);
  else if (page === 'ia') renderIA(parts[1], params);
  else if (page === 'yt') renderYT(parts[1], params);
  else if (page === 'browse') renderBrowse(params);
  else if (page === 'search') renderSearch(parts.slice(1).join('/'));
  else if (page === 'list') renderList();
  else if (page === 'settings') renderSettings();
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
    shelf?.scrollBy({ left: +s.dataset.scroll * shelf.clientWidth * 0.85, behavior: reduceMotion() ? 'auto' : 'smooth' });
    return;
  }
  const l = e.target.closest('[data-list]');
  if (l) toggleList(l);
});
window.addEventListener('pagehide', () => { if (current?.video) current.video.dispatchEvent(new Event('pause')); });
route();
})();

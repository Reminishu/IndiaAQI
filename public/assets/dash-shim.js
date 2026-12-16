// A small stand-in for the Claude dashboard runtime, so the same page code runs as a plain website.
// It loads the data files (and the live feed from this site's server function, when it has one),
// computes the page's derived values, and redraws the page when data, width or colour scheme change.
(function () {
  'use strict';
  var STATIC = { trends: 'data/city_trends.json', history: 'data/history_monthly.json', qol: 'data/qol.json' };
  var SNAPSHOT = { live: 'data/live_cities.json', stations: 'data/live_stations.json' };
  var LIVE_URL = 'api/live';
  var CHECK_MS = 10 * 60 * 1000;   // how often an open page asks for new data (answered from the CDN cache)
  var lastBuilt = null;
  var LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  var DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

  var store = {}, calcs = {}, calcCache = {}, gen = 0, draws = new Map(), listeners = [];
  var dark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : { matches: false };

  function rowsOf(j) { return Array.isArray(j) ? j : (j && Array.isArray(j.rows) ? j.rows : []); }
  function safe(fn) { try { fn(); } catch (e) { console.error(e); } }

  var dash = {
    get colors() { return dark.matches ? DARK : LIGHT; },
    data: function (id) {
      var c = calcs[id];
      if (c) {
        var ins = c.inputs.map(function (i) { return dash.data(i); });
        if (ins.some(function (d) { return d.status === 'error'; })) return { status: 'error', data: null, message: 'An input failed to load.' };
        if (ins.some(function (d) { return d.status !== 'ok'; })) return { status: 'loading', data: null };
        if (!calcCache[id] || calcCache[id].gen !== gen) {
          try { calcCache[id] = { gen: gen, value: c.fn.apply(null, ins.map(function (d) { return d.data; })) }; }
          catch (e) { console.error('calc ' + id, e); return { status: 'error', data: null, message: e.message }; }
        }
        return { status: 'ok', data: calcCache[id].value };
      }
      return store[id] || { status: 'loading', data: [] };
    },
    calc: function (id, spec) { calcs[id] = spec; },
    loader: function () {},
    onData: function (fn) { listeners.push(fn); safe(fn); },
    draw: function (name, fn) { if (fn) draws.set(name, fn); run(name); },
    refresh: function () {}, params: function () { return {}; }, setParams: function () {}, resetParams: function () {}, setLink: function () {},
  };
  window.dash = dash;

  function run(name) {
    var fn = draws.get(name); if (!fn) return;
    document.querySelectorAll('[data-draw="' + CSS.escape(name) + '"]').forEach(function (el) {
      try { fn(el); } catch (e) { console.error('draw ' + name, e); }
    });
  }
  function redrawAll() { gen++; draws.forEach(function (_, n) { run(n); }); listeners.forEach(safe); }

  function getJson(url) {
    return fetch(url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function setStatus(text) {
    var el = document.getElementById('site-status');
    if (el) el.textContent = text;
  }
  function ist(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(d) + ' IST';
  }

  function loadStatic() {
    return Promise.all(Object.keys(STATIC).map(function (id) {
      return getJson(STATIC[id]).then(function (j) { store[id] = { status: 'ok', data: rowsOf(j) }; },
        function () { store[id] = { status: 'error', data: [], message: 'Could not load ' + STATIC[id] }; });
    })).then(redrawAll);
  }

  function loadSnapshot() {
    return Promise.all([getJson(SNAPSHOT.live), getJson(SNAPSHOT.stations)]).then(function (r) {
      store.live = { status: 'ok', data: rowsOf(r[0]) };
      store.stations = { status: 'ok', data: rowsOf(r[1]) };
      var built = (r[0].meta || []).filter(function (m) { return m.label === 'Built at'; })[0];
      setStatus('Showing a saved snapshot' + (built ? ' built ' + ist(built.value) : '') +
        '. This copy of the site has no live server function, so it does not update by itself.');
    }, function () {
      store.live = { status: 'error', data: [] }; store.stations = { status: 'error', data: [] };
      setStatus('Live data could not be loaded.');
    });
  }

  function loadLive() {
    return getJson(LIVE_URL).then(function (j) {
      if (!j || !Array.isArray(j.cities) || !Array.isArray(j.stations)) throw new Error('bad answer');
      var changed = j.built_at !== lastBuilt;
      lastBuilt = j.built_at;
      store.live = { status: 'ok', data: j.cities };
      store.stations = { status: 'ok', data: j.stations };
      setStatus('Live from CPCB: figures for ' + (j.data_hour ? ist(j.data_hour) : 'the latest hour') +
        ', fetched ' + ist(j.built_at) + '. New figures load by themselves' + (j.next_refresh_at ? ' from about ' + ist(j.next_refresh_at) : '') + '.');
      return changed;
    }).catch(function () {
      if (!store.live || store.live.status !== 'ok') return loadSnapshot().then(function () { return true; });
      return false;
    }).then(function (changed) { if (changed) redrawAll(); });
  }

  var lastW = 0, t = null;
  window.addEventListener('resize', function () {
    if (Math.abs(window.innerWidth - lastW) < 8) return;
    clearTimeout(t); t = setTimeout(function () { lastW = window.innerWidth; redrawAll(); }, 150);
  });
  if (dark.addEventListener) dark.addEventListener('change', redrawAll);

  document.addEventListener('DOMContentLoaded', function () {
    lastW = window.innerWidth;
    loadStatic(); loadLive();
    setInterval(loadLive, CHECK_MS);
    // Also check when someone comes back to a tab that was in the background.
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') loadLive(); });
  });
})();

;(function () {
(function () {
  const L = window.LV = {};
  L.scale = 'india';
  L.f = () => (L.scale === 'india' ? 'india_aqi' : 'us_aqi');
  L.label = () => (L.scale === 'india' ? 'India AQI' : 'US AQI');
  L.cats = {
    india: [['Good', 50, '#2e9e4f'], ['Satisfactory', 100, '#8dc63f'], ['Moderate', 200, '#e3b81b'], ['Poor', 300, '#f08c1e'], ['Very poor', 400, '#e03a2f'], ['Severe', 1e9, '#8e1b1b']],
    us: [['Good', 50, '#2e9e4f'], ['Moderate', 100, '#e3b81b'], ['Unhealthy for sensitive groups', 150, '#f08c1e'], ['Unhealthy', 200, '#e03a2f'], ['Very unhealthy', 300, '#7b3f98'], ['Hazardous', 1e9, '#7e0023']],
  };
  L.cat = (v, scale) => { const cs = L.cats[scale || L.scale]; return cs.find((c) => v <= c[1]) || cs[cs.length - 1]; };
  L.badLine = () => (L.scale === 'india' ? 200 : 150);
  L.badWord = () => (L.scale === 'india' ? 'Poor or worse' : 'Unhealthy or worse');
  L.trendColor = { Improving: 'var(--color-ok)', Worsening: 'var(--color-bad)', Steady: 'var(--cds-chart-muted)' };
  L.catColor = (c) => (c === 'Million+' ? dash.colors[0] : dash.colors[1 % dash.colors.length]);
  L.focus = ['Delhi', 'Gurgaon', 'Noida', 'Guwahati', 'Bangalore', 'North Lakhimpur'];
  L.n0 = d3.format('.0f'); L.n1 = d3.format('.1f');
  L.sgn = (v) => (v > 0 ? '+' : v < 0 ? '-' : '') + L.n0(Math.abs(v));
  L.enc = (s) => String(s).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D').replace(/,/g, '%2C');
  L.where = (r) => 'city=' + L.enc(r.city) + '&state=' + L.enc(r.state);
  L.ist = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(d) + ' IST';
  };
  L.state = (el, ids) => {
    const ds = ids.map((id) => dash.data(id));
    el.classList.toggle('dash-skeleton', ds.some((d) => d.status === 'loading'));
    if (ds.some((d) => d.status === 'error')) return 'error';
    return ds.every((d) => d.status === 'ok') ? 'ok' : 'wait';
  };
  L.msg = (el, st) => {
    if (st === 'error') { const p = document.createElement('p'); p.className = 'lv-msg'; p.textContent = "This part couldn't load its data."; el.replaceChildren(p); }
    else el.replaceChildren('—');
  };
  L.mark = (tag, text, src, field, where) => {
    const e = document.createElement(tag);
    e.dataset.source = src; e.dataset.field = field;
    if (where === 0) e.dataset.row = '0'; else if (where) e.dataset.where = where;
    e.textContent = text; return e;
  };
  L.chip = (v, scale) => {
    const c = L.cat(v, scale); const s = document.createElement('span'); s.className = 'lv-chip';
    const i = document.createElement('i'); i.style.background = c[2]; s.append(i, c[0]); return s;
  };
  L.tip = (box) => { const t = document.createElement('div'); t.className = 'lv-tip'; t.hidden = true; box.append(t); return t; };
  L.placeTip = (tip, box, x, y) => {
    tip.hidden = false;
    const bw = box.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight, bh = box.clientHeight;
    let left = x + 14; if (left + tw > bw) left = x - tw - 14; if (left < 0) left = Math.max(0, bw - tw);
    let top = y - th / 2; top = Math.max(0, Math.min(top, bh - th));
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
  };
  L.tipRows = (tip, head, lines) => {
    const h = document.createElement('div'); h.className = 'lv-tip-h'; h.textContent = head;
    tip.replaceChildren(h, ...lines.map((t) => { const d = document.createElement('div'); if (Array.isArray(t)) { d.className = 'm'; d.textContent = t[0]; } else d.textContent = t; return d; }));
  };
  L.live = () => dash.data('live').data.filter((r) => r[L.f()] != null);
  L.sel = null;
  L.redraw = () => ['lede', 'updated', 'tiles', 'kpi-bad-k', 'kpi-bad', 'kpi-bad-s', 'kpi-worst', 'kpi-worst-s', 'kpi-best', 'kpi-best-s', 'map-legend', 'map', 'top-dirty', 'top-clean', 'all-body'].forEach((n) => dash.draw(n));
})();
})();

;(function () {
dash.calc('now', {
  title: 'Live cities by AQI category',
  description: 'How many cities report a live AQI, and how many of them are in each band on the India and US scales.',
  inputs: ['live'],
  fn: (live) => {
    const ind = live.filter((r) => r.india_aqi != null), us = live.filter((r) => r.us_aqi != null);
    const pct = (n, d) => (d ? Math.round(1000 * n / d) / 10 : null);
    const indBad = ind.filter((r) => r.india_aqi > 200).length, indOk = ind.filter((r) => r.india_aqi <= 100).length;
    const usBad = us.filter((r) => r.us_aqi > 150).length, usOk = us.filter((r) => r.us_aqi <= 100).length;
    return [{
      cities_monitored: live.length, cities_reporting: ind.length,
      india_poor_or_worse: indBad, india_poor_or_worse_pct: pct(indBad, ind.length),
      india_good_or_satisfactory: indOk, india_good_or_satisfactory_pct: pct(indOk, ind.length),
      us_unhealthy_or_worse: usBad, us_unhealthy_or_worse_pct: pct(usBad, us.length),
      us_good_or_moderate: usOk, us_good_or_moderate_pct: pct(usOk, us.length),
    }];
  },
});
dash.calc('trend_summary', {
  title: 'Cities getting cleaner or dirtier',
  description: 'Counts of cities whose yearly average India AQI fell or rose by 10% or more between Dec 2023–Nov 2024 and Dec 2025–Nov 2026.',
  inputs: ['trends'],
  fn: (trends) => {
    const t = trends.filter((r) => r.full_period && r.change_pct != null);
    return [{
      cities: t.length,
      improving: t.filter((r) => r.trend === 'Improving').length,
      worsening: t.filter((r) => r.trend === 'Worsening').length,
      steady: t.filter((r) => r.trend === 'Steady').length,
    }];
  },
});
dash.calc('air_life', {
  title: 'Ease of living against air quality',
  description: "Ease of Living Index 2020 cities matched to their CPCB city, with 3-year air quality and the live reading. Combined score is the average of the city's percentile on ease of living and on clean air among these cities.",
  inputs: ['qol', 'trends', 'live'],
  fn: (qol, trends, live) => {
    const key = (s, c) => s + '|' + c;
    const T = new Map(trends.map((t) => [key(t.state, t.city), t]));
    const N = new Map(live.map((t) => [key(t.state, t.city), t]));
    const rows = [];
    qol.forEach((q) => {
      if (!q.cpcb_city) return;
      const t = T.get(key(q.cpcb_state, q.cpcb_city));
      if (!t || !t.full_period) return;
      const n = N.get(key(q.cpcb_state, q.cpcb_city));
      rows.push({ eol_city: q.eol_city, cpcb_city: q.cpcb_city, cpcb_state: q.cpcb_state, category: q.category,
        eol_score: +q.eol_score, eol_rank: +q.eol_rank, quality_of_life: +q.quality_of_life,
        avg_india_aqi: +t.avg_india_aqi, trend: t.trend, change_pct: t.change_pct,
        live_india_aqi: n && n.india_aqi != null ? +n.india_aqi : null, focus: t.focus || null });
    });
    const m = rows.length - 1 || 1;
    rows.forEach((r) => {
      r.eol_percentile = Math.round(100 * rows.filter((x) => x.eol_score < r.eol_score).length / m);
      r.clean_air_percentile = Math.round(100 * rows.filter((x) => x.avg_india_aqi > r.avg_india_aqi).length / m);
      r.combined_score = Math.round((r.eol_percentile + r.clean_air_percentile) / 2);
    });
    rows.sort((a, b) => b.combined_score - a.combined_score || b.eol_score - a.eol_score);
    rows.forEach((r, i) => { r.combined_rank = i + 1; });
    return rows;
  },
});
})();

;(function () {
document.querySelectorAll('.lv-toggle button').forEach((b) => {
  b.addEventListener('click', () => {
    window.LV.scale = b.dataset.scale;
    document.querySelectorAll('.lv-toggle button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    window.LV.redraw();
  });
});
document.querySelectorAll('.lv-sw[data-trend]').forEach((s) => { s.style.background = window.LV.trendColor[s.dataset.trend]; });
document.querySelectorAll('.lv-sw[data-cat]').forEach((s) => { s.style.background = window.LV.catColor(s.dataset.cat); });
document.querySelectorAll('#all-q, #all-state, #all-sort').forEach((c) => c.addEventListener(c.tagName === 'INPUT' ? 'input' : 'change', () => dash.draw('all-body')));
(function () {
  const L = window.LV;
  const add = () => {
    const inp = document.getElementById('hist-add'); if (!inp) return;
    const t = dash.data('trends'); if (t.status !== 'ok') return;
    const q = inp.value.trim().toLowerCase(); if (!q) return;
    const r = t.data.find((x) => (x.city + ', ' + x.state).toLowerCase() === q) || t.data.find((x) => x.city.toLowerCase() === q);
    if (!r || !L.sel) return;
    if (!L.sel.some((s) => s.city === r.city && s.state === r.state) && L.sel.length < 8) {
      const used = new Set(L.sel.map((s) => s.ci));
      let ci = 0; while (used.has(ci)) ci++;
      L.sel.push({ city: r.city, state: r.state, name: r.focus || r.city, ci });
    }
    inp.value = '';
    dash.draw('hist-chips'); dash.draw('hist');
  };
  const btn = document.getElementById('hist-add-btn'); if (btn) btn.addEventListener('click', add);
  const inp = document.getElementById('hist-add'); if (inp) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
})();
})();

;(function () {
(function () {
  const L = window.LV;
  const b = (t) => { const e = document.createElement('b'); e.textContent = t; return e; };
  const ext = (rows, f, hi) => rows.reduce((a, r) => (hi ? r[f] > a[f] : r[f] < a[f]) ? r : a, rows[0]);

  dash.draw('lede', (el) => {
    const st = L.state(el, ['live', 'now']); if (st !== 'ok') return L.msg(el, st);
    const rows = L.live(), f = L.f(), n = dash.data('now').data[0];
    if (!rows.length || !n) return L.msg(el, 'wait');
    const worst = ext(rows, f, true), best = ext(rows, f, false), delhi = rows.find((r) => r.focus === 'Delhi');
    const badK = L.scale === 'india' ? 'india_poor_or_worse' : 'us_unhealthy_or_worse';
    const parts = ['Right now ', L.mark('b', L.n0(n[badK]), 'now', badK, 0), ' of ', L.mark('span', L.n0(n.cities_reporting), 'now', 'cities_reporting', 0),
      ` reporting cities have air that is ${L.badWord().toLowerCase()} on the ${L.label()} scale. The most polluted is `, b(worst.city), ' (',
      L.mark('span', L.n0(worst[f]), 'live', f, L.where(worst)), ') and the cleanest ', b(best.city), ' (', L.mark('span', L.n0(best[f]), 'live', f, L.where(best)), ').'];
    if (delhi && delhi !== worst) parts.push(' Delhi is at ', L.mark('b', L.n0(delhi[f]), 'live', f, L.where(delhi)), ', ', L.cat(delhi[f])[0].toLowerCase(), '.');
    el.replaceChildren(...parts);
  });

  dash.draw('updated', (el) => {
    const st = L.state(el, ['live', 'now']); if (st !== 'ok') return L.msg(el, st);
    const rows = dash.data('live').data, n = dash.data('now').data[0];
    const last = rows.map((r) => r.last_update).filter(Boolean).sort().pop();
    el.replaceChildren('CPCB live data as of ', last ? L.ist(last) : 'unknown time', ' · ', L.mark('span', L.n0(n.cities_reporting), 'now', 'cities_reporting', 0), ' of ',
      L.mark('span', L.n0(n.cities_monitored), 'now', 'cities_monitored', 0), ' monitored cities reporting');
  });

  dash.draw('tiles', (el) => {
    const st = L.state(el, ['live', 'trends']); if (st !== 'ok') return L.msg(el, st);
    const live = dash.data('live').data, tr = dash.data('trends').data, f = L.f();
    const tiles = L.focus.map((name) => {
      const r = live.find((x) => x.focus === name), t = tr.find((x) => x.focus === name);
      const d = document.createElement('div'); d.className = 'lv-tile';
      const h = document.createElement('div'); h.className = 'lv-tile-name'; h.textContent = name;
      d.append(h);
      if (name === 'North Lakhimpur') { const v = document.createElement('div'); v.className = 'lv-tile-via'; v.textContent = 'via the Sivasagar monitor, ~60 km away'; d.append(v); }
      if (r && r[f] != null) {
        const big = L.mark('div', L.n0(r[f]), 'live', f, L.where(r)); big.className = 'lv-big';
        const pm = document.createElement('div'); pm.className = 'lv-small';
        pm.append(L.label(), ' · PM2.5 ', L.mark('span', L.n0(r.pm25), 'live', 'pm25', L.where(r)), ' µg/m³ · ', r.predominant ? 'main pollutant ' + r.predominant : '');
        const mc = document.createElement('div'); mc.className = 'lv-small';
        if (r.monitor_score != null) mc.append('Monitor confidence ', L.mark('span', L.n0(r.monitor_score), 'live', 'monitor_score', L.where(r)), ` · ${r.stations_live} of ${r.stations} monitors reporting`);
        d.append(big, L.chip(r[f]), pm, mc);
      } else {
        const big = document.createElement('div'); big.className = 'lv-big'; big.textContent = '—';
        const no = document.createElement('div'); no.className = 'lv-small'; no.textContent = 'No live reading right now';
        d.append(big, no);
      }
      if (t) {
        const a = document.createElement('div'); a.className = 'lv-small';
        a.append('3-yr avg India AQI ', L.mark('span', L.n0(t.avg_india_aqi), 'trends', 'avg_india_aqi', L.where(t)));
        if (t.change_pct != null) a.append(' · ', t.trend === 'Improving' ? 'getting cleaner' : t.trend === 'Worsening' ? 'getting dirtier' : 'steady', ' (', L.mark('span', L.sgn(t.change_pct) + '%', 'trends', 'change_pct', L.where(t)), ')');
        const m = document.createElement('div'); m.className = 'lv-small';
        if (t.best_month) m.textContent = `Usually best in ${t.best_month}, worst in ${t.worst_month}`;
        d.append(a, m);
      }
      return d;
    });
    el.replaceChildren(...tiles);
  });

  dash.draw('kpi-reporting', (el) => {
    const st = L.state(el, ['now']); if (st !== 'ok') return L.msg(el, st);
    el.replaceChildren(L.mark('span', L.n0(dash.data('now').data[0].cities_reporting), 'now', 'cities_reporting', 0));
  });
  dash.draw('kpi-reporting-s', (el) => {
    const d = dash.data('now'); if (d.status !== 'ok') return el.replaceChildren('—');
    el.replaceChildren('of ', L.mark('span', L.n0(d.data[0].cities_monitored), 'now', 'cities_monitored', 0), ' cities with a CPCB monitor');
  });
  dash.draw('kpi-bad-k', (el) => { el.replaceChildren(`Cities ${L.badWord().toLowerCase()} now (${L.label()})`); });
  dash.draw('kpi-bad', (el) => {
    const st = L.state(el, ['now']); if (st !== 'ok') return L.msg(el, st);
    const k = L.scale === 'india' ? 'india_poor_or_worse' : 'us_unhealthy_or_worse';
    el.replaceChildren(L.mark('span', L.n0(dash.data('now').data[0][k]), 'now', k, 0));
  });
  dash.draw('kpi-bad-s', (el) => {
    const d = dash.data('now'); if (d.status !== 'ok') return el.replaceChildren('—');
    const r = d.data[0], k = L.scale === 'india' ? 'india_poor_or_worse_pct' : 'us_unhealthy_or_worse_pct';
    const g = L.scale === 'india' ? 'india_good_or_satisfactory' : 'us_good_or_moderate';
    el.replaceChildren(L.mark('span', L.n1(r[k]) + '%', 'now', k, 0), ' of reporting cities; ', L.mark('span', L.n0(r[g]), 'now', g, 0),
      L.scale === 'india' ? ' are Good or Satisfactory' : ' are Good or Moderate');
  });
  const kx = (hi, sub) => (el) => {
    const st = L.state(el, ['live']); if (st !== 'ok') return L.msg(el, st);
    const rows = L.live(), f = L.f(); if (!rows.length) return L.msg(el, 'wait');
    const r = ext(rows, f, hi);
    if (sub) el.replaceChildren(r.city + ', ' + r.state + ' · ' + L.cat(r[f])[0]);
    else el.replaceChildren(L.mark('span', L.n0(r[f]), 'live', f, L.where(r)));
  };
  dash.draw('kpi-worst', kx(true, false)); dash.draw('kpi-worst-s', kx(true, true));
  dash.draw('kpi-best', kx(false, false)); dash.draw('kpi-best-s', kx(false, true));

  dash.draw('map-legend', (el) => {
    el.replaceChildren(...L.cats[L.scale].map(([name, , col]) => {
      const li = document.createElement('li'); const s = document.createElement('span'); s.className = 'lv-sw'; s.style.background = col;
      li.append(s, name); return li;
    }));
  });

  dash.draw('map', (el) => {
    const st = L.state(el, ['live']); if (st !== 'ok') return L.msg(el, st);
    el.replaceChildren();
    const f = L.f(), rows = L.live().filter((r) => r.lat != null && r.lon != null).sort((a, c) => a[f] - c[f]);
    if (!rows.length) return L.msg(el, 'wait');
    const W = Math.max(260, el.clientWidth || 500), H = Math.round(Math.min(W * 1.08, 640));
    const proj = d3.geoMercator().fitExtent([[14, 14], [W - 14, H - 14]], { type: 'MultiPoint', coordinates: rows.map((r) => [r.lon, r.lat]) });
    const pts = rows.map((r) => { const [x, y] = proj([r.lon, r.lat]); return { r, x, y }; });
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
      .attr('role', 'img').attr('aria-label', `Dot map of ${rows.length} Indian cities placed by location and coloured by live ${L.label()} category.`);
    const rad = W < 420 ? 3.6 : 5;
    svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (p) => p.x).attr('cy', (p) => p.y).attr('r', rad)
      .style('fill', (p) => L.cat(p.r[f])[2]).style('stroke', 'var(--color-panel)').style('stroke-width', 1);
    const foc = pts.filter((p) => p.r.focus);
    svg.append('g').selectAll('circle').data(foc).join('circle').attr('cx', (p) => p.x).attr('cy', (p) => p.y).attr('r', rad + 3)
      .style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.5);
    const placed = [];
    foc.sort((a, c) => a.y - c.y).forEach((p) => {
      let ty = p.y + 4; const left = p.x > W * 0.6;
      placed.forEach((q) => { if (Math.abs(q.x - p.x) < 90 && Math.abs(q.y - ty) < 13) ty = q.y + 13; });
      placed.push({ x: p.x, y: ty });
      svg.append('text').attr('class', 'lab').attr('x', p.x + (left ? -(rad + 6) : rad + 6)).attr('y', ty).attr('text-anchor', left ? 'end' : 'start').text(p.r.focus);
    });
    const ring = svg.append('circle').attr('r', rad + 4).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 2).style('display', 'none');
    const tip = L.tip(el);
    const del = d3.Delaunay.from(pts, (p) => p.x, (p) => p.y);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [mx, my] = d3.pointer(ev); const p = pts[del.find(mx, my)];
        if (!p || Math.hypot(p.x - mx, p.y - my) > 24) { ring.style('display', 'none'); tip.hidden = true; return; }
        ring.style('display', null).attr('cx', p.x).attr('cy', p.y);
        const r = p.r;
        L.tipRows(tip, r.city + ', ' + r.state + (r.focus && r.focus !== r.city ? ` (${r.focus})` : ''), [
          `${L.label()} ${L.n0(r[f])} · ${L.cat(r[f])[0]}`,
          [`PM2.5 ${L.n0(r.pm25)} µg/m³ · main pollutant ${r.predominant || '—'}`],
          [`${r.stations_live} of ${r.stations} monitors reporting · ${L.ist(r.last_update)}`]]);
        L.placeTip(tip, el, p.x, p.y);
      })
      .on('pointerleave', () => { ring.style('display', 'none'); tip.hidden = true; });
  });

  const bars = (hi) => (el) => {
    const st = L.state(el, ['live']); if (st !== 'ok') return L.msg(el, st);
    const f = L.f(), rows = L.live().sort((a, c) => (hi ? c[f] - a[f] : a[f] - c[f])).slice(0, 10);
    if (!rows.length) return L.msg(el, 'wait');
    const max = d3.max(L.live(), (r) => r[f]) || 1;
    el.replaceChildren(...rows.map((r) => {
      const row = document.createElement('div'); row.className = 'lv-brow';
      const n = document.createElement('div'); n.className = 'n'; const em = document.createElement('em'); em.textContent = ' ' + r.state;
      n.append(r.city, em); n.title = r.city + ', ' + r.state;
      const t = document.createElement('div'); t.className = 't'; const bar = document.createElement('b');
      bar.style.width = Math.max(1, 100 * r[f] / max) + '%'; bar.style.background = L.cat(r[f])[2]; t.append(bar);
      row.append(n, t, L.mark('span', L.n0(r[f]), 'live', f, L.where(r)));
      return row;
    }));
  };
  dash.draw('top-dirty', bars(true));
  dash.draw('top-clean', bars(false));
})();
})();

;(function () {
(function () {
  const L = window.LV;
  dash.draw('trend-note', (el) => {
    const st = L.state(el, ['trend_summary']); if (st !== 'ok') return L.msg(el, st);
    const s = dash.data('trend_summary').data[0]; if (!s) return L.msg(el, 'wait');
    const m = (k) => L.mark('b', L.n0(s[k]), 'trend_summary', k, 0);
    el.replaceChildren('Of ', m('cities'), ' cities with three full years of data, ', m('improving'), ' got cleaner (yearly average India AQI down 10% or more from Dec 2023 – Nov 2024 to Dec 2025 – Nov 2026), ',
      m('worsening'), ' got dirtier, and ', m('steady'), ' stayed within 10%.');
  });

  dash.draw('trend-scatter', (el) => {
    const st = L.state(el, ['trends']); if (st !== 'ok') return L.msg(el, st);
    el.replaceChildren();
    const rows = dash.data('trends').data.filter((r) => r.full_period && r.change_pct != null && r.avg_india_aqi != null);
    if (!rows.length) return L.msg(el, 'wait');
    const W = Math.max(280, el.clientWidth || 600), H = Math.round(Math.max(300, Math.min(460, W * 0.55)));
    const m = { t: 16, r: 16, b: 40, l: 46 };
    const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => +r.avg_india_aqi) * 1.05]).nice().range([m.l, W - m.r]);
    const ext = d3.extent(rows, (r) => +r.change_pct);
    const y = d3.scaleLinear().domain([Math.min(-20, ext[0]), Math.max(20, ext[1])]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
      .attr('role', 'img').attr('aria-label', `Scatter of ${rows.length} cities: 3-year average India AQI against the change between the first and latest year.`);
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('y', y(10)).attr('height', y(-10) - y(10)).style('fill', 'var(--cds-chart-grid)').style('opacity', 0.5);
    svg.append('g').attr('class', 'lv-axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(W - m.l - m.r)).tickFormat((v) => (v > 0 ? '+' : '') + v + '%')).call((g) => g.select('.domain').remove());
    svg.append('g').attr('class', 'lv-axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(W < 500 ? 5 : 8).tickSizeOuter(0));
    svg.append('text').attr('x', W - m.r).attr('y', H - 6).attr('text-anchor', 'end').text('3-year average India AQI →');
    svg.append('text').attr('x', m.l + 4).attr('y', y(Math.max(20, ext[1])) + 12).text('Dirtier ↑');
    svg.append('text').attr('x', m.l + 4).attr('y', y(Math.min(-20, ext[0])) - 6).text('Cleaner ↓');
    const pts = rows.map((r) => ({ r, x: x(+r.avg_india_aqi), y: y(+r.change_pct) }));
    svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (p) => p.x).attr('cy', (p) => p.y).attr('r', 4.5)
      .style('fill', (p) => L.trendColor[p.r.trend] || 'var(--cds-chart-muted)').style('stroke', 'var(--color-panel)').style('stroke-width', 1).style('opacity', 0.9);
    const placed = [];
    pts.filter((p) => p.r.focus).sort((a, c) => a.y - c.y).forEach((p) => {
      svg.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', 7.5).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.5);
      const right = p.x < W * 0.7; let ty = p.y + 4;
      placed.forEach((o) => { if (Math.abs(o.x - p.x) < 90 && Math.abs(o.y - ty) < 13) ty = o.y + 13; });
      placed.push({ x: p.x, y: ty });
      svg.append('text').attr('class', 'lab').attr('x', p.x + (right ? 10 : -10)).attr('y', ty).attr('text-anchor', right ? 'start' : 'end').text(p.r.focus);
    });
    const tip = L.tip(el), del = d3.Delaunay.from(pts, (p) => p.x, (p) => p.y);
    const ring = svg.append('circle').attr('r', 7.5).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 2).style('display', 'none');
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [mx, my] = d3.pointer(ev); const p = pts[del.find(mx, my)];
        if (!p || Math.hypot(p.x - mx, p.y - my) > 24) { ring.style('display', 'none'); tip.hidden = true; return; }
        ring.style('display', null).attr('cx', p.x).attr('cy', p.y);
        const r = p.r;
        L.tipRows(tip, r.city + ', ' + r.state + (r.focus && r.focus !== r.city ? ` (${r.focus})` : ''), [
          `3-yr avg India AQI ${L.n0(r.avg_india_aqi)}`,
          `Yearly avg ${L.n0(r.y1_india_aqi)} → ${L.n0(r.y2_india_aqi)} → ${L.n0(r.y3_india_aqi)} (${L.sgn(r.change_pct)}%)`,
          [r.best_month ? `Usually best in ${r.best_month}, worst in ${r.worst_month}` : '']]);
        L.placeTip(tip, el, p.x, p.y);
      })
      .on('pointerleave', () => { ring.style('display', 'none'); tip.hidden = true; });
  });

  dash.draw('city-options', (el) => {
    const t = dash.data('trends');
    el.replaceChildren(...(t.status === 'ok' ? t.data.slice().sort((a, c) => a.city.localeCompare(c.city)) : []).map((r) => { const o = document.createElement('option'); o.value = r.city + ', ' + r.state; return o; }));
  });

  const initSel = () => {
    if (L.sel) return;
    const t = dash.data('trends'); if (t.status !== 'ok') return;
    L.sel = L.focus.map((nm, i) => { const r = t.data.find((x) => x.focus === nm); return r ? { city: r.city, state: r.state, name: nm, ci: i } : null; }).filter(Boolean);
  };
  const col = (s) => dash.colors[s.ci % dash.colors.length];

  dash.draw('hist-chips', (el) => {
    initSel(); if (!L.sel) return el.replaceChildren();
    el.replaceChildren(...L.sel.map((s) => {
      const c = document.createElement('span'); c.className = 'lv-pick';
      const i = document.createElement('i'); i.style.background = col(s);
      const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove ' + s.name);
      x.addEventListener('click', () => { L.sel = L.sel.filter((o) => o !== s); dash.draw('hist-chips'); dash.draw('hist'); });
      c.append(i, s.name + (s.name !== s.city ? ` (${s.city})` : ''), x); return c;
    }));
  });

  dash.draw('hist', (el) => {
    const st = L.state(el, ['history', 'trends']); if (st !== 'ok') return L.msg(el, st);
    initSel(); el.replaceChildren();
    const pm = d3.utcParse('%Y-%m'), rows = dash.data('history').data;
    const S = (L.sel || []).map((s) => ({ s, pts: rows.filter((r) => r.city === s.city && r.state === s.state).map((r) => ({ d: pm(r.month), v: +r.india_aqi })).sort((a, c) => a.d - c.d) }));
    const all = S.flatMap((x) => x.pts);
    if (!all.length) { const p = document.createElement('p'); p.className = 'lv-msg'; p.textContent = 'Add a city above to draw its history.'; return el.replaceChildren(p); }
    const W = Math.max(280, el.clientWidth || 600), H = Math.round(Math.max(280, Math.min(420, W * 0.48)));
    const m = { t: 12, r: 14, b: 28, l: 40 };
    const x = d3.scaleUtc().domain([pm('2023-12'), pm('2026-11')]).range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain([0, d3.max(all, (p) => p.v) * 1.06]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
      .attr('role', 'img').attr('aria-label', `Monthly average India AQI, Dec 2023 to Nov 2026, for ${S.map((x) => x.s.name).join(', ')}.`);
    svg.append('g').attr('class', 'lv-axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.l - m.r))).call((g) => g.select('.domain').remove());
    svg.append('g').attr('class', 'lv-axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(d3.utcMonth.every(W < 560 ? 6 : 3)).tickFormat(d3.utcFormat("%b '%y")).tickSizeOuter(0));
    [50, 100, 200, 300, 400].forEach((t) => { if (t < y.domain()[1]) svg.append('line').attr('class', 'lv-ref').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(t)).attr('y2', y(t)); });
    const line = d3.line().defined((p) => p.v != null).x((p) => x(p.d)).y((p) => y(p.v));
    S.forEach((o) => {
      // Break the line where a month is missing.
      const seg = []; let prev = null;
      o.pts.forEach((p) => { if (prev && d3.utcMonth.count(prev.d, p.d) > 1) seg.push({ d: p.d, v: null }); seg.push(p); prev = p; });
      svg.append('path').attr('class', 'lv-line').attr('d', line(seg)).style('stroke', col(o.s));
    });
    const months = d3.utcMonth.range(pm('2023-12'), d3.utcMonth.offset(pm('2026-11'), 1));
    const cross = svg.append('line').attr('class', 'lv-cross').attr('y1', m.t).attr('y2', H - m.b).style('display', 'none');
    const tip = L.tip(el);
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [px] = d3.pointer(ev); const d = x.invert(px);
        const md = months[d3.leastIndex(months, (mm) => Math.abs(mm - d))];
        cross.style('display', null).attr('x1', x(md)).attr('x2', x(md));
        const items = S.map((o) => ({ o, p: o.pts.find((p) => +p.d === +md) })).filter((z) => z.p).sort((a, c) => c.p.v - a.p.v);
        const h = document.createElement('div'); h.className = 'lv-tip-h'; h.textContent = d3.utcFormat('%B %Y')(md) + ' · India AQI';
        tip.replaceChildren(h, ...items.map(({ o, p }) => {
          const r = document.createElement('div'); r.className = 'lv-tip-r';
          const i = document.createElement('i'); i.style.background = col(o.s);
          const n = document.createElement('span'); n.textContent = o.s.name;
          const v = document.createElement('b'); v.textContent = L.n0(p.v);
          r.append(i, n, v); return r;
        }));
        if (!items.length) { const e = document.createElement('div'); e.className = 'm'; e.textContent = 'No data this month'; tip.append(e); }
        const [, py] = d3.pointer(ev, el);
        L.placeTip(tip, el, x(md), py);
      })
      .on('pointerleave', () => { cross.style('display', 'none'); tip.hidden = true; });
  });
})();

(function () {
  const L = window.LV;
  const b = (t) => { const e = document.createElement('b'); e.textContent = t; return e; };
  const w = (r) => 'eol_city=' + L.enc(r.eol_city);

  dash.draw('life-note', (el) => {
    const st = L.state(el, ['air_life']); if (st !== 'ok') return L.msg(el, st);
    const rows = dash.data('air_life').data; if (!rows.length) return L.msg(el, 'wait');
    const top = rows.slice(0, 3), eolTop = rows.reduce((a, r) => (r.eol_score > a.eol_score ? r : a), rows[0]);
    const cleanRank = rows.slice().sort((a, c) => a.avg_india_aqi - c.avg_india_aqi).indexOf(eolTop) + 1;
    const parts = ['Taking ease of living and clean air together, the best of ', String(rows.length), ' cities are '];
    top.forEach((r, i) => { parts.push(i ? (i === top.length - 1 ? ' and ' : ', ') : '', b(r.eol_city), ' (', L.mark('span', L.n0(r.combined_score), 'air_life', 'combined_score', w(r)), ')'); });
    parts.push('. ', b(eolTop.eol_city), ' has the highest Ease of Living score (', L.mark('span', L.n1(eolTop.eol_score), 'air_life', 'eol_score', w(eolTop)),
      `) but ranks ${cleanRank} of ${rows.length} on clean air.`);
    const delhi = rows.find((r) => r.eol_city === 'Delhi');
    if (delhi) {
      const eolRank = rows.slice().sort((a, c) => c.eol_score - a.eol_score).indexOf(delhi) + 1;
      const airRank = rows.slice().sort((a, c) => a.avg_india_aqi - c.avg_india_aqi).indexOf(delhi) + 1;
      parts.push(` Delhi is ${eolRank} of ${rows.length} on ease of living and ${airRank} on clean air.`);
    }
    el.replaceChildren(...parts);
  });

  dash.draw('life-scatter', (el) => {
    const st = L.state(el, ['air_life']); if (st !== 'ok') return L.msg(el, st);
    el.replaceChildren();
    const rows = dash.data('air_life').data; if (!rows.length) return L.msg(el, 'wait');
    const W = Math.max(280, el.clientWidth || 600), H = Math.round(Math.max(320, Math.min(500, W * 0.62)));
    const m = { t: 22, r: 16, b: 40, l: 46 };
    const x = d3.scaleLinear().domain(d3.extent(rows, (r) => r.eol_score)).nice().range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain([d3.max(rows, (r) => r.avg_india_aqi) * 1.04, 0]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
      .attr('role', 'img').attr('aria-label', `Scatter of ${rows.length} cities: Ease of Living Index 2020 score against 3-year average India AQI, cleaner air higher up.`);
    svg.append('g').attr('class', 'lv-axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(W - m.l - m.r))).call((g) => g.select('.domain').remove());
    svg.append('g').attr('class', 'lv-axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(W < 500 ? 5 : 8).tickSizeOuter(0));
    svg.append('text').attr('x', W - m.r).attr('y', H - 6).attr('text-anchor', 'end').text('Ease of Living score (2020) →');
    svg.append('text').attr('x', m.l).attr('y', 12).text('↑ Cleaner air (3-yr avg India AQI)');
    const mx = d3.median(rows, (r) => r.eol_score), my = d3.median(rows, (r) => r.avg_india_aqi);
    svg.append('line').attr('class', 'lv-ref').attr('x1', x(mx)).attr('x2', x(mx)).attr('y1', m.t).attr('y2', H - m.b);
    svg.append('line').attr('class', 'lv-ref').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(my)).attr('y2', y(my));
    const q = (tx, ty, anchor, t) => svg.append('text').attr('x', tx).attr('y', ty).attr('text-anchor', anchor).style('font-weight', 'var(--cds-font-weight-medium)').text(t);
    q(W - m.r - 4, m.t + 14, 'end', 'Easier living, cleaner air');
    q(W - m.r - 4, H - m.b - 8, 'end', 'Easier living, dirtier air');
    if (W >= 520) { q(m.l + 6, m.t + 14, 'start', 'Harder living, cleaner air'); q(m.l + 6, H - m.b - 8, 'start', 'Harder living, dirtier air'); }
    const pts = rows.map((r) => ({ r, x: x(r.eol_score), y: y(r.avg_india_aqi) }));
    svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (p) => p.x).attr('cy', (p) => p.y).attr('r', 5)
      .style('fill', (p) => L.catColor(p.r.category)).style('stroke', 'var(--color-panel)').style('stroke-width', 1.5);
    const lab = pts.filter((p) => p.r.combined_rank <= 3 || p.r.focus || p.r.eol_rank === 1);
    const placed = [];
    lab.sort((a, c) => a.y - c.y).forEach((p) => {
      const right = p.x < W * 0.72; let ty = p.y + 4;
      placed.forEach((o) => { if (Math.abs(o.x - p.x) < 100 && Math.abs(o.y - ty) < 13) ty = o.y + 13; });
      placed.push({ x: p.x, y: ty });
      svg.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', 8).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.2);
      svg.append('text').attr('class', 'lab').attr('x', p.x + (right ? 11 : -11)).attr('y', ty).attr('text-anchor', right ? 'start' : 'end').text(p.r.eol_city);
    });
    const tip = L.tip(el), del = d3.Delaunay.from(pts, (p) => p.x, (p) => p.y);
    const ring = svg.append('circle').attr('r', 8).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 2).style('display', 'none');
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [px, py] = d3.pointer(ev); const p = pts[del.find(px, py)];
        if (!p || Math.hypot(p.x - px, p.y - py) > 24) { ring.style('display', 'none'); tip.hidden = true; return; }
        ring.style('display', null).attr('cx', p.x).attr('cy', p.y);
        const r = p.r;
        L.tipRows(tip, r.eol_city + (r.cpcb_city !== r.eol_city ? ` (CPCB: ${r.cpcb_city})` : ''), [
          `Ease of Living ${L.n1(r.eol_score)} (rank ${r.eol_rank}, ${r.category})`,
          `3-yr avg India AQI ${L.n0(r.avg_india_aqi)} · ${r.trend.toLowerCase()}`,
          [`Combined score ${r.combined_score} · rank ${r.combined_rank} of ${rows.length}`]]);
        L.placeTip(tip, el, p.x, p.y);
      })
      .on('pointerleave', () => { ring.style('display', 'none'); tip.hidden = true; });
  });

  dash.draw('life-body', (el) => {
    const d = dash.data('air_life'); if (d.status !== 'ok') return el.replaceChildren();
    el.replaceChildren(...d.data.map((r) => {
      const tr = document.createElement('tr'); if (r.focus) tr.className = 'focus';
      const td = (cls, ...c) => { const t = document.createElement('td'); if (cls) t.className = cls; t.append(...c); tr.append(t); };
      td(null, String(r.combined_rank)); td('l', r.eol_city); td('l', r.category === 'Million+' ? 'Million+' : 'Under 1 million');
      td(null, String(r.combined_score)); td(null, L.n1(r.eol_score)); td(null, L.n1(r.quality_of_life)); td(null, L.n0(r.avg_india_aqi));
      td('l', r.trend + (r.change_pct != null ? ` (${L.sgn(r.change_pct)}%)` : ''));
      td(null, r.live_india_aqi == null ? '—' : L.n0(r.live_india_aqi));
      return tr;
    }));
  });

  dash.draw('state-options', (sel) => {
    const d = dash.data('live'); const cur = sel.value;
    const states = d.status === 'ok' ? [...new Set(d.data.map((r) => r.state))].sort() : [];
    sel.replaceChildren(new Option('All states', ''), ...states.map((s) => new Option(s, s)));
    sel.value = states.includes(cur) ? cur : '';
  });

  dash.draw('all-body', (el) => {
    const st = L.state(el, ['live', 'trends']); if (st !== 'ok') return el.replaceChildren();
    const T = new Map(dash.data('trends').data.map((t) => [t.state + '|' + t.city, t]));
    const q = ((document.getElementById('all-q') || {}).value || '').trim().toLowerCase();
    const stF = (document.getElementById('all-state') || {}).value || '';
    const sort = (document.getElementById('all-sort') || {}).value || 'live-desc';
    const f = L.f();
    let rows = dash.data('live').data.filter((r) => (!q || r.city.toLowerCase().includes(q)) && (!stF || r.state === stF))
      .map((r) => ({ r, t: T.get(r.state + '|' + r.city) }));
    const v = (x, k) => (x == null || x[k] == null ? null : +x[k]);
    const cmp = {
      'live-desc': (a, c) => (v(c.r, f) ?? -1) - (v(a.r, f) ?? -1),
      'live-asc': (a, c) => (v(a.r, f) ?? 1e9) - (v(c.r, f) ?? 1e9),
      'avg-desc': (a, c) => (v(c.t, 'avg_india_aqi') ?? -1) - (v(a.t, 'avg_india_aqi') ?? -1),
      'change-asc': (a, c) => (v(a.t, 'change_pct') ?? 1e9) - (v(c.t, 'change_pct') ?? 1e9),
      name: (a, c) => a.r.city.localeCompare(c.r.city),
    }[sort];
    rows.sort(cmp);
    el.replaceChildren(...rows.map(({ r, t }) => {
      const tr = document.createElement('tr'); tr.dataset.key = L.enc(r.city) + ',' + L.enc(r.state); if (r.focus) tr.className = 'focus';
      const td = (cls, ...c) => { const e = document.createElement('td'); if (cls) e.className = cls; e.append(...c); tr.append(e); };
      td('l', r.city + (r.focus && r.focus !== r.city ? ` (${r.focus})` : '')); td('l', r.state);
      td(null, r.india_aqi == null ? '—' : L.n0(r.india_aqi)); td('l', r.india_aqi == null ? '' : L.chip(r.india_aqi, 'india'));
      td(null, r.us_aqi == null ? '—' : L.n0(r.us_aqi)); td('l', r.us_aqi == null ? '' : L.chip(r.us_aqi, 'us'));
      td('l', r.predominant || ''); td(null, r.pm25 == null ? '—' : L.n0(r.pm25)); td(null, String(r.stations_live)); td(null, r.monitor_score == null ? '—' : String(r.monitor_score));
      td(t ? null : 'muted', t && t.avg_india_aqi != null ? L.n0(t.avg_india_aqi) : '—');
      td(null, t && t.change_pct != null ? L.sgn(t.change_pct) : '—');
      td('l', t ? t.trend : 'No history');
      return tr;
    }));
  });
})();
})();

;(function () {
dash.calc('monitor_summary', {
  title: 'Monitors by confidence grade',
  description: 'How many CPCB monitors there are, how many reported an AQI in the last 24 hours, and how many fall in each confidence grade.',
  inputs: ['stations'],
  fn: (stations) => {
    const n = (g) => stations.filter((s) => s.grade === g).length;
    const rep = stations.filter((s) => s.grade !== 'Not reporting').map((s) => s.score).sort((a, b) => a - b);
    const mid = rep.length ? (rep.length % 2 ? rep[(rep.length - 1) / 2] : (rep[rep.length / 2 - 1] + rep[rep.length / 2]) / 2) : null;
    return [{ monitors: stations.length, reporting: rep.length, high: n('High'), good: n('Good'), fair: n('Fair'), low: n('Low'),
      not_reporting: n('Not reporting'), median_score: mid }];
  },
});

(function () {
  const L = window.LV;
  L.grades = ['High', 'Good', 'Fair', 'Low', 'Not reporting'];
  L.gradeColor = { High: '#1b7f5b', Good: '#7cbf8e', Fair: '#e0a526', Low: '#d0473a', 'Not reporting': '#9aa0a6' };
  L.gradeChip = (g) => { const s = document.createElement('span'); s.className = 'lv-chip'; const i = document.createElement('i'); i.style.background = L.gradeColor[g] || '#9aa0a6'; s.append(i, g); return s; };
  document.querySelectorAll('.lv-sw[data-grade]').forEach((s) => { s.style.background = L.gradeColor[s.dataset.grade]; });
  const fmt = (v, d) => (v == null ? '—' : d ? L.n1(v) : L.n0(v));

  dash.draw('mon-note', (el) => {
    const st = L.state(el, ['monitor_summary']); if (st !== 'ok') return L.msg(el, st);
    const s = dash.data('monitor_summary').data[0]; if (!s) return L.msg(el, 'wait');
    const m = (k, t) => L.mark('b', t == null ? L.n0(s[k]) : t, 'monitor_summary', k, 0);
    el.replaceChildren('Of ', m('monitors'), ' government monitors, ', m('reporting'), ' reported an AQI in the last 24 hours. ',
      m('high'), ' score High (85 or more), ', m('good'), ' Good, ', m('fair'), ' Fair and ', m('low'), ' Low; ', m('not_reporting'),
      " aren't reporting. The typical reporting monitor scores ", m('median_score'), '.');
  });

  dash.draw('mon-map', (el) => {
    const st = L.state(el, ['stations']); if (st !== 'ok') return L.msg(el, st);
    el.replaceChildren();
    const order = { 'Not reporting': 0, High: 1, Good: 2, Fair: 3, Low: 4 };
    const rows = dash.data('stations').data.filter((r) => r.lat != null && r.lon != null).sort((a, c) => order[a.grade] - order[c.grade]);
    if (!rows.length) return L.msg(el, 'wait');
    const W = Math.max(260, el.clientWidth || 500), H = Math.round(Math.min(W * 1.08, 640));
    const proj = d3.geoMercator().fitExtent([[14, 14], [W - 14, H - 14]], { type: 'MultiPoint', coordinates: rows.map((r) => [r.lon, r.lat]) });
    const pts = rows.map((r) => { const [x, y] = proj([r.lon, r.lat]); return { r, x, y }; });
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
      .attr('role', 'img').attr('aria-label', `Dot map of ${rows.length} CPCB monitors coloured by data-confidence grade.`);
    const rad = W < 420 ? 3 : 4;
    svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (p) => p.x).attr('cy', (p) => p.y).attr('r', rad)
      .style('fill', (p) => L.gradeColor[p.r.grade]).style('stroke', 'var(--color-panel)').style('stroke-width', 1);
    const ring = svg.append('circle').attr('r', rad + 4).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 2).style('display', 'none');
    const tip = L.tip(el), del = d3.Delaunay.from(pts, (p) => p.x, (p) => p.y);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [mx, my] = d3.pointer(ev); const p = pts[del.find(mx, my)];
        if (!p || Math.hypot(p.x - mx, p.y - my) > 20) { ring.style('display', 'none'); tip.hidden = true; return; }
        ring.style('display', null).attr('cx', p.x).attr('cy', p.y);
        const r = p.r;
        const lines = [`Confidence ${r.score} · ${r.grade}`];
        if (r.india_aqi != null) lines.push(`India AQI ${L.n0(r.india_aqi)} · PM2.5 ${fmt(r.pm25)} µg/m³` + (r.neighbour_median_pm25 != null ? ` (nearby ${fmt(r.neighbour_median_pm25)})` : ''));
        if (r.humidity_24h != null) lines.push([`Last 24 h: humidity ${L.n0(r.humidity_24h)}%, rain ${L.n1(r.rain_24h_mm)} mm, wind ${L.n0(r.wind_24h_kmh)} km/h`]);
        if (r.issues) lines.push([r.issues]);
        L.tipRows(tip, `${r.station}`, lines);
        L.placeTip(tip, el, p.x, p.y);
      })
      .on('pointerleave', () => { ring.style('display', 'none'); tip.hidden = true; });
  });

  dash.draw('mon-body', (el) => {
    const st = L.state(el, ['stations']); if (st !== 'ok') return el.replaceChildren();
    const q = ((document.getElementById('mon-q') || {}).value || '').trim().toLowerCase();
    const g = (document.getElementById('mon-grade') || {}).value || '';
    const sort = (document.getElementById('mon-sort') || {}).value || 'score-asc';
    const rows = dash.data('stations').data
      .filter((r) => (!q || (r.station + ' ' + r.city + ' ' + r.state).toLowerCase().includes(q)) && (!g || r.grade === g));
    const cmp = { 'score-asc': (a, c) => a.score - c.score, 'score-desc': (a, c) => c.score - a.score,
      city: (a, c) => a.city.localeCompare(c.city) || a.station.localeCompare(c.station), aqi: (a, c) => (c.india_aqi ?? -1) - (a.india_aqi ?? -1) }[sort];
    rows.sort(cmp);
    el.replaceChildren(...rows.map((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.site_id; if (r.focus) tr.className = 'focus';
      const td = (cls, ...c) => { const e = document.createElement('td'); if (cls) e.className = cls; e.append(...c); tr.append(e); };
      td('l', r.station); td('l', r.city); td('l', r.state);
      td(null, String(r.score)); td('l', L.gradeChip(r.grade));
      td(null, fmt(r.s_reporting)); td(null, fmt(r.s_consistency)); td(null, fmt(r.s_neighbours)); td(null, fmt(r.s_conditions));
      td(null, fmt(r.india_aqi)); td(null, fmt(r.pm25)); td(null, r.neighbour_median_pm25 == null ? '—' : `${fmt(r.neighbour_median_pm25)} (${r.neighbours})`);
      td(null, `${r.pollutants_reported}/7`); td(null, fmt(r.humidity_24h)); td(null, fmt(r.rain_24h_mm, 1)); td(null, fmt(r.wind_24h_kmh));
      const iss = document.createElement('span'); iss.textContent = r.issues || '—'; td('l wrap', iss);
      return tr;
    }));
  });

  document.querySelectorAll('#mon-q, #mon-grade, #mon-sort').forEach((c) => c.addEventListener(c.tagName === 'INPUT' ? 'input' : 'change', () => dash.draw('mon-body')));
})();
})();

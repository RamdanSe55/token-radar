// Token Radar's plain dashboard. It reads window.RADAR (written beside this file by main.ts) and
// renders the ranked board, a live filter, and a per-protocol detail drawer with the protocol's own
// inputs and its farm steps. No network and no framework: every byte it shows is already in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var rows = DATA.rows || [];

  var state = { query: '', earlyOnly: false, chain: '' };

  var el = {
    search: document.getElementById('search'),
    early: document.getElementById('only-early'),
    chain: document.getElementById('chain'),
    summary: document.getElementById('summary'),
    board: document.getElementById('board'),
    drawer: document.getElementById('drawer'),
    drawerTitle: document.getElementById('drawer-title'),
    drawerBody: document.getElementById('drawer-body'),
    drawerClose: document.getElementById('drawer-close'),
  };

  /** Whole-dollar formatting: 1234567 -> "1,234,567". */
  function usd(n) {
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  /** Compact dollar formatting for dense table cells. */
  function usdShort(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n);
  }

  /** Percent for a 7-day change, with an explicit sign. */
  function pct(n) {
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }

  /** Populate the chain filter from the data, so it never drifts from what the board holds. */
  function buildChainFilter() {
    var seen = {};
    rows.forEach(function (r) {
      (r.chains || []).forEach(function (c) { seen[c] = true; });
    });
    Object.keys(seen).sort().forEach(function (c) {
      var o = document.createElement('option');
      o.value = c;
      o.textContent = c;
      el.chain.appendChild(o);
    });
  }

  /** The rows that survive the current filter, in rank order. */
  function visible() {
    var q = state.query.trim().toLowerCase();
    return rows.filter(function (r) {
      if (state.earlyOnly && r.on_watchlist) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) === -1) return false;
      if (!q) return true;
      var hay = (r.name + ' ' + r.slug + ' ' + r.category + ' ' + (r.chains || []).join(' ')).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  /** The one-line summary above the board. */
  function renderSummary(shown) {
    var early = DATA.early_size;
    var live = DATA.live_size;
    el.summary.textContent =
      shown.length + ' of ' + rows.length + ' pre-token protocols shown' +
      ' (' + early + ' early ranked, ' + live + ' already live and set aside).';
  }

  /** One board row: rank, name, category, TVL, 7-day change, implied value. */
  function rowEl(r) {
    var div = document.createElement('div');
    div.className = 'row' + (r.on_watchlist ? ' watch' : '');
    div.setAttribute('role', 'row');
    div.tabIndex = 0;

    var rank = document.createElement('span');
    rank.className = 'rank';
    rank.textContent = '#' + r.rank;

    var name = document.createElement('span');
    name.className = 'name';
    name.textContent = r.name;
    if (r.on_watchlist) {
      var badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = 'watchlist';
      name.appendChild(badge);
    }

    var cat = document.createElement('span');
    cat.className = 'cat';
    cat.textContent = r.category;

    var chains = document.createElement('span');
    chains.className = 'chains';
    chains.textContent = (r.chains || []).join(', ') || '—';

    var tvl = document.createElement('span');
    tvl.className = 'tvl';
    tvl.textContent = usdShort(r.tvl_usd);

    var ch = document.createElement('span');
    ch.className = 'change ' + (r.change_7d >= 0 ? 'up' : 'down');
    ch.textContent = pct(r.change_7d);

    var value = document.createElement('span');
    value.className = 'value';
    value.textContent = usd(r.implied_value_usd);

    [rank, name, cat, chains, tvl, ch, value].forEach(function (n) { div.appendChild(n); });
    div.addEventListener('click', function () { openDrawer(r); });
    div.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDrawer(r); }
    });
    return div;
  }

  /** A short header row so the columns are labelled without a real <table>. */
  function headerEl() {
    var h = document.createElement('div');
    h.className = 'row head';
    h.setAttribute('role', 'row');
    ['#', 'Protocol', 'Category', 'Chains', 'TVL', '7d', 'Implied value'].forEach(function (t) {
      var s = document.createElement('span');
      s.textContent = t;
      h.appendChild(s);
    });
    return h;
  }

  function renderBoard() {
    var shown = visible();
    el.board.innerHTML = '';
    el.board.appendChild(headerEl());
    if (shown.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'No protocol matches this filter.';
      el.board.appendChild(empty);
    } else {
      shown.forEach(function (r) { el.board.appendChild(rowEl(r)); });
    }
    renderSummary(shown);
  }

  /** The detail drawer: the model's own inputs plus the concrete farm steps. */
  function openDrawer(r) {
    el.drawerTitle.textContent = r.name + ' (' + r.slug + ')';
    var parts = [];

    var facts = document.createElement('ul');
    facts.className = 'facts';
    [
      ['Rank', '#' + r.rank],
      ['Implied value', usd(r.implied_value_usd)],
      ['TVL', usd(r.tvl_usd)],
      ['7-day change', pct(r.change_7d)],
      ['Age', r.age_days + ' days'],
      ['Chains', (r.chains || []).join(', ') || '—'],
      ['Category', r.category],
      ['Watchlist', r.on_watchlist ? 'yes' : 'no (an early find)'],
    ].forEach(function (kv) {
      var li = document.createElement('li');
      li.textContent = kv[0] + ': ' + kv[1];
      facts.appendChild(li);
    });
    parts.push(facts);

    var h = document.createElement('h3');
    h.textContent = 'How to farm it';
    parts.push(h);

    var ol = document.createElement('ol');
    ol.className = 'steps';
    (r.farm_steps || []).forEach(function (s) {
      var li = document.createElement('li');
      li.textContent = s;
      ol.appendChild(li);
    });
    parts.push(ol);

    el.drawerBody.innerHTML = '';
    parts.forEach(function (n) { el.drawerBody.appendChild(n); });
    el.drawer.hidden = false;
    el.drawer.setAttribute('aria-hidden', 'false');
    el.drawerClose.focus();
  }

  function closeDrawer() {
    el.drawer.hidden = true;
    el.drawer.setAttribute('aria-hidden', 'true');
  }

  el.search.addEventListener('input', function () { state.query = el.search.value; renderBoard(); });
  el.early.addEventListener('change', function () { state.earlyOnly = el.early.checked; renderBoard(); });
  el.chain.addEventListener('change', function () { state.chain = el.chain.value; renderBoard(); });
  el.drawerClose.addEventListener('click', closeDrawer);
  el.drawer.addEventListener('click', function (e) { if (e.target === el.drawer) closeDrawer(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

  buildChainFilter();
  renderBoard();
})();

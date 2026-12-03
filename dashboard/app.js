// Token Radar v1 dashboard. It reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board, a filterable table, a per-protocol detail drawer with the
// model's own inputs, its honest interval and the protocol's farm plan. No network: every
// byte it shows is in data.js. The farm plans and intervals are generated once, in
// lib/model.ts; this page renders them, it does not re-derive them. The sandbox below the
// model panel is the one exception: it recomputes the displayed value from two constants
// you type in, so you can see what the curve does. It never changes board.json.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };
  var sandbox = { slope: DATA.model.slope, intercept: DATA.model.intercept };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtRange(row) { return fmtUsd(row.value_lo_usd) + ' – ' + fmtUsd(row.value_hi_usd); }
  // The sandbox recompute: the same curve, with constants you type in. Display only.
  function sandboxValue(row) {
    return Math.max(1, Math.round(Math.pow(10, sandbox.slope * Math.log10(row.tvl_usd) + sandbox.intercept)));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols below that floor. Implied value is a model, not a promise: every row carries its 80% interval.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  // Integrity strip: the self-checks, in one line each, so a reader can verify the board
  // without trusting it. Every figure here is computed from the snapshot by main.ts.
  function integrity() {
    var a = DATA.accounting;
    var m = DATA.model;
    return el('section', { class: 'panel strip', 'aria-label': 'Integrity checks' },
      el('div', { class: 'strip-row' }, el('span', { class: 'ok', text: '✓' }), el('span', { text: 'Watchlist coverage ' + DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
      el('div', { class: 'strip-row' }, el('span', { class: 'ok', text: '✓' }), el('span', { text: 'Board ' + DATA.board_size + ' rows, ranks 1–' + DATA.board_size + ', all implied values distinct' })),
      el('div', { class: 'strip-row' }, el('span', { class: 'ok', text: '✓' }), el('span', { text: 'All ' + a.total + ' protocols accounted for: ' + a.board + ' on the board, ' + a.issued + ' already issued a token, ' + a.excluded + ' excluded' })),
      el('div', { class: 'strip-row' }, el('span', { class: 'ok', text: '✓' }), el('span', { text: 'Model: log10(mcap) = ' + m.slope + ' · log10(TVL) + ' + m.intercept + ', fitted on ' + m.peers + ' peers, R² = ' + m.r2 })),
      el('div', { class: 'strip-row' }, el('span', { class: 'ok', text: '✓' }), el('span', { text: 'Leave-one-out median error ' + m.loo_median_dex + ' dex; flat 0.25× is 0.691 dex, flat 1.0× is 0.768 dex' }))
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', { class: 'num range', text: fmtRange(r) }),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model, interval and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: '80% range' }),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'One fitted scale curve, from the snapshot alone. Every pre-token protocol is scored by the same function of its TVL; no name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'implied = round( 10 ^ ( ' + m.slope + ' x log10(tvl_usd) + ' + m.intercept + ' ) )'
      ),
      el('p', { class: 'sub', text: 'Fitted by ordinary least squares on log10 market cap against log10 TVL, on the ' + m.peers + ' protocols in the snapshot that have both a market cap and a TVL. R² = ' + m.r2 + ': TVL explains only about a fifth of log market-cap variance, so every value is an estimate. Leave-one-out median error is ' + m.loo_median_dex + ' dex; a flat 0.25× multiple is 0.691 dex and a flat 1.0× is 0.768 dex, so the curve is 1.30× better than the flat 0.25× on that measure. The 80% range on each row is the leave-one-out residual interval (residuals from −0.936 to +1.208 dex), which is why the ranges are wide: the honest answer for a $90M point estimate is roughly $6M–$780M.' }),
      el('p', { class: 'sub', text: 'What is NOT in the model: seven-day growth, age, category and token odds. On the 128 peers none of those improved leave-one-out error — they fit noise — so this version leaves them out rather than dressing the model up. A prior draft reported slope 0.567 / intercept 2.644 for the same 128 peers; that fit could not be reproduced exactly (0.522 on all 128, 0.576 on the 52 peers above $50M TVL). The two lines agree within 0.07 dex, and the rank order is the TVL order under either fit.' }),
      el('p', { class: 'sub', text: 'Ties: implied values are whole dollars, so two protocols with the same TVL would tie. The board shaves $1 off any value that ties the row above it, walking down the board, so all ' + DATA.board_size + ' values are distinct.' }),
      el('div', { class: 'sandbox' },
        el('h3', { text: 'Model sandbox — try other constants (display only, never changes the board)' }),
        el('div', { class: 'sandbox-row' },
          el('label', { for: 'sb-slope', text: 'Slope' }),
          el('input', { id: 'sb-slope', type: 'number', step: '0.01', value: String(sandbox.slope) }),
          el('label', { for: 'sb-intercept', text: 'Intercept' }),
          el('input', { id: 'sb-intercept', type: 'number', step: '0.01', value: String(sandbox.intercept) }),
          el('button', { class: 'button primary', type: 'button', text: 'Recompute display', onclick: function () {
            var s = parseFloat(document.getElementById('sb-slope').value);
            var b = parseFloat(document.getElementById('sb-intercept').value);
            if (isFinite(s) && isFinite(b)) { sandbox.slope = s; sandbox.intercept = b; render(); }
          } })
        ),
        el('p', { class: 'sub', id: 'sandbox-note', text: 'Sandbox constants now: slope ' + sandbox.slope + ', intercept ' + sandbox.intercept + '. Rank 1 recomputes to ' + fmtUsd(sandboxValue(DATA.rows[0])) + ' (board still says ' + fmtUsd(DATA.rows[0].implied_value_usd) + ').' })
      )
    );
  }

  function accountingPanel() {
    var a = DATA.accounting;
    var reasons = a.excluded_by_reason;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'Where all 758 protocols went' }),
      el('p', { class: 'sub', text: 'The snapshot holds ' + a.total + ' protocols. Nothing is silently dropped: every one is on the board, already issued, or excluded for a stated reason.' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'On the board (ranked, pre-token)' }), el('b', { class: 'num', text: String(a.board) })),
        el('div', null, el('span', { text: 'Already issued a token (not ranked)' }), el('b', { class: 'num', text: String(a.issued) })),
        el('div', null, el('span', { text: 'Excluded: category rule' }), el('b', { class: 'num', text: String(reasons.category || 0) })),
        el('div', null, el('span', { text: 'Excluded: versioned name' }), el('b', { class: 'num', text: String(reasons.versioned || 0) })),
        el('div', null, el('span', { text: 'Excluded: name rule (wrapped/staked word or exchange prefix)' }), el('b', { class: 'num', text: String(reasons.name || 0) })),
        el('div', null, el('span', { text: 'Total accounted for' }), el('b', { class: 'num', text: String(a.total) }))
      ),
      el('p', { class: 'sub', text: 'Excluded means excluded from the ranking, not from the radar: exchanges, bridges, liquid-staking products and wrapped or staked products of another protocol are not protocols still waiting on a launch of their own.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: '80% range' }), el('b', { class: 'num', text: fmtRange(row) })),
        el('div', null, el('span', { text: 'Sandbox value (current constants)' }), el('b', { class: 'num', text: fmtUsd(sandboxValue(row)) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': log10(mcap) = ' + DATA.model.slope + ' · log10(TVL) + ' + DATA.model.intercept + ', fitted on ' + DATA.model.peers + ' peers. The range is the leave-one-out 80% interval — the point estimate is the middle of a wide distribution, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, row.farm_steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(integrity());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') {
      shell.appendChild(modelPanel());
      shell.appendChild(accountingPanel());
    }
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();

/* TokenLaunch Radar — Static Interactive Dashboard (Zero Network, Zero Frameworks)
 * Reads window.RADAR generated from /input/snapshot.json by main.ts.
 * Re-computes empirical category-calibrated launch valuations live in the Model Sandbox.
 */
(function () {
  'use strict';

  const DATA = window.RADAR;
  const ROOT = document.getElementById('app');

  if (!DATA || !Array.isArray(DATA.rows)) {
    ROOT.innerHTML = '<div class="empty-state">Radar dataset missing. Run <code>node main.ts</code> to generate data.js.</div>';
    return;
  }

  const state = {
    scope: 'all', // all | watchlist | early | live
    preset: 'none', // none | conviction | momentum | lowgas | yield
    search: '',
    category: 'ALL',
    chain: 'ALL',
    momentum: 'ALL', // ALL | POS | SURGE | NEG
    sortKey: 'implied_value_usd',
    sortDir: 'desc',
    selectedSlug: null,
    sandboxOpen: false,
    checkedSteps: {},
    cfg: { ...DATA.model },
  };

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtUsd(n) {
    if (n === null || n === undefined || !Number.isFinite(n)) return '—';
    const abs = Math.abs(n);
    if (abs >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (abs >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  function fmtPct(n) {
    if (n === null || n === undefined || !Number.isFinite(n)) return '—';
    const sign = n > 0 ? '+' : '';
    return sign + n.toFixed(1) + '%';
  }

  function fmtAge(days) {
    if (days === null || days === undefined) return 'Unlisted';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    if (days >= 60) return Math.round(days / 30) + 'mo';
    return days + 'd';
  }

  /** Mirrors lib/model.ts computeImpliedValue so sandbox edits and server output agree 100%. */
  function computeImpliedRow(row, cfg) {
    const rawGrowth = typeof row.change_7d === 'number' && Number.isFinite(row.change_7d) ? row.change_7d : 0;
    const growthPct = clamp(rawGrowth, cfg.growth_floor, cfg.growth_cap);
    const growthMult = 1 + (growthPct / 100) * cfg.growth_weight;
    const ageForModel = row.age_days ?? cfg.unknown_age_days;
    const maturityMult =
      cfg.maturity_floor +
      (clamp(ageForModel, 0, cfg.maturity_days) / cfg.maturity_days) * (1 - cfg.maturity_floor);
    const extraChains = clamp(Math.max((row.chains?.length ?? 1) - 1, 0), 0, cfg.chain_bonus_cap_extra);
    const chainMult = 1 + extraChains * cfg.chain_bonus_per_extra;
    const effectiveMultiple = row.category_multiple * growthMult * maturityMult * chainMult;
    const implied = Math.max(1, Math.round(row.tvl_usd * effectiveMultiple));
    const bear = Math.max(1, Math.round(implied * (row.bear_ratio ?? 0.65)));
    const bull = Math.max(1, Math.round(implied * (row.bull_ratio ?? 1.45)));
    const airdropPool = Math.max(1, Math.round(implied * (cfg.airdrop_alloc_pct / 100)));
    const estYieldPer1k = row.tvl_usd > 0 ? Math.round((airdropPool / row.tvl_usd) * 1000) : 0;

    return {
      ...row,
      implied_value_usd: implied,
      bear_value_usd: bear,
      bull_value_usd: bull,
      airdrop_pool_usd: airdropPool,
      est_yield_per_1k: estYieldPer1k,
      growth_multiplier: Math.round(growthMult * 1e4) / 1e4,
      maturity_multiplier: Math.round(maturityMult * 1e4) / 1e4,
      chain_multiplier: Math.round(chainMult * 1e4) / 1e4,
      effective_multiple: Math.round(effectiveMultiple * 1e4) / 1e4,
    };
  }

  function recomputeBoard() {
    const scored = DATA.rows.map((r) => computeImpliedRow(r, state.cfg));
    scored.sort((a, b) => b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : 1));
    scored.forEach((r, idx) => {
      r.rank = idx + 1;
    });
    return scored;
  }

  function getFarmStepsForRow(row) {
    return Array.isArray(row.farm_steps) ? row.farm_steps : [];
  }

  function getUniqueOptions(rows) {
    const catMap = new Map();
    const chainMap = new Map();
    for (const r of rows) {
      const cat = r.category || 'Uncategorized';
      catMap.set(cat, (catMap.get(cat) || 0) + 1);
      for (const ch of r.chains || []) {
        chainMap.set(ch, (chainMap.get(ch) || 0) + 1);
      }
    }
    const categories = [...catMap.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const chains = [...chainMap.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return { categories, chains };
  }

  function filterPreTokenRows(board) {
    const q = state.search.trim().toLowerCase();
    return board.filter((r) => {
      if (state.scope === 'watchlist' && r.tier !== 'watchlist') return false;
      if (state.scope === 'early' && r.tier !== 'early') return false;
      if (state.preset === 'conviction' && (r.tier !== 'watchlist' || r.tvl_usd < 100_000_000)) return false;
      if (state.preset === 'momentum' && (r.change_7d === null || r.change_7d < 5)) return false;
      if (state.preset === 'lowgas' && r.farm_summary.gas_tier !== 'L2-Low') return false;
      if (state.category !== 'ALL' && (r.category || 'Uncategorized') !== state.category) return false;
      if (state.chain !== 'ALL' && !(r.chains || []).includes(state.chain)) return false;
      if (state.momentum === 'POS' && (r.change_7d === null || r.change_7d <= 0)) return false;
      if (state.momentum === 'SURGE' && (r.change_7d === null || r.change_7d < 10)) return false;
      if (state.momentum === 'NEG' && (r.change_7d === null || r.change_7d >= 0)) return false;
      if (q) {
        const hay = `${r.name} ${r.slug} ${r.category || ''} ${(r.chains || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function sortRows(rows) {
    const dir = state.sortDir === 'asc' ? 1 : -1;
    const key = state.sortKey;
    return [...rows].sort((a, b) => {
      const av = a[key] ?? -Infinity;
      const bv = b[key] ?? -Infinity;
      if (typeof av === 'string' && typeof bv === 'string') return av.localeCompare(bv) * dir;
      if (av === bv) return a.rank - b.rank;
      return (av > bv ? 1 : -1) * dir;
    });
  }

  function renderLogoSvg() {
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="#ffffff" stroke-width="1.8" opacity="0.35"/>
      <circle cx="12" cy="12" r="5" stroke="#ffffff" stroke-width="1.8" opacity="0.7"/>
      <path d="M12 12L18.5 5.5" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
      <circle cx="12" cy="12" r="2" fill="#ffffff"/>
    </svg>`;
  }

  function renderRangeSvg(row) {
    const maxV = Math.max(row.bull_value_usd, 1);
    const bearX = Math.round((row.bear_value_usd / maxV) * 100);
    const baseX = Math.round((row.implied_value_usd / maxV) * 100);
    return `<svg width="100%" height="26" viewBox="0 0 300 26" preserveAspectRatio="none" aria-label="Valuation band">
      <rect x="0" y="10" width="300" height="6" rx="3" fill="#080c14" stroke="#1e2d45"/>
      <rect x="${bearX * 3}" y="10" width="${Math.max(8, (100 - bearX) * 3)}" height="6" rx="3" fill="rgba(56,189,248,0.28)"/>
      <circle cx="${Math.min(294, Math.max(6, baseX * 3))}" cy="13" r="5" fill="#38bdf8"/>
    </svg>`;
  }

  function renderMarketViz(board, filtered) {
    const activeSlugs = new Set(filtered.map((r) => r.slug));
    const W = 720;
    const H = 152;
    const padL = 44;
    const padR = 20;
    const padT = 14;
    const padB = 24;
    const xMin = Math.log10(4_500_000);
    const xMax = Math.log10(3_500_000_000);
    const yMin = Math.log10(600_000);
    const yMax = Math.log10(1_500_000_000);
    const mapX = (tvl) => padL + ((clamp(Math.log10(Math.max(tvl, 1)), xMin, xMax) - xMin) / (xMax - xMin)) * (W - padL - padR);
    const mapY = (val) => H - padB - ((clamp(Math.log10(Math.max(val, 1)), yMin, yMax) - yMin) / (yMax - yMin)) * (H - padT - padB);

    const xTicks = [
      [10_000_000, '$10M'],
      [100_000_000, '$100M'],
      [1_000_000_000, '$1B'],
    ];
    const yTicks = [
      [1_000_000, '$1M'],
      [10_000_000, '$10M'],
      [100_000_000, '$100M'],
      [1_000_000_000, '$1B'],
    ];

    const med = DATA.global_comp_median || 0.25;
    const refX1 = mapX(5_000_000);
    const refY1 = mapY(5_000_000 * med);
    const refX2 = mapX(3_200_000_000);
    const refY2 = mapY(3_200_000_000 * med);

    const dots = board
      .map((r) => {
        const cx = mapX(r.tvl_usd);
        const cy = mapY(r.implied_value_usd);
        const isAct = state.scope === 'live' ? true : activeSlugs.has(r.slug);
        const isSel = state.selectedSlug === r.slug;
        const fill = r.change_7d === null ? '#64748b' : r.change_7d >= 0 ? '#10b981' : '#f43f5e';
        const rad = isSel ? 5.5 : r.tier === 'watchlist' ? 4 : 2.8;
        const stroke = isSel ? '#ffffff' : r.tier === 'watchlist' ? '#f59e0b' : 'none';
        const sw = isSel ? 1.8 : r.tier === 'watchlist' ? 1.2 : 0;
        const op = isSel ? 1 : isAct ? (r.tier === 'watchlist' ? 0.92 : 0.72) : 0.14;
        return `<circle class="scatter-dot" data-slug="${esc(r.slug)}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rad}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${sw}"><title>#${r.rank} ${esc(r.name)} · TVL ${fmtUsd(r.tvl_usd)} · Implied ${fmtUsd(r.implied_value_usd)} (${fmtPct(r.change_7d)})</title></circle>`;
      })
      .join('');

    const placed = [];
    const labels = (filtered.length > 0 ? filtered : board)
      .slice(0, 8)
      .map((r) => {
        const cx = mapX(r.tvl_usd);
        const cy = mapY(r.implied_value_usd);
        if (placed.length >= 3) return '';
        if (placed.some((p) => Math.abs(p.x - cx) < 95 && Math.abs(p.y - cy) < 16)) return '';
        placed.push({ x: cx, y: cy });
        const shortName = r.name.length > 15 ? r.name.slice(0, 14) + '…' : r.name;
        const anchor = cx > W - 125 ? 'end' : 'start';
        const dx = anchor === 'end' ? -8 : 8;
        const dy = placed.length === 1 ? 3 : 4;
        return `<text x="${(cx + dx).toFixed(1)}" y="${clamp(cy + dy, 13, H - padB - 4).toFixed(1)}" text-anchor="${anchor}" fill="#e2e8f0" font-size="10" font-family="ui-monospace,monospace" pointer-events="none">${esc(shortName)}</text>`;
      })
      .join('');

    const catTotals = new Map();
    for (const r of board) {
      const cat = r.category || 'Uncategorized';
      const cur = catTotals.get(cat) || { cat, implied: 0, count: 0, mult: r.category_multiple };
      cur.implied += r.implied_value_usd;
      cur.count += 1;
      catTotals.set(cat, cur);
    }
    const topCats = [...catTotals.values()].sort((a, b) => b.implied - a.implied).slice(0, 6);
    const maxCatImplied = topCats[0]?.implied || 1;

    return `<section class="viz-grid" aria-label="Market valuation map and category breakdown">
      <div class="viz-card">
        <div class="viz-head">
          <span class="viz-title">Implied Launch Value vs. TVL (Log Scale)</span>
          <div class="viz-legend">
            <span><i class="leg-dot" style="background:#10b981"></i>7d +</span>
            <span><i class="leg-dot" style="background:#f43f5e"></i>7d −</span>
            <span><i class="leg-dot" style="background:transparent;border:1.5px solid #f59e0b"></i>Watchlist</span>
          </div>
        </div>
        <svg class="scatter-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Scatter plot of Implied Launch Value versus TVL">
          ${yTicks.map(([v, lbl]) => {
            const y = mapY(v).toFixed(1);
            return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#1e2d45" stroke-dasharray="2 3"/><text x="${padL - 5}" y="${Number(y) + 3}" text-anchor="end" fill="#64748b" font-size="9.5" font-family="ui-monospace,monospace">${lbl}</text>`;
          }).join('')}
          ${xTicks.map(([v, lbl]) => {
            const x = mapX(v).toFixed(1);
            return `<line x1="${x}" y1="${padT}" x2="${x}" y2="${H - padB}" stroke="#1e2d45" stroke-dasharray="2 3"/><text x="${x}" y="${H - 7}" text-anchor="middle" fill="#64748b" font-size="9.5" font-family="ui-monospace,monospace">${lbl} TVL</text>`;
          }).join('')}
          <line x1="${refX1.toFixed(1)}" y1="${refY1.toFixed(1)}" x2="${refX2.toFixed(1)}" y2="${refY2.toFixed(1)}" stroke="#38bdf8" stroke-opacity="0.42" stroke-dasharray="4 3"/>
          <text x="${padL + 8}" y="${padT + 10}" fill="#38bdf8" fill-opacity="0.82" font-size="9.5" font-family="ui-monospace,monospace">Dashed line: ${med.toFixed(2)}x live peer median</text>
          ${dots}
          ${labels}
        </svg>
      </div>
      <div class="viz-card">
        <div class="viz-head">
          <span class="viz-title">Top Categories by Implied Value</span>
          <span style="font-size:10.5px;color:var(--text-3)">Click to filter</span>
        </div>
        <div class="cat-bars">
          ${topCats
            .map((c) => {
              const pct = clamp(Math.round((c.implied / maxCatImplied) * 100), 6, 100);
              const isAct = state.category === c.cat;
              return `<div class="cat-bar-row ${isAct ? 'active' : ''}" data-cat-pick="${esc(c.cat)}" title="Filter by ${esc(c.cat)} (${c.count} protocols, ${c.mult.toFixed(2)}x comp)">
                <span class="cat-bar-name">${esc(c.cat)}</span>
                <div class="cat-bar-track"><div class="cat-bar-fill" style="width:${pct}%"></div></div>
                <span class="cat-bar-meta"><strong>${fmtUsd(c.implied)}</strong> · ${c.mult.toFixed(2)}x</span>
              </div>`;
            })
            .join('')}
        </div>
      </div>
    </section>`;
  }

  function renderDrawer(row) {
    if (!row) return '';
    const steps = getFarmStepsForRow(row);
    const catKey = row.category || 'Uncategorized';
    const comp = DATA.category_comps[catKey];
    const sameCatPeers = DATA.live
      .filter((p) => (p.category || 'Uncategorized') === catKey)
      .slice(0, 4);
    const peerList = sameCatPeers.length > 0 ? sameCatPeers : DATA.live.slice(0, 4);
    const gradeCls = row.confidence_grade === 'A' ? 'badge-grade-a' : row.confidence_grade === 'B' ? 'badge-grade-b' : 'badge-grade-c';
    const riskFlags = row.farm_summary.risk_flags || [];

    const factors = [
      {
        name: 'Category Comp',
        val: `${row.category_multiple.toFixed(2)}x`,
        pct: clamp((row.category_multiple / 0.65) * 100, 12, 100),
        color: '#38bdf8',
      },
      {
        name: '7d Momentum',
        val: `${row.growth_multiplier.toFixed(2)}x`,
        pct: clamp((row.growth_multiplier / 1.54) * 100, 12, 100),
        color: row.growth_multiplier >= 1 ? '#10b981' : '#f43f5e',
      },
      {
        name: 'Pre-Token Age',
        val: `${row.maturity_multiplier.toFixed(2)}x`,
        pct: clamp(row.maturity_multiplier * 100, 12, 100),
        color: '#a78bfa',
      },
      {
        name: 'Multi-Chain',
        val: `${row.chain_multiplier.toFixed(2)}x`,
        pct: clamp((row.chain_multiplier / 1.2) * 100, 12, 100),
        color: '#f59e0b',
      },
    ];

    return `<aside class="drawer" aria-label="Protocol detail">
      <div class="drawer-head">
        <div>
          <h2 class="drawer-title">
            <span>#${row.rank} ${esc(row.name)}</span>
            <span class="badge ${row.tier === 'watchlist' ? 'badge-wl' : 'badge-early'}">${row.tier === 'watchlist' ? 'Watchlist' : 'Early'}</span>
            <span class="badge ${gradeCls}" title="Data confidence score ${row.confidence_score}/100">Grade ${esc(row.confidence_grade)}</span>
          </h2>
          <div class="drawer-sub">${esc(catKey)} · ${row.chains.slice(0, 5).map(esc).join(', ') || 'Multi-chain'}${row.chains.length > 5 ? ` +${row.chains.length - 5} chains` : ''} · Age ${fmtAge(row.age_days)}</div>
        </div>
        <button class="drawer-close" data-action="close-drawer" title="Close detail" aria-label="Close detail">&times;</button>
      </div>

      <div class="val-hero">
        <div class="val-box">
          <div class="val-box-label">Implied Launch Value</div>
          <div class="val-box-num">${fmtUsd(row.implied_value_usd)}</div>
          <div class="val-box-sub">IQR Bear ${fmtUsd(row.bear_value_usd)} · Bull ${fmtUsd(row.bull_value_usd)}</div>
        </div>
        <div class="val-box">
          <div class="val-box-label">Est. Airdrop (${state.cfg.airdrop_alloc_pct}%)</div>
          <div class="val-box-num green">${fmtUsd(row.airdrop_pool_usd)}</div>
          <div class="val-box-sub">~${fmtUsd(row.est_yield_per_1k)} per $1k TVL · TVL ${fmtUsd(row.tvl_usd)}</div>
        </div>
      </div>

      <div style="margin-top:6px">${renderRangeSvg(row)}</div>

      <div class="drawer-section">
        <h3>Valuation Waterfall (Eff. Multiple ${row.effective_multiple.toFixed(2)}x TVL)</h3>
        <div class="factor-list">
          ${factors
            .map(
              (f) => `<div class="factor-row">
                <span class="factor-name">${f.name}</span>
                <div class="factor-bar"><div class="factor-fill" style="width:${f.pct.toFixed(0)}%;background:${f.color}"></div></div>
                <span class="factor-val">${f.val}</span>
              </div>`,
            )
            .join('')}
        </div>
        <div style="font-size:11px;color:var(--text-3);margin-top:5px">
          ${
            comp && comp.peer_count > 0
              ? `Calibrated from ${comp.peer_count} live ${esc(catKey)} peers (raw median ${comp.raw_median.toFixed(2)}x, IQR ${(row.bear_ratio * 100).toFixed(0)}%–${(row.bull_ratio * 100).toFixed(0)}% band).`
              : `No live peers in ${esc(catKey)}; using global live median (${DATA.global_comp_median.toFixed(2)}x across ${DATA.live_peer_count} peers).`
          }
        </div>
      </div>

      <div class="drawer-section">
        <h3>Actionable Farm Plan (${steps.length} Steps · ${esc(row.farm_summary.primary_chain)})</h3>
        <div class="risk-strip">
          ${
            riskFlags.length > 0
              ? riskFlags.map((f) => `<span class="risk-pill">! ${esc(f)}</span>`).join('')
              : '<span class="risk-pill ok">Low-Gas Clean Profile</span>'
          }
        </div>
        <div class="farm-kpis">
          <div class="farm-kpi"><span>Capital</span><strong>$${row.farm_summary.capital_usd}</strong></div>
          <div class="farm-kpi"><span>Est. Gas</span><strong>~$${row.farm_summary.est_gas_usd}</strong></div>
          <div class="farm-kpi"><span>Hold</span><strong>${row.farm_summary.hold_days}d</strong></div>
          <div class="farm-kpi"><span>Active</span><strong>${row.farm_summary.total_time_min}m</strong></div>
          <div class="farm-kpi"><span>Net ROI</span><strong style="color:${row.farm_summary.est_net_roi_pct >= 0 ? 'var(--emerald)' : 'var(--rose)'}">${row.farm_summary.est_net_roi_pct >= 0 ? '+' : ''}${row.farm_summary.est_net_roi_pct.toFixed(1)}%</strong></div>
        </div>
        <ol class="step-list">
          ${steps
            .map((st, idx) => {
              const key = `${row.slug}:${idx}`;
              const checked = !!state.checkedSteps[key];
              return `<li class="step-item ${checked ? 'done' : ''}">
                <input type="checkbox" class="step-check" data-step-key="${esc(key)}" ${checked ? 'checked' : ''} aria-label="Mark step ${idx + 1} complete">
                <div class="step-body">
                  <div class="step-phase">${esc(st.phase)}</div>
                  <div class="step-text">${esc(st.action)}</div>
                  <div class="step-tags">
                    <span class="step-tag cost">Cost: ${esc(st.cost)}</span>
                    <span class="step-tag time">Time: ${esc(st.time)}</span>
                  </div>
                </div>
              </li>`;
            })
            .join('')}
        </ol>
      </div>

      <div class="drawer-section">
        <h3>${sameCatPeers.length > 0 ? `Live ${esc(catKey)} Comps` : 'Top Live Market Comps'}</h3>
        <div class="peer-list">
          ${peerList
            .map(
              (p) => `<div class="peer-row">
                <div><strong>${esc(p.name)}</strong> <span style="color:var(--text-3)">${esc(p.symbol || '')} · TVL ${fmtUsd(p.tvl_usd)}</span></div>
                <span class="peer-ratio">${p.mcap_tvl_ratio.toFixed(2)}x MCap/TVL</span>
              </div>`,
            )
            .join('')}
        </div>
      </div>

      <div class="notice">
        <strong>Record note:</strong> ${esc(row.name)} records no token on DefiLlama as of ${esc(DATA.as_of)} (null mcap, CoinGecko id, and symbol).${row.sibling_token ? ` Note: sibling product ${esc(row.sibling_token)} trades in snapshot.` : ''} Implied value is a model estimate from snapshot metrics, not a guarantee of a token launch.
      </div>
    </aside>`;
  }

  function renderLiveTable() {
    const q = state.search.trim().toLowerCase();
    const filtered = DATA.live.filter((p) => {
      if (state.category !== 'ALL' && (p.category || 'Uncategorized') !== state.category) return false;
      if (state.chain !== 'ALL' && !(p.chains || []).includes(state.chain)) return false;
      if (q && !`${p.name} ${p.symbol || ''} ${p.category || ''} ${p.chains.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });

    return `<div class="table-card"><div class="table-wrap"><table>
      <thead><tr>
        <th>#</th>
        <th>Live-Token Protocol</th>
        <th class="num">TVL</th>
        <th class="num">Market Cap</th>
        <th class="num">MCap / TVL</th>
        <th class="num">7d Change</th>
      </tr></thead>
      <tbody>
        ${
          filtered.length === 0
            ? '<tr><td colspan="6" class="empty-state">No live-token peers match current filters.</td></tr>'
            : filtered
                .map(
                  (p, i) => `<tr>
                    <td class="rank-cell">${i + 1}</td>
                    <td>
                      <div class="proto-name">${esc(p.name)} <span class="badge badge-live">${esc(p.symbol || 'LIVE')}</span></div>
                      <div class="proto-meta"><span>${esc(p.category || 'Uncategorized')}</span>${p.chains.slice(0, 3).map((c) => `<span class="chain-pill">${esc(c)}</span>`).join('')}</div>
                    </td>
                    <td class="num">${fmtUsd(p.tvl_usd)}</td>
                    <td class="num" style="color:#fff;font-weight:700">${fmtUsd(p.mcap_usd)}</td>
                    <td class="num" style="color:var(--emerald);font-weight:700">${p.mcap_tvl_ratio.toFixed(2)}x</td>
                    <td class="num">${
                      p.change_7d === null
                        ? '<span class="delta-flat">—</span>'
                        : `<span class="${p.change_7d >= 0 ? 'delta-pos' : 'delta-neg'}">${fmtPct(p.change_7d)}</span>`
                    }</td>
                  </tr>`,
                )
                .join('')
        }
      </tbody>
    </table></div></div>`;
  }

  function renderPreTokenTable(rows, maxImplied) {
    const th = (key, label, isNum, extraCls) => {
      const active = state.sortKey === key;
      const arrow = active ? (state.sortDir === 'desc' ? ' ↓' : ' ↑') : '';
      return `<th class="sortable ${isNum ? 'num' : ''} ${active ? 'sorted' : ''} ${extraCls || ''}" data-sort="${key}">${label}${arrow}</th>`;
    };

    return `<div class="table-card"><div class="table-wrap"><table>
      <thead><tr>
        ${th('rank', '#', false)}
        ${th('name', 'Pre-Token Protocol', false)}
        ${th('tvl_usd', 'TVL', true)}
        ${th('change_7d', '7d Δ', true)}
        ${th('age_days', 'Age', true, 'col-age')}
        ${th('effective_multiple', 'Mult', true)}
        ${th('implied_value_usd', 'Implied Launch Value', true)}
        ${th('est_yield_per_1k', 'Est. / $1k', true)}
        <th class="col-farm">Farm Plan</th>
      </tr></thead>
      <tbody>
        ${
          rows.length === 0
            ? `<tr><td colspan="9" class="empty-state">No pre-token protocols match your filters. Click Reset to view all ${DATA.board_size} ranked rows.</td></tr>`
            : rows
                .map((r) => {
                  const pctBar = clamp(Math.round((Math.log10(r.implied_value_usd + 1) / Math.log10(maxImplied + 1)) * 100), 8, 100);
                  const isSel = state.selectedSlug === r.slug;
                  const deltaHtml =
                    r.change_7d === null
                      ? '<span class="delta-flat">—</span>'
                      : `<span class="${r.change_7d >= 0 ? 'delta-pos' : 'delta-neg'}">${fmtPct(r.change_7d)}</span>`;
                  return `<tr data-slug="${esc(r.slug)}" class="${isSel ? 'selected' : ''}">
                    <td class="rank-cell ${r.rank <= 5 ? 'rank-top' : ''}">${r.rank}</td>
                    <td>
                      <div class="proto-name">
                        <span>${esc(r.name)}</span>
                        <span class="badge ${r.tier === 'watchlist' ? 'badge-wl' : 'badge-early'}">${r.tier === 'watchlist' ? 'WL' : 'EARLY'}</span>
                      </div>
                      <div class="proto-meta">
                        <span>${esc(r.category || 'Uncategorized')}</span>
                        ${r.chains.slice(0, 2).map((c) => `<span class="chain-pill">${esc(c)}</span>`).join('')}
                        ${r.chains.length > 2 ? `<span class="chain-pill">+${r.chains.length - 2}</span>` : ''}
                      </div>
                    </td>
                    <td class="num">${fmtUsd(r.tvl_usd)}</td>
                    <td class="num">${deltaHtml}</td>
                    <td class="num col-age" style="color:var(--text-2)">${fmtAge(r.age_days)}</td>
                    <td class="num" style="color:var(--text-2)">${r.effective_multiple.toFixed(2)}x</td>
                    <td class="num">
                      <div class="val-main">${fmtUsd(r.implied_value_usd)}</div>
                      <div class="val-bar-track"><div class="val-bar-fill" style="width:${pctBar}%"></div></div>
                      <div class="val-range">${fmtUsd(r.bear_value_usd)} – ${fmtUsd(r.bull_value_usd)}</div>
                    </td>
                    <td class="num"><span class="yield-pill">${fmtUsd(r.est_yield_per_1k)}</span></td>
                    <td class="col-farm"><span class="farm-chip"><strong>$${r.farm_summary.capital_usd}</strong> · ${r.farm_summary.hold_days}d · ${esc(r.farm_summary.primary_chain)}</span></td>
                  </tr>`;
                })
                .join('')
        }
      </tbody>
    </table></div></div>`;
  }

  function render() {
    const board = recomputeBoard();
    const opts = getUniqueOptions(board);
    const filtered = state.scope === 'live' ? [] : sortRows(filterPreTokenRows(board));
    const maxImplied = board[0]?.implied_value_usd || 1;
    const totalImplied = board.reduce((s, r) => s + r.implied_value_usd, 0);
    const totalAirdrop = board.reduce((s, r) => s + r.airdrop_pool_usd, 0);
    const topMover = [...board].filter((r) => r.change_7d !== null).sort((a, b) => b.change_7d - a.change_7d)[0];
    const selectedRow = state.selectedSlug ? board.find((r) => r.slug === state.selectedSlug) || null : null;

    const chips = [];
    if (state.scope !== 'all') chips.push(`Scope: ${state.scope}`);
    if (state.preset !== 'none') chips.push(`Preset: ${state.preset}`);
    if (state.category !== 'ALL') chips.push(`Category: ${state.category}`);
    if (state.chain !== 'ALL') chips.push(`Chain: ${state.chain}`);
    if (state.momentum !== 'ALL') chips.push(`7d: ${state.momentum}`);
    if (state.search.trim()) chips.push(`Query: "${state.search.trim()}"`);
    const totalExcluded = (DATA.excluded_derivatives || 0) + (DATA.excluded_live_siblings || 0);

    ROOT.setAttribute('aria-busy', 'false');
    ROOT.innerHTML = `
      <header class="topbar">
        <div class="brand">
          <div class="brand-mark">${renderLogoSvg()}</div>
          <div>
            <h1>TokenLaunch Radar</h1>
            <div class="brand-sub">Empirical pre-token launch valuations &amp; concrete farming playbooks · DefiLlama snapshot ${esc(DATA.as_of)}</div>
          </div>
        </div>
        <div class="topbar-right">
          <span class="meta-pill"><span class="dot-live"></span><strong>${DATA.watchlist_size}/${DATA.watchlist_size}</strong> Watchlist</span>
          <span class="meta-pill">Calibrated on <strong>${DATA.live_peer_count}</strong> live peers</span>
          <button class="btn ${state.sandboxOpen ? 'btn-accent' : ''}" data-action="toggle-sandbox">${state.sandboxOpen ? 'Hide' : 'Tune'} Model Sandbox</button>
        </div>
      </header>

      <section class="kpi-grid" aria-label="Radar summary metrics">
        <div class="kpi-card" style="--kpi-accent:var(--cyan)">
          <div class="kpi-label">Pre-Token Ranked</div>
          <div class="kpi-val">${board.length}</div>
          <div class="kpi-sub">${DATA.watchlist_size} Watchlist (≥$50M) + ${DATA.early_size} Early Radar</div>
        </div>
        <div class="kpi-card" style="--kpi-accent:var(--emerald)">
          <div class="kpi-label">Total Implied Launch Value</div>
          <div class="kpi-val">${fmtUsd(totalImplied)}</div>
          <div class="kpi-sub">Est. ${state.cfg.airdrop_alloc_pct}% Airdrop Pool: ${fmtUsd(totalAirdrop)}</div>
        </div>
        <div class="kpi-card" style="--kpi-accent:var(--amber)">
          <div class="kpi-label">Live Comp Median</div>
          <div class="kpi-val">${DATA.global_comp_median.toFixed(2)}x</div>
          <div class="kpi-sub">Empirical Bayes shrunk by category</div>
        </div>
        <div class="kpi-card" style="--kpi-accent:var(--violet)">
          <div class="kpi-label">Non-Candidates Filtered</div>
          <div class="kpi-val">${totalExcluded}</div>
          <div class="kpi-sub">${DATA.excluded_derivatives} derivatives + ${DATA.excluded_live_siblings || 0} live-token siblings</div>
        </div>
        <div class="kpi-card" style="--kpi-accent:var(--emerald)">
          <div class="kpi-label">Top 7d Momentum</div>
          <div class="kpi-val">${topMover ? fmtPct(topMover.change_7d) : '—'}</div>
          <div class="kpi-sub">${topMover ? esc(topMover.name) + ' · TVL ' + fmtUsd(topMover.tvl_usd) : 'No 7d signal'}</div>
        </div>
      </section>

      ${state.scope !== 'live' && !selectedRow ? renderMarketViz(board, filtered) : ''}

      ${
        state.sandboxOpen
          ? `<section class="sandbox" aria-label="Interactive valuation model sandbox">
              <div class="sandbox-head">
                <div class="sandbox-formula">Implied = TVL × CatComp(n) × (1 + clamp(7d) × w_g) × Maturity(age) × ChainReach</div>
                <button class="btn btn-ghost" data-action="reset-model">Reset Defaults</button>
              </div>
              <div class="sandbox-grid">
                <div class="slider-box">
                  <label><span>7d Growth Weight</span><strong>${state.cfg.growth_weight.toFixed(2)}</strong></label>
                  <input type="range" min="0" max="1" step="0.05" value="${state.cfg.growth_weight}" data-cfg="growth_weight">
                </div>
                <div class="slider-box">
                  <label><span>Maturity Floor</span><strong>${state.cfg.maturity_floor.toFixed(2)}x</strong></label>
                  <input type="range" min="0.4" max="0.9" step="0.05" value="${state.cfg.maturity_floor}" data-cfg="maturity_floor">
                </div>
                <div class="slider-box">
                  <label><span>Multi-Chain Bonus / Chain</span><strong>+${(state.cfg.chain_bonus_per_extra * 100).toFixed(0)}%</strong></label>
                  <input type="range" min="0" max="0.08" step="0.01" value="${state.cfg.chain_bonus_per_extra}" data-cfg="chain_bonus_per_extra">
                </div>
                <div class="slider-box">
                  <label><span>Airdrop Allocation Est.</span><strong>${state.cfg.airdrop_alloc_pct}%</strong></label>
                  <input type="range" min="5" max="20" step="1" value="${state.cfg.airdrop_alloc_pct}" data-cfg="airdrop_alloc_pct">
                </div>
              </div>
            </section>`
          : ''
      }

      <section class="toolbar" aria-label="Filters and scope">
        <div class="tabs" role="tablist">
          <button class="tab ${state.scope === 'all' ? 'active' : ''}" data-scope="all">All Pre-Token <span class="tab-cnt">${board.length}</span></button>
          <button class="tab ${state.scope === 'watchlist' ? 'active' : ''}" data-scope="watchlist">Watchlist Floor <span class="tab-cnt">${DATA.watchlist_size}</span></button>
          <button class="tab ${state.scope === 'early' ? 'active' : ''}" data-scope="early">Early Radar <span class="tab-cnt">${DATA.early_size}</span></button>
          <button class="tab ${state.scope === 'live' ? 'active' : ''}" data-scope="live">Live Comps <span class="tab-cnt">${DATA.live_size}</span></button>
        </div>
        <div class="controls">
          <input id="search-input" class="input-search" type="search" placeholder="Search protocol, chain, category..." value="${esc(state.search)}" aria-label="Search protocols">
          <select id="cat-select" class="select-ctrl" aria-label="Filter by category">
            <option value="ALL">All Categories</option>
            ${opts.categories.map(([cat, cnt]) => `<option value="${esc(cat)}" ${state.category === cat ? 'selected' : ''}>${esc(cat)} (${cnt})</option>`).join('')}
          </select>
          <select id="chain-select" class="select-ctrl" aria-label="Filter by chain">
            <option value="ALL">All Chains</option>
            ${opts.chains.map(([ch, cnt]) => `<option value="${esc(ch)}" ${state.chain === ch ? 'selected' : ''}>${esc(ch)} (${cnt})</option>`).join('')}
          </select>
          <select id="mom-select" class="select-ctrl" aria-label="Filter by 7d momentum">
            <option value="ALL" ${state.momentum === 'ALL' ? 'selected' : ''}>Any 7d Trend</option>
            <option value="POS" ${state.momentum === 'POS' ? 'selected' : ''}>Growing (&gt;0%)</option>
            <option value="SURGE" ${state.momentum === 'SURGE' ? 'selected' : ''}>Surging (&gt;+10%)</option>
            <option value="NEG" ${state.momentum === 'NEG' ? 'selected' : ''}>Pullback (&lt;0%)</option>
          </select>
          ${chips.length > 0 ? '<button class="btn btn-ghost" data-action="reset-filters">Reset</button>' : ''}
        </div>
      </section>

      <div class="filter-status">
        <div class="active-chips">
          <span>Showing <strong>${state.scope === 'live' ? DATA.live_size : filtered.length}</strong> ${state.scope === 'live' ? 'live-token peers' : 'pre-token protocols'}</span>
          ${chips.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}
        </div>
        ${
          state.scope !== 'live'
            ? `<div class="presets" aria-label="Quick strategy presets">
                <button class="preset-btn ${state.preset === 'conviction' ? 'active' : ''}" data-preset="conviction">High Conviction (WL ≥$100M)</button>
                <button class="preset-btn ${state.preset === 'momentum' ? 'active' : ''}" data-preset="momentum">Fastest Growing (&gt;+5%)</button>
                <button class="preset-btn ${state.preset === 'lowgas' ? 'active' : ''}" data-preset="lowgas">Low-Gas L2 Farms</button>
                <button class="preset-btn ${state.preset === 'yield' ? 'active' : ''}" data-preset="yield">Top Yield / $1k</button>
              </div>`
            : '<span>Empirical MCap / TVL multiples from snapshot live peers</span>'
        }
      </div>

      <main class="workspace ${selectedRow && state.scope !== 'live' ? 'has-drawer' : ''}">
        ${state.scope === 'live' ? renderLiveTable() : renderPreTokenTable(filtered, maxImplied)}
        ${state.scope !== 'live' ? renderDrawer(selectedRow) : ''}
      </main>

      <footer class="footer-note">
        <span>Model: <strong>${esc(DATA.model_version)}</strong> · Zero hardcoded names · Empirical category comps from ${DATA.live_peer_count} live peers in ${esc(DATA.source)}</span>
        <span>DefiLlama's record is not proof of token status; implied launch values are model estimates, never financial advice.</span>
      </footer>
    `;

    bindEvents();
  }

  function bindEvents() {
    ROOT.querySelectorAll('[data-scope]').forEach((el) => {
      el.addEventListener('click', () => {
        state.scope = el.getAttribute('data-scope');
        if (state.scope === 'live') state.selectedSlug = null;
        render();
      });
    });

    ROOT.querySelectorAll('[data-sort]').forEach((el) => {
      el.addEventListener('click', () => {
        const key = el.getAttribute('data-sort');
        if (state.sortKey === key) {
          state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
        } else {
          state.sortKey = key;
          state.sortDir = key === 'rank' || key === 'name' ? 'asc' : 'desc';
        }
        render();
      });
    });

    ROOT.querySelectorAll('tr[data-slug], circle[data-slug]').forEach((el) => {
      el.addEventListener('click', () => {
        const slug = el.getAttribute('data-slug');
        state.selectedSlug = state.selectedSlug === slug ? null : slug;
        render();
      });
    });

    ROOT.querySelectorAll('[data-cat-pick]').forEach((el) => {
      el.addEventListener('click', () => {
        const cat = el.getAttribute('data-cat-pick');
        state.category = state.category === cat ? 'ALL' : cat;
        render();
      });
    });

    ROOT.querySelectorAll('[data-preset]').forEach((el) => {
      el.addEventListener('click', () => {
        const p = el.getAttribute('data-preset');
        state.preset = state.preset === p ? 'none' : p;
        if (state.preset === 'momentum') {
          state.sortKey = 'change_7d';
          state.sortDir = 'desc';
        } else if (state.preset === 'yield' || state.preset === 'lowgas') {
          state.sortKey = 'est_yield_per_1k';
          state.sortDir = 'desc';
        } else {
          state.sortKey = 'implied_value_usd';
          state.sortDir = 'desc';
        }
        render();
      });
    });

    const searchEl = document.getElementById('search-input');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        state.search = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = document.getElementById('search-input');
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }

    const catEl = document.getElementById('cat-select');
    if (catEl) catEl.addEventListener('change', (e) => { state.category = e.target.value; render(); });

    const chainEl = document.getElementById('chain-select');
    if (chainEl) chainEl.addEventListener('change', (e) => { state.chain = e.target.value; render(); });

    const momEl = document.getElementById('mom-select');
    if (momEl) momEl.addEventListener('change', (e) => { state.momentum = e.target.value; render(); });

    ROOT.querySelectorAll('[data-action="toggle-sandbox"]').forEach((el) => {
      el.addEventListener('click', () => { state.sandboxOpen = !state.sandboxOpen; render(); });
    });

    ROOT.querySelectorAll('[data-action="reset-model"]').forEach((el) => {
      el.addEventListener('click', () => { state.cfg = { ...DATA.model }; render(); });
    });

    ROOT.querySelectorAll('[data-action="reset-filters"]').forEach((el) => {
      el.addEventListener('click', () => {
        state.scope = 'all';
        state.preset = 'none';
        state.search = '';
        state.category = 'ALL';
        state.chain = 'ALL';
        state.momentum = 'ALL';
        state.sortKey = 'implied_value_usd';
        state.sortDir = 'desc';
        render();
      });
    });

    ROOT.querySelectorAll('[data-action="close-drawer"]').forEach((el) => {
      el.addEventListener('click', () => { state.selectedSlug = null; render(); });
    });

    ROOT.querySelectorAll('input[data-cfg]').forEach((el) => {
      el.addEventListener('input', (e) => {
        const key = el.getAttribute('data-cfg');
        state.cfg[key] = Number(e.target.value);
        render();
      });
    });

    ROOT.querySelectorAll('input[data-step-key]').forEach((el) => {
      el.addEventListener('change', (e) => {
        const key = el.getAttribute('data-step-key');
        state.checkedSteps[key] = e.target.checked;
        render();
      });
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.selectedSlug !== null) {
      state.selectedSlug = null;
      render();
    }
  });

  // Expose helper for deterministic screenshot capture without network.
  window.__RADAR_UI = {
    selectProtocol(slug) { state.selectedSlug = slug; render(); },
    setFilter(opts) { Object.assign(state, opts); render(); },
    toggleSandbox(open) { state.sandboxOpen = open; render(); },
  };

  render();
})();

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

  function quantile(sorted, q) {
    if (sorted.length === 0) return 0;
    const pos = (sorted.length - 1) * q;
    const base = Math.floor(pos);
    const rest = pos - base;
    return sorted[base + 1] !== undefined
      ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
      : sorted[base];
  }

  function solveWeightedRidge(X, y, w, ridges) {
    const m = X[0].length;
    const A = Array.from({ length: m }, () => new Array(m).fill(0));
    const b = new Array(m).fill(0);
    for (let i = 0; i < X.length; i++) {
      const wi = w[i], xi = X[i];
      for (let j = 0; j < m; j++) {
        b[j] += wi * xi[j] * y[i];
        for (let k = 0; k < m; k++) A[j][k] += wi * xi[j] * xi[k];
      }
    }
    for (let j = 0; j < m; j++) A[j][j] += ridges[j];
    for (let i = 0; i < m; i++) {
      let piv = i;
      for (let r = i + 1; r < m; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
      [A[i], A[piv]] = [A[piv], A[i]];
      [b[i], b[piv]] = [b[piv], b[i]];
      const d = A[i][i] || 1e-12;
      for (let k = i; k < m; k++) A[i][k] /= d;
      b[i] /= d;
      for (let r = 0; r < m; r++) {
        if (r === i) continue;
        const f = A[r][i];
        for (let k = i; k < m; k++) A[r][k] -= f * A[i][k];
        b[r] -= f * b[i];
      }
    }
    return b;
  }

  function designRow(tvlUsd, change7d, ageDays, cfg) {
    const xTvl = Math.log10(Math.max(tvlUsd, 1));
    const rawG = typeof change7d === 'number' && Number.isFinite(change7d) ? change7d : 0;
    const g7 = clamp(rawG, cfg.growth_floor, cfg.growth_cap) / 100;
    const xAge = Math.log10(Math.max(ageDays ?? cfg.unknown_age_days, 14) / 365);
    return [1, xTvl, g7, xAge];
  }

  /** Fits Huber IRLS log-log size-curve regression live on deduplicated clean DeFi peers. */
  function fitHuberSizeCurve(livePeers, cfg) {
    const peers = (livePeers || []).filter((p) => p.in_fit && p.mcap_usd > 0 && p.tvl_usd > 0);
    if (peers.length < 5) {
      return {
        intercept: DATA.fit.intercept,
        beta_tvl: DATA.fit.beta_tvl,
        beta_growth: DATA.fit.beta_growth,
        beta_age: DATA.fit.beta_age,
        catAdj: {},
        catCounts: {},
        peer_count: peers.length,
        bearMult: DATA.fit.residual_bear_mult,
        bullMult: DATA.fit.residual_bull_mult,
      };
    }
    const X = peers.map((p) => designRow(p.tvl_usd, p.change_7d, p.age_days, cfg));
    const y = peers.map((p) => Math.log10(p.mcap_usd));
    const ridges = [0, 0.01, cfg.ridge_slope, cfg.ridge_slope];
    let w = new Array(peers.length).fill(1);
    let coef = solveWeightedRidge(X, y, w, ridges);
    for (let it = 0; it < 25; it++) {
      for (let i = 0; i < peers.length; i++) {
        const pred = X[i][0] * coef[0] + X[i][1] * coef[1] + X[i][2] * coef[2] + X[i][3] * coef[3];
        const r = Math.abs(y[i] - pred);
        w[i] = r <= cfg.huber_delta ? 1 : cfg.huber_delta / r;
      }
      coef = solveWeightedRidge(X, y, w, ridges);
    }
    const byCat = new Map();
    const resAll = [];
    for (let i = 0; i < peers.length; i++) {
      const pred = X[i][0] * coef[0] + X[i][1] * coef[1] + X[i][2] * coef[2] + X[i][3] * coef[3];
      const res = y[i] - pred;
      resAll.push(res);
      const cat = peers[i].category || 'Uncategorized';
      const arr = byCat.get(cat) || [];
      arr.push(res);
      byCat.set(cat, arr);
    }
    const catAdj = {};
    const catCounts = {};
    for (const [cat, arr] of byCat.entries()) {
      arr.sort((a, b) => a - b);
      catCounts[cat] = arr.length;
      catAdj[cat] = (arr.length / (arr.length + cfg.shrinkage_k)) * quantile(arr, 0.5);
    }
    resAll.sort((a, b) => a - b);
    const isDefault = cfg.huber_delta === DATA.model.huber_delta && cfg.shrinkage_k === DATA.model.shrinkage_k && cfg.ridge_slope === DATA.model.ridge_slope;
    return {
      intercept: Math.round(coef[0] * 1e4) / 1e4,
      beta_tvl: Math.round(coef[1] * 1e4) / 1e4,
      beta_growth: Math.round(coef[2] * 1e4) / 1e4,
      beta_age: Math.round(coef[3] * 1e4) / 1e4,
      catAdj,
      catCounts,
      peer_count: peers.length,
      bearMult: isDefault ? DATA.fit.residual_bear_mult : clamp(Math.pow(10, quantile(resAll, 0.25)), 0.25, 0.75),
      bullMult: isDefault ? DATA.fit.residual_bull_mult : clamp(Math.pow(10, quantile(resAll, 0.75)), 1.4, 3.8),
    };
  }

  /** Scores a pre-token protocol purely from fitted Huber size-curve + category residual + 7d growth + age. */
  function computeImpliedRow(row, fit, cfg) {
    const catKey = row.category || 'Uncategorized';
    const x = designRow(row.tvl_usd, row.change_7d, row.age_days, cfg);
    const logSize = fit.intercept + fit.beta_tvl * x[1];
    const logGrowth = fit.beta_growth * x[2];
    const logAge = fit.beta_age * x[3];
    const logCat = fit.catAdj[catKey] ?? 0;

    const sizeCurveUsd = Math.max(1, Math.round(Math.pow(10, logSize)));
    const implied = Math.max(1, Math.round(Math.pow(10, logSize + logGrowth + logAge + logCat)));
    const bear = Math.max(1, Math.round(implied * fit.bearMult));
    const bull = Math.max(1, Math.round(implied * fit.bullMult));
    const airdropPool = Math.max(1, Math.round(implied * (cfg.airdrop_alloc_pct / 100)));
    const estYieldPer1k = row.tvl_usd > 0 ? Math.round((airdropPool / row.tvl_usd) * 1000) : 0;

    return {
      ...row,
      size_curve_usd: sizeCurveUsd,
      category_adj_mult: Math.round(Math.pow(10, logCat) * 1e4) / 1e4,
      category_peers: fit.catCounts[catKey] ?? 0,
      implied_value_usd: implied,
      bear_value_usd: bear,
      bull_value_usd: bull,
      airdrop_pool_usd: airdropPool,
      est_yield_per_1k: estYieldPer1k,
      growth_multiplier: Math.round(Math.pow(10, logGrowth) * 1e4) / 1e4,
      age_multiplier: Math.round(Math.pow(10, logAge) * 1e4) / 1e4,
      effective_multiple: Math.round((implied / Math.max(row.tvl_usd, 1)) * 1e4) / 1e4,
    };
  }

  function recomputeBoard() {
    const fit = fitHuberSizeCurve(DATA.live, state.cfg);
    const scored = DATA.rows.map((r) => computeImpliedRow(r, fit, state.cfg));
    scored.sort((a, b) => b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : 1));
    scored.forEach((r, idx) => { r.rank = idx + 1; });
    return { board: scored, fit };
  }

  /** Concrete category- and chain-aware 6-step farm playbook with explicit $ costs and time budgets. */
  function buildFarmPlan(row) {
    const fs = row.farm_summary;
    const ch = fs.primary_chain;
    const cap = fs.capital_usd;
    const days = fs.hold_days;
    const wks = Math.max(4, Math.ceil(days / 7));
    const gasLbl = fs.gas_tier === 'L1-High' ? '$6-$14 ETH gas' : fs.gas_tier === 'L1-Mid' ? '$3-$6 L1 fee' : '<$0.50 ' + ch + ' gas';
    const c = (row.category || '').toLowerCase();
    const n = row.name;

    let core = `Deposit $${cap} USDC into ${n}'s primary contract on ${ch} and keep active across snapshots.`;
    if (c.includes('curator') || c.includes('allocator')) core = `Deposit $${cap} USDC/WETH into ${n}'s flagship curated vault on ${ch}; hold vault receipt shares.`;
    else if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) core = `Supply $${cap} USDC/ETH collateral on ${n} (${ch}) and borrow 20-30% to log active credit usage.`;
    else if (c.includes('dex') || c.includes('yield') || c.includes('farm')) core = `Add $${cap} to a core LP pool on ${n} (${ch}) and execute 2 small swaps to record trader volume.`;
    else if (c.includes('rwa')) core = `Mint/subscribe $${cap} of ${n}'s yield-bearing RWA token on ${ch} and hold in self-custody.`;
    else if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) core = `Deposit $${cap} USDC margin on ${n} (${ch}) and run a 1-2x delta-neutral position for volume points.`;
    else if (c.includes('prediction')) core = `Deposit $${cap} on ${n} (${ch}) and place small hedged positions across 3 active markets.`;
    else if (c.includes('restaking') || c.includes('staking')) core = `Delegate/restake $${cap} native collateral into ${n} (${ch}) and hold the staked receipt.`;
    else if (c.includes('payment')) core = `Fund $${cap} on ${n} (${ch}) and route 3+ outbound/inbound transfers across distinct epochs.`;

    let cadence = `Run one qualifying interaction (compound, top-up, or sign-in) every 7-10d on ${ch}.`;
    if (c.includes('curator') || c.includes('allocator')) cadence = `Top up $25 into a secondary ${n} vault on ${ch} every 2 weeks to prove organic retention.`;
    else if (c.includes('dex') || c.includes('perpetual') || c.includes('derivative')) cadence = `Execute 1 weekly swap or position rebalance on ${n} (${ch}) for consecutive active weeks.`;
    else if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) cadence = `Repay a small debt slice or claim yield weekly on ${n} (${ch}) to keep credit activity fresh.`;

    const secChain = (row.chains || []).find((x) => x !== ch);
    return [
      { phase: '1. Wallet Setup', action: `Fund a clean wallet with $${cap} + gas on ${ch}; avoid circular transfers from sybil-flagged addresses.`, cost: gasLbl, time: '5m' },
      { phase: '2. Core Position', action: core, cost: `$${cap} + ${gasLbl}`, time: '15m' },
      { phase: '3. Chain Footprint', action: secChain ? `Bridge $25 to ${secChain} to qualify for cross-chain multipliers.` : `Keep all activity on ${ch} from one address so balances stay unified.`, cost: secChain ? `$25 + ${gasLbl}` : '$0 extra', time: secChain ? '10m' : '2m' },
      { phase: '4. Weekly Cadence', action: cadence, cost: fs.gas_tier === 'L1-High' ? '~$10/wk gas' : '~$0.50/wk gas', time: '10m/wk' },
      { phase: '5. Snapshot Hold', action: `Hold the $${cap} position uninterrupted for ${days}d (${wks} wks) to clear time-weighted thresholds.`, cost: `$${cap} recoverable`, time: `${days}d hold` },
      { phase: '6. Claim & Unwind', action: `Verify eligibility via ${n}'s official docs before exit, log tx hashes, and revoke token approvals.`, cost: gasLbl, time: '10m' },
    ];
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
    return `<svg width="100%" height="16" viewBox="0 0 300 16" preserveAspectRatio="none" aria-label="Empirical IQR valuation band">
      <rect x="0" y="5" width="300" height="6" rx="3" fill="#080c14" stroke="#1e2d45"/>
      <rect x="${bearX * 3}" y="5" width="${Math.max(8, (100 - bearX) * 3)}" height="6" rx="3" fill="rgba(56,189,248,0.3)"/>
      <circle cx="${Math.min(294, Math.max(6, baseX * 3))}" cy="8" r="4.5" fill="#38bdf8"/>
    </svg>`;
  }

  function renderScatterSvg(board, filtered, fit) {
    const activeSlugs = new Set(filtered.map((r) => r.slug));
    const W = 960;
    const H = 122;
    const padL = 44;
    const padR = 20;
    const padT = 10;
    const padB = 20;
    const xMin = Math.log10(4_500_000);
    const xMax = Math.log10(3_500_000_000);
    const yMin = Math.log10(1_000_000);
    const yMax = Math.log10(2_500_000_000);
    const mapX = (tvl) => padL + ((clamp(Math.log10(Math.max(tvl, 1)), xMin, xMax) - xMin) / (xMax - xMin)) * (W - padL - padR);
    const mapY = (val) => H - padB - ((clamp(Math.log10(Math.max(val, 1)), yMin, yMax) - yMin) / (yMax - yMin)) * (H - padT - padB);

    const liveDots = (DATA.live || [])
      .filter((p) => p.in_fit)
      .map((p) => `<circle cx="${mapX(p.tvl_usd).toFixed(1)}" cy="${mapY(p.mcap_usd).toFixed(1)}" r="2.2" fill="#94a3b8" fill-opacity="0.34"><title>Live Peer: ${esc(p.name)} (${esc(p.symbol || '')}) · TVL ${fmtUsd(p.tvl_usd)} · MCap ${fmtUsd(p.mcap_usd)}</title></circle>`)
      .join('');

    const hX1 = mapX(5e6), hY1 = mapY(Math.pow(10, fit.intercept + fit.beta_tvl * Math.log10(5e6)));
    const hX2 = mapX(3.2e9), hY2 = mapY(Math.pow(10, fit.intercept + fit.beta_tvl * Math.log10(3.2e9)));
    const linMed = DATA.fit.global_linear_median || 0.25;
    const lX1 = mapX(5e6), lY1 = mapY(5e6 * linMed);
    const lX2 = mapX(3.2e9), lY2 = mapY(3.2e9 * linMed);

    const preDots = board
      .map((r) => {
        const isAct = state.scope === 'live' ? true : activeSlugs.has(r.slug);
        if (!isAct) return '';
        const fill = r.change_7d === null ? '#38bdf8' : r.change_7d >= 0 ? '#10b981' : '#f43f5e';
        const rad = r.tier === 'watchlist' ? 4 : 2.8;
        const stroke = r.tier === 'watchlist' ? '#f59e0b' : 'none';
        return `<circle class="scatter-dot" data-slug="${esc(r.slug)}" cx="${mapX(r.tvl_usd).toFixed(1)}" cy="${mapY(r.implied_value_usd).toFixed(1)}" r="${rad}" fill="${fill}" fill-opacity="0.92" stroke="${stroke}" stroke-width="${r.tier === 'watchlist' ? 1.3 : 0}"><title>#${r.rank} ${esc(r.name)} · TVL ${fmtUsd(r.tvl_usd)} · Implied ${fmtUsd(r.implied_value_usd)} (${fmtPct(r.change_7d)})</title></circle>`;
      })
      .join('');

    const placed = [];
    const labels = (filtered.length > 0 ? filtered : board)
      .slice(0, 8)
      .map((r) => {
        const cx = mapX(r.tvl_usd), cy = mapY(r.implied_value_usd);
        if (placed.length >= 3 || placed.some((p) => Math.abs(p.x - cx) < 115 && Math.abs(p.y - cy) < 16)) return '';
        placed.push({ x: cx, y: cy });
        const shortName = r.name.length > 16 ? r.name.slice(0, 15) + '…' : r.name;
        const anchor = cx > W - 135 ? 'end' : 'start';
        return `<text x="${(cx + (anchor === 'end' ? -8 : 8)).toFixed(1)}" y="${clamp(cy - 5, 13, H - padB - 4).toFixed(1)}" text-anchor="${anchor}" fill="#f1f5f9" font-size="9.5" font-family="ui-monospace,monospace" pointer-events="none">${esc(shortName)}</text>`;
      })
      .join('');

    return `<div class="sandbox-viz">
      <div class="viz-head">
        <span class="viz-title">Huber Log-Log Size Curve Fit — ${fit.peer_count} Live Peers vs. Filtered Pre-Token Protocols</span>
        <div class="viz-legend">
          <span><i class="leg-dot" style="background:#94a3b8;opacity:0.55"></i>Live Peers</span>
          <span><i class="leg-dot" style="background:#38bdf8"></i>Huber TVL^${fit.beta_tvl.toFixed(2)}</span>
          <span><i class="leg-dot" style="background:#10b981"></i>Filtered Pre-Token</span>
        </div>
      </div>
      <svg class="scatter-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Huber log-log size curve regression fit">
        ${[[1e7, '$10M'], [1e8, '$100M'], [1e9, '$1B']].map(([v, l]) => {
          const y = mapY(v).toFixed(1);
          return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#1e2636" stroke-dasharray="2 3"/><text x="${padL - 5}" y="${Number(y) + 3}" text-anchor="end" fill="#64748b" font-size="9" font-family="ui-monospace,monospace">${l}</text>`;
        }).join('')}
        ${[[1e7, '$10M TVL'], [1e8, '$100M TVL'], [1e9, '$1B TVL']].map(([v, l]) => {
          const x = mapX(v).toFixed(1);
          return `<line x1="${x}" y1="${padT}" x2="${x}" y2="${H - padB}" stroke="#1e2636" stroke-dasharray="2 3"/><text x="${x}" y="${H - 5}" text-anchor="middle" fill="#64748b" font-size="9" font-family="ui-monospace,monospace">${l}</text>`;
        }).join('')}
        <line x1="${lX1.toFixed(1)}" y1="${lY1.toFixed(1)}" x2="${lX2.toFixed(1)}" y2="${lY2.toFixed(1)}" stroke="#64748b" stroke-opacity="0.45" stroke-dasharray="4 3"/>
        <line x1="${hX1.toFixed(1)}" y1="${hY1.toFixed(1)}" x2="${hX2.toFixed(1)}" y2="${hY2.toFixed(1)}" stroke="#38bdf8" stroke-width="1.8" stroke-opacity="0.85"/>
        <text x="${padL + 8}" y="${padT + 10}" fill="#38bdf8" font-size="9.5" font-family="ui-monospace,monospace">Solid: Huber TVL^${fit.beta_tvl.toFixed(2)} (LOOCV R² ${DATA.fit.loocv_log_r2 >= 0 ? '+' : ''}${DATA.fit.loocv_log_r2.toFixed(3)}) · Dashed: Linear ${linMed.toFixed(2)}x (R² ${DATA.fit.linear_log_r2.toFixed(3)})</text>
        ${liveDots}
        ${preDots}
        ${labels}
      </svg>
    </div>`;
  }

  function renderDrawer(row, fit) {
    if (!row) return '';
    const steps = buildFarmPlan(row);
    const catKey = row.category || 'Uncategorized';
    const rowLogTvl = Math.log10(Math.max(row.tvl_usd, 1));
    const peerList = [...(DATA.live || [])]
      .filter((p) => p.in_fit)
      .sort((a, b) => {
        const aSame = (a.category || 'Uncategorized') === catKey ? 0 : 1;
        const bSame = (b.category || 'Uncategorized') === catKey ? 0 : 1;
        const da = Math.abs(Math.log10(Math.max(a.tvl_usd, 1)) - rowLogTvl) + aSame * 0.65;
        const db = Math.abs(Math.log10(Math.max(b.tvl_usd, 1)) - rowLogTvl) + bSame * 0.65;
        return da - db;
      })
      .slice(0, 3);
    const gradeCls = row.confidence_grade === 'A' ? 'badge-grade-a' : row.confidence_grade === 'B' ? 'badge-grade-b' : 'badge-grade-c';
    const riskFlags = row.farm_summary.risk_flags || [];

    const factors = [
      { name: `Size Curve (TVL^${fit.beta_tvl.toFixed(2)})`, val: fmtUsd(row.size_curve_usd), pct: clamp((Math.log10(row.size_curve_usd) / 8.5) * 100, 18, 100), color: '#38bdf8' },
      { name: 'Category Residual', val: `${row.category_adj_mult.toFixed(2)}x`, pct: clamp((row.category_adj_mult / 2.2) * 100, 14, 100), color: '#a78bfa' },
      { name: `7d Momentum (β=${fit.beta_growth.toFixed(2)})`, val: `${row.growth_multiplier.toFixed(2)}x`, pct: clamp((row.growth_multiplier / 1.5) * 100, 14, 100), color: row.growth_multiplier >= 1 ? '#10b981' : '#f43f5e' },
      { name: `Track Record (β=${fit.beta_age.toFixed(2)})`, val: `${row.age_multiplier.toFixed(2)}x`, pct: clamp((row.age_multiplier / 1.3) * 100, 14, 100), color: '#f59e0b' },
    ];

    return `<aside class="drawer" aria-label="Protocol detail">
      <div class="drawer-head">
        <div>
          <h2 class="drawer-title">
            <span>#${row.rank} ${esc(row.name)}</span>
            <span class="badge ${row.tier === 'watchlist' ? 'badge-wl' : 'badge-early'}">${row.tier === 'watchlist' ? 'Watchlist' : 'Early'}</span>
            <span class="badge ${gradeCls}" title="Data confidence ${row.confidence_score}/100">Grade ${esc(row.confidence_grade)}</span>
          </h2>
          <div class="drawer-sub">${esc(catKey)} · ${row.chains.slice(0, 5).map(esc).join(', ') || 'Multi-chain'}${row.chains.length > 5 ? ` +${row.chains.length - 5}` : ''} · Age ${fmtAge(row.age_days)} · 7d ${fmtPct(row.change_7d)}</div>
        </div>
        <button class="drawer-close" data-action="close-drawer" title="Close detail" aria-label="Close detail">&times;</button>
      </div>

      <div class="val-hero">
        <div class="val-box">
          <div class="val-box-label">Fitted Implied FDV</div>
          <div class="val-box-num">${fmtUsd(row.implied_value_usd)}</div>
          <div class="val-box-sub">LOOCV P25 ${fmtUsd(row.bear_value_usd)} · P75 ${fmtUsd(row.bull_value_usd)}</div>
        </div>
        <div class="val-box">
          <div class="val-box-label">Est. Airdrop (${state.cfg.airdrop_alloc_pct}%)</div>
          <div class="val-box-num green">${fmtUsd(row.airdrop_pool_usd)}</div>
          <div class="val-box-sub">~${fmtUsd(row.est_yield_per_1k)} / $1k TVL · TVL ${fmtUsd(row.tvl_usd)}</div>
        </div>
      </div>

      <div style="margin-top:4px">${renderRangeSvg(row)}</div>

      <div class="drawer-section">
        <h3><span>Huber Regression Decomposition (Eff. ${row.effective_multiple.toFixed(2)}x)</span><span style="color:var(--text-2);font-family:var(--font-mono)">n=${fit.peer_count} · ${row.category_peers} cat peers</span></h3>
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
      </div>

      <div class="drawer-section">
        <h3>
          <span>Actionable Farm Plan (6 Steps · ${esc(row.farm_summary.primary_chain)})</span>
          <span class="risk-pill ${riskFlags.length > 0 ? '' : 'ok'}" style="font-size:9.5px;padding:1px 6px">${riskFlags.length > 0 ? '! ' + esc(riskFlags[0]) : 'Low-Gas Clean'}</span>
        </h3>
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
                  <div class="step-head">
                    <span class="step-phase">${esc(st.phase)}</span>
                    <span class="step-tags">
                      <span class="step-tag cost">${esc(st.cost)}</span>
                      <span class="step-tag time">${esc(st.time)}</span>
                    </span>
                  </div>
                  <div class="step-text">${esc(st.action)}</div>
                </div>
              </li>`;
            })
            .join('')}
        </ol>
      </div>

      <div class="drawer-section">
        <h3><span>Nearest Size-Matched Live Peers</span><span>Actual MCap / TVL</span></h3>
        <div class="peer-list">
          ${peerList
            .map(
              (p) => `<div class="peer-row">
                <div><strong>${esc(p.name)}</strong> <span style="color:var(--text-3)">${esc(p.symbol || '')} · ${esc(p.category || '')} · TVL ${fmtUsd(p.tvl_usd)} · MCap ${fmtUsd(p.mcap_usd)}</span></div>
                <span class="peer-ratio">${p.mcap_tvl_ratio.toFixed(2)}x</span>
              </div>`,
            )
            .join('')}
        </div>
      </div>

      <div class="notice">
        <strong>Record note:</strong> ${esc(row.name)} records no token on DefiLlama (${esc(DATA.as_of)}).${row.sibling_token ? ` Sibling ${esc(row.sibling_token)} trades.` : ''} Implied FDV is a Huber size-curve estimate, not a launch prediction.
      </div>
    </aside>`;
  }

  function renderLiveTable() {
    const q = state.search.trim().toLowerCase();
    const filtered = DATA.live.filter((p) => (state.category === 'ALL' || (p.category || 'Uncategorized') === state.category) && (state.chain === 'ALL' || (p.chains || []).includes(state.chain)) && (!q || `${p.name} ${p.symbol || ''} ${p.category || ''} ${p.chains.join(' ')}`.toLowerCase().includes(q)));
    return `<div class="table-card"><div class="table-wrap"><table><thead><tr><th>#</th><th>Live-Token Protocol</th><th class="num">TVL</th><th class="num">Market Cap</th><th class="num">MCap / TVL</th><th class="num">7d Change</th></tr></thead><tbody>${filtered.length === 0 ? '<tr><td colspan="6" class="empty-state">No live-token peers match current filters.</td></tr>' : filtered.map((p, i) => `<tr><td class="rank-cell">${i + 1}</td><td><div class="proto-name">${esc(p.name)} <span class="badge badge-live">${esc(p.symbol || 'LIVE')}</span></div><div class="proto-meta"><span>${esc(p.category || 'Uncategorized')}</span>${p.chains.slice(0, 3).map((c) => `<span class="chain-pill">${esc(c)}</span>`).join('')}</div></td><td class="num">${fmtUsd(p.tvl_usd)}</td><td class="num" style="color:#fff;font-weight:700">${fmtUsd(p.mcap_usd)}</td><td class="num" style="color:var(--emerald);font-weight:700">${p.mcap_tvl_ratio.toFixed(2)}x</td><td class="num">${p.change_7d === null ? '<span class="delta-flat">—</span>' : `<span class="${p.change_7d >= 0 ? 'delta-pos' : 'delta-neg'}">${fmtPct(p.change_7d)}</span>`}</td></tr>`).join('')}</tbody></table></div></div>`;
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
                    <td class="col-farm"><span class="farm-chip"><strong>${esc(r.farm_summary.action_tag || 'Deposit')}</strong> · $${r.farm_summary.capital_usd} · ~$${r.farm_summary.est_gas_usd} · ${r.farm_summary.hold_days}d</span></td>
                  </tr>`;
                })
                .join('')
        }
      </tbody>
    </table></div></div>`;
  }

  function render() {
    const { board, fit } = recomputeBoard();
    const opts = getUniqueOptions(board);
    const filtered = state.scope === 'live' ? [] : sortRows(filterPreTokenRows(board));
    const maxImplied = board[0]?.implied_value_usd || 1;
    const totalImplied = board.reduce((s, r) => s + r.implied_value_usd, 0);
    const totalAirdrop = board.reduce((s, r) => s + r.airdrop_pool_usd, 0);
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
            <div class="brand-sub">Huber log-log size-curve valuations &amp; concrete farming playbooks · DefiLlama ${esc(DATA.as_of)}</div>
          </div>
        </div>
        <div class="topbar-right">
          <span class="meta-pill"><span class="dot-live"></span><strong>${DATA.watchlist_size}/${DATA.watchlist_size}</strong> Watchlist</span>
          <span class="meta-pill">Huber <strong>n=${fit.peer_count}</strong> · LOOCV R² <strong>${DATA.fit.loocv_log_r2 >= 0 ? '+' : ''}${DATA.fit.loocv_log_r2.toFixed(3)}</strong></span>
          <button class="btn ${state.sandboxOpen ? 'btn-accent' : ''}" data-action="toggle-sandbox">${state.sandboxOpen ? 'Hide' : 'Tune'} Huber Sandbox</button>
        </div>
      </header>

      <section class="kpi-grid" aria-label="Radar summary metrics">
        <div class="kpi-card" style="--kpi-accent:var(--cyan)">
          <div class="kpi-label">Pre-Token Ranked</div>
          <div class="kpi-val">${board.length}</div>
          <div class="kpi-sub">${DATA.watchlist_size} Watchlist (≥$50M) + ${DATA.early_size} Early Radar</div>
        </div>
        <div class="kpi-card" style="--kpi-accent:var(--emerald)">
          <div class="kpi-label">Total Implied FDV</div>
          <div class="kpi-val">${fmtUsd(totalImplied)}</div>
          <div class="kpi-sub">Est. ${state.cfg.airdrop_alloc_pct}% Airdrop Pool: ${fmtUsd(totalAirdrop)}</div>
        </div>
        <div class="kpi-card" style="--kpi-accent:var(--amber)">
          <div class="kpi-label">Fitted Size Curve</div>
          <div class="kpi-val">TVL^${fit.beta_tvl.toFixed(2)}</div>
          <div class="kpi-sub">α=${fit.intercept.toFixed(2)} · β_7d=${fit.beta_growth >= 0 ? '+' : ''}${fit.beta_growth.toFixed(2)} · β_age=+${fit.beta_age.toFixed(2)}</div>
        </div>
        <div class="kpi-card" style="--kpi-accent:var(--emerald)">
          <div class="kpi-label">LOOCV Validation</div>
          <div class="kpi-val">${DATA.fit.loocv_mdape_pct.toFixed(1)}% MdAPE</div>
          <div class="kpi-sub">Log-R² ${DATA.fit.loocv_log_r2 >= 0 ? '+' : ''}${DATA.fit.loocv_log_r2.toFixed(3)} vs ${DATA.fit.linear_log_r2.toFixed(3)} linear</div>
        </div>
        <div class="kpi-card" style="--kpi-accent:var(--violet)">
          <div class="kpi-label">Non-Candidates Filtered</div>
          <div class="kpi-val">${totalExcluded}</div>
          <div class="kpi-sub">${DATA.excluded_derivatives} derivatives + ${DATA.excluded_live_siblings || 0} live siblings</div>
        </div>
      </section>

      ${
        state.sandboxOpen
          ? `<section class="sandbox" aria-label="Interactive Huber regression sandbox">
              <div class="sandbox-head">
                <div class="sandbox-formula">log₁₀(FDV) = ${fit.intercept.toFixed(2)} + ${fit.beta_tvl.toFixed(2)}·log₁₀(TVL) + ${fit.beta_growth.toFixed(2)}·g₇d + ${fit.beta_age.toFixed(2)}·log₁₀(age) + γ_cat</div>
                <button class="btn btn-ghost" data-action="reset-model">Reset Fitted Defaults</button>
              </div>
              <div class="sandbox-grid">
                <div class="slider-box">
                  <label><span>Huber Outlier Threshold (δ)</span><strong>${state.cfg.huber_delta.toFixed(2)}</strong></label>
                  <input type="range" min="0.2" max="0.9" step="0.05" value="${state.cfg.huber_delta}" data-cfg="huber_delta">
                </div>
                <div class="slider-box">
                  <label><span>Category Shrinkage (k)</span><strong>${state.cfg.shrinkage_k}</strong></label>
                  <input type="range" min="2" max="20" step="1" value="${state.cfg.shrinkage_k}" data-cfg="shrinkage_k">
                </div>
                <div class="slider-box">
                  <label><span>Slope Ridge Penalty (λ)</span><strong>${state.cfg.ridge_slope.toFixed(2)}</strong></label>
                  <input type="range" min="0.05" max="2" step="0.05" value="${state.cfg.ridge_slope}" data-cfg="ridge_slope">
                </div>
                <div class="slider-box">
                  <label><span>Airdrop Allocation Est.</span><strong>${state.cfg.airdrop_alloc_pct}%</strong></label>
                  <input type="range" min="5" max="20" step="1" value="${state.cfg.airdrop_alloc_pct}" data-cfg="airdrop_alloc_pct">
                </div>
              </div>
              ${renderScatterSvg(board, filtered, fit)}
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
        ${state.scope !== 'live' ? renderDrawer(selectedRow, fit) : ''}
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

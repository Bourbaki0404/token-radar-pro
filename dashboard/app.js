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
    const bear = Math.max(1, Math.round(implied * 0.65));
    const bull = Math.max(1, Math.round(implied * 1.45));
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

  /** Concrete category- and chain-aware 6-step farm plan mirroring lib/model.ts buildFarmPlan. */
  function buildFarmStepsForRow(row) {
    const fs = row.farm_summary;
    const chain = fs.primary_chain;
    const capital = fs.capital_usd;
    const holdDays = fs.hold_days;
    const weeks = Math.max(4, Math.ceil(holdDays / 7));
    const gasLabel =
      fs.gas_tier === 'L1-High'
        ? '$6-$14 gas on Ethereum'
        : fs.gas_tier === 'L1-Mid'
          ? '$3-$6 network fee'
          : 'under $0.50 gas on ' + chain;

    const c = (row.category ?? '').toLowerCase();
    const n = row.name;
    let primary = `Deposit $${capital} of USDC into ${n}'s primary smart contract on ${chain} and keep the position active across snapshots.`;
    if (c.includes('curator') || c.includes('allocator')) {
      primary = `Deposit $${capital} of USDC or WETH into ${n}'s flagship curated vault on ${chain} and hold the vault receipt shares.`;
    } else if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
      primary = `Supply $${capital} of USDC or ETH as collateral on ${n} (${chain}) and borrow 20-30% against it to register active credit usage.`;
    } else if (c.includes('dex') || c.includes('yield') || c.includes('farm')) {
      primary = `Provide $${capital} in a core volatile or stable LP pool on ${n} (${chain}) and execute 2 small swaps to log trader volume.`;
    } else if (c.includes('rwa')) {
      primary = `Mint or subscribe to $${capital} of ${n}'s yield-bearing RWA token on ${chain} and retain the balance in your self-custody wallet.`;
    } else if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) {
      primary = `Deposit $${capital} of USDC margin on ${n} (${chain}) and open a delta-neutral or low-leverage (1-2x) position to accrue volume points.`;
    } else if (c.includes('payment')) {
      primary = `Fund a channel or wallet balance with $${capital} on ${n} (${chain}) and route at least 3 outbound/inbound transfers.`;
    } else if (c.includes('prediction')) {
      primary = `Deposit $${capital} on ${n} (${chain}) and take small hedged positions across 3 distinct active markets.`;
    } else if (c.includes('privacy')) {
      primary = `Shield $${capital} of stablecoins through ${n} on ${chain} and keep the shielded note intact across multiple epochs.`;
    }

    let recurring = `Perform one qualifying on-chain interaction (compound, partial top-up, or governance sign-in) every 7-10 days on ${chain}.`;
    if (c.includes('curator') || c.includes('allocator')) {
      recurring = `Rebalance or top up $25 into a secondary ${n} vault on ${chain} every 2 weeks to prove organic retention.`;
    } else if (c.includes('dex') || c.includes('perpetual') || c.includes('derivative')) {
      recurring = `Run one weekly swap or position rebalance on ${n} (${chain}) to maintain consecutive active weeks.`;
    } else if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
      recurring = `Repay a small portion of debt or claim accrued yield weekly on ${n} (${chain}) to keep on-chain activity fresh.`;
    }

    const secondaryChain = row.chains.find((ch) => ch !== chain);
    const multiText = secondaryChain
      ? `Secondary chain option: bridge $25 to ${secondaryChain} to qualify for cross-chain multipliers.`
      : `Keep all interactions on ${chain} from one consistent address so time-weighted balances are not fragmented.`;

    return [
      {
        phase: '1. Wallet Setup',
        action: `Create a dedicated farming wallet funded with $${capital} + gas on ${chain}; avoid circular transfers from sybil-flagged addresses.`,
        cost: `${gasLabel} for funding transfer`,
        time: '5 minutes',
      },
      {
        phase: '2. Core Position',
        action: primary,
        cost: `$${capital} working capital + ${gasLabel}`,
        time: '15 minutes',
      },
      {
        phase: '3. Chain Footprint',
        action: multiText,
        cost: secondaryChain ? `$25 capital + ${gasLabel}` : '$0 extra capital',
        time: secondaryChain ? '10 minutes' : '2 minutes',
      },
      {
        phase: '4. Weekly Cadence',
        action: recurring,
        cost: `~${fs.gas_tier === 'L1-High' ? '$8-$12' : '$0.40-$1.50'} gas / check-in`,
        time: '10 min / week',
      },
      {
        phase: '5. Snapshot Hold',
        action: `Maintain the $${capital} position uninterrupted for at least ${holdDays} days (${weeks} weeks) to clear time-weighted snapshot thresholds.`,
        cost: `$${capital} locked (recoverable)`,
        time: `${holdDays} days hold`,
      },
      {
        phase: '6. Claim & Unwind',
        action: `Verify points/eligibility only via ${n}'s official docs before withdrawing, log every tx hash, and revoke unused token approvals.`,
        cost: `${gasLabel} for exit`,
        time: '10 minutes',
      },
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

  function renderDrawer(row) {
    if (!row) return '';
    const steps = buildFarmStepsForRow(row);
    const catKey = row.category || 'Uncategorized';
    const comp = DATA.category_comps[catKey];
    const sameCatPeers = DATA.live
      .filter((p) => (p.category || 'Uncategorized') === catKey)
      .slice(0, 4);
    const peerList = sameCatPeers.length > 0 ? sameCatPeers : DATA.live.slice(0, 4);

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
            <span class="badge ${row.tier === 'watchlist' ? 'badge-wl' : 'badge-early'}">${row.tier === 'watchlist' ? 'Watchlist' : 'Early Radar'}</span>
          </h2>
          <div class="drawer-sub">${esc(catKey)} · ${row.chains.slice(0, 5).map(esc).join(', ') || 'Multi-chain'}${row.chains.length > 5 ? ` +${row.chains.length - 5} chains` : ''} · Age ${fmtAge(row.age_days)}</div>
        </div>
        <button class="drawer-close" data-action="close-drawer" title="Close detail" aria-label="Close detail">&times;</button>
      </div>

      <div class="val-hero">
        <div class="val-box">
          <div class="val-box-label">Implied Launch Value</div>
          <div class="val-box-num">${fmtUsd(row.implied_value_usd)}</div>
          <div class="val-box-sub">Bear ${fmtUsd(row.bear_value_usd)} · Bull ${fmtUsd(row.bull_value_usd)}</div>
        </div>
        <div class="val-box">
          <div class="val-box-label">Est. Airdrop (${state.cfg.airdrop_alloc_pct}%)</div>
          <div class="val-box-num green">${fmtUsd(row.airdrop_pool_usd)}</div>
          <div class="val-box-sub">~${fmtUsd(row.est_yield_per_1k)} per $1k TVL · TVL ${fmtUsd(row.tvl_usd)}</div>
        </div>
      </div>

      <div style="margin-top:8px">${renderRangeSvg(row)}</div>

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
        <div style="font-size:11px;color:var(--text-3);margin-top:6px">
          ${
            comp && comp.peer_count > 0
              ? `Category multiple calibrated from ${comp.peer_count} live ${esc(catKey)} peers (raw median ${comp.raw_median.toFixed(2)}x, shrunk toward ${DATA.global_comp_median.toFixed(2)}x global median).`
              : `No live peers in ${esc(catKey)}; using global live median (${DATA.global_comp_median.toFixed(2)}x across ${DATA.live_peer_count} live protocols).`
          }
        </div>
      </div>

      <div class="drawer-section">
        <h3>Actionable Farm Plan (${steps.length} Steps)</h3>
        <div class="farm-kpis">
          <div class="farm-kpi"><span>Capital</span><strong>$${row.farm_summary.capital_usd}</strong></div>
          <div class="farm-kpi"><span>Est. Gas</span><strong>~$${row.farm_summary.est_gas_usd}</strong></div>
          <div class="farm-kpi"><span>Hold</span><strong>${row.farm_summary.hold_days}d</strong></div>
          <div class="farm-kpi"><span>Chain</span><strong>${esc(row.farm_summary.primary_chain)}</strong></div>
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
        <strong>Record note:</strong> ${esc(row.name)} records no token on DefiLlama as of ${esc(DATA.as_of)} (null mcap, CoinGecko id, and symbol). Implied value is a model estimate from snapshot metrics, not a guarantee of a token launch.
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
    const th = (key, label, isNum) => {
      const active = state.sortKey === key;
      const arrow = active ? (state.sortDir === 'desc' ? ' ↓' : ' ↑') : '';
      return `<th class="sortable ${isNum ? 'num' : ''} ${active ? 'sorted' : ''}" data-sort="${key}">${label}${arrow}</th>`;
    };

    return `<div class="table-card"><div class="table-wrap"><table>
      <thead><tr>
        ${th('rank', '#', false)}
        ${th('name', 'Pre-Token Protocol', false)}
        ${th('tvl_usd', 'TVL', true)}
        ${th('change_7d', '7d Δ', true)}
        ${th('age_days', 'Age', true)}
        ${th('effective_multiple', 'Mult', true)}
        ${th('implied_value_usd', 'Implied Launch Value', true)}
        ${th('est_yield_per_1k', 'Est. / $1k', true)}
        <th>Farm Plan</th>
      </tr></thead>
      <tbody>
        ${
          rows.length === 0
            ? '<tr><td colspan="9" class="empty-state">No pre-token protocols match your filters. Click Reset to view all 198 ranked rows.</td></tr>'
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
                    <td class="num" style="color:var(--text-2)">${fmtAge(r.age_days)}</td>
                    <td class="num" style="color:var(--text-2)">${r.effective_multiple.toFixed(2)}x</td>
                    <td class="num">
                      <div class="val-main">${fmtUsd(r.implied_value_usd)}</div>
                      <div class="val-bar-track"><div class="val-bar-fill" style="width:${pctBar}%"></div></div>
                      <div class="val-range">${fmtUsd(r.bear_value_usd)} – ${fmtUsd(r.bull_value_usd)}</div>
                    </td>
                    <td class="num"><span class="yield-pill">${fmtUsd(r.est_yield_per_1k)}</span></td>
                    <td><span class="farm-chip"><strong>$${r.farm_summary.capital_usd}</strong> · ${r.farm_summary.hold_days}d · ${esc(r.farm_summary.primary_chain)}</span></td>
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
    if (state.category !== 'ALL') chips.push(`Category: ${state.category}`);
    if (state.chain !== 'ALL') chips.push(`Chain: ${state.chain}`);
    if (state.momentum !== 'ALL') chips.push(`7d: ${state.momentum}`);
    if (state.search.trim()) chips.push(`Query: "${state.search.trim()}"`);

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
          <div class="kpi-label">Derivatives Filtered</div>
          <div class="kpi-val">${DATA.excluded_derivatives}</div>
          <div class="kpi-sub">Wrapped, staked, bridged &amp; CEX excluded</div>
        </div>
        <div class="kpi-card" style="--kpi-accent:var(--emerald)">
          <div class="kpi-label">Top 7d Momentum</div>
          <div class="kpi-val">${topMover ? fmtPct(topMover.change_7d) : '—'}</div>
          <div class="kpi-sub">${topMover ? esc(topMover.name) + ' · TVL ' + fmtUsd(topMover.tvl_usd) : 'No 7d signal'}</div>
        </div>
      </section>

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
        <span>Click any row to inspect valuation waterfall &amp; 6-step farm plan</span>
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

    ROOT.querySelectorAll('tr[data-slug]').forEach((el) => {
      el.addEventListener('click', () => {
        const slug = el.getAttribute('data-slug');
        state.selectedSlug = state.selectedSlug === slug ? null : slug;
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
        state.search = '';
        state.category = 'ALL';
        state.chain = 'ALL';
        state.momentum = 'ALL';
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

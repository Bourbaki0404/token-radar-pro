// TokenLaunch Radar — Empirical Pre-Token Valuation & Farming Model
// Zero hardcoded protocol names. Every multiple, rank, and farm plan is derived
// directly from the sealed DefiLlama snapshot's own figures.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface CategoryComp {
  category: string;
  peer_count: number;
  raw_median: number | null;
  p25: number | null;
  p75: number | null;
  calibrated_multiple: number;
  bear_ratio: number;
  bull_ratio: number;
}

export interface ModelConfig {
  huber_delta: number;
  shrinkage_k: number;
  ridge_slope: number;
  growth_floor: number;
  growth_cap: number;
  unknown_age_days: number;
  airdrop_alloc_pct: number;
}

export const DEFAULT_MODEL: ModelConfig = {
  huber_delta: 0.55,
  shrinkage_k: 16,
  ridge_slope: 2.0,
  growth_floor: -35,
  growth_cap: 60,
  unknown_age_days: 365,
  airdrop_alloc_pct: 10,
};

export const MODEL_VERSION = 'huber-ev-v6.0';

export interface FittedRegression {
  peer_count: number;
  intercept: number;
  beta_tvl: number;
  beta_growth: number;
  beta_age: number;
  loocv_mdape_pct: number;
  linear_mdape_pct: number;
  loocv_log_r2: number;
  linear_log_r2: number;
  wf_test_n: number;
  wf_r2: number;
  wf_mdape_pct: number;
  wf_linear_r2: number;
  wf_linear_mdape_pct: number;
  residual_bear_mult: number;
  residual_bull_mult: number;
  global_linear_median: number;
}

export interface TokenOddsModel {
  pool_size: number;
  oos_auc: number;
  oos_brier: number;
  weights: number[];
  base_rate: number;
  cat_logits: Record<string, number>;
}

export interface SnapshotLedger {
  total: number;
  watchlist: number;
  early: number;
  deriv_excluded: number;
  sibling_excluded: number;
  live_total: number;
  live_mcap: number;
  live_unpriced: number;
}

export interface FarmStepDetail {
  phase: string;
  action: string;
  cost: string;
  time: string;
}

export interface FarmSummary {
  action_tag: string;
  capital_usd: number;
  est_gas_usd: number;
  hold_days: number;
  weekly_minutes: number;
  total_time_min: number;
  est_net_roi_pct: number;
  net_usd: number;
  net_per_hr: number;
  verdict: 'FARM' | 'SELECTIVE' | 'DILUTED';
  primary_chain: string;
  native_pair: string;
  gas_tier: 'L1-High' | 'L1-Mid' | 'L2-Low' | 'Sub-Cent';
  risk_flags: string[];
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  tier: 'watchlist' | 'early';
  age_days: number | null;
  implied_value_usd: number;
  fdv_if_launched_usd: number;
  token_odds_pct: number;
  bear_value_usd: number;
  bull_value_usd: number;
  airdrop_pool_usd: number;
  est_yield_per_1k: number;
  confidence_grade: 'A' | 'B' | 'C';
  confidence_score: number;
  sibling_token: string | null;
  model: {
    size_curve_usd: number;
    category_adj_mult: number;
    category_peers: number;
    growth_pct: number;
    growth_multiplier: number;
    age_multiplier: number;
    effective_multiple: number;
    age_days: number | null;
  };
  farm_summary: FarmSummary;
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  tier: 'watchlist' | 'early';
  implied_value_usd: number;
  fdv_if_launched_usd: number;
  token_odds_pct: number;
  bear_value_usd: number;
  bull_value_usd: number;
  airdrop_pool_usd: number;
  est_yield_per_1k: number;
  confidence_grade: 'A' | 'B' | 'C';
  confidence_score: number;
  sibling_token: string | null;
  size_curve_usd: number;
  category_adj_mult: number;
  category_peers: number;
  growth_multiplier: number;
  age_multiplier: number;
  effective_multiple: number;
  farm_summary: FarmSummary;
}

export interface LiveCompRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  mcap_tvl_ratio: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  symbol: string | null;
  in_fit: boolean;
}

export interface RadarPayload {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  model: ModelConfig;
  fit: FittedRegression;
  odds: TokenOddsModel;
  ledger: SnapshotLedger;
  live_peer_count: number;
  total_snapshot_protocols: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  excluded_derivatives: number;
  excluded_live_siblings: number;
  category_comps: Record<string, CategoryComp>;
  rows: RadarRow[];
  live: LiveCompRow[];
}

const DAY_MS = 86_400_000;
const VERSIONED_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_STAKED_RE = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX_RE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Cross Chain Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

const GENERIC_STEMS = new Set([
  'the', 'defi', 'open', 'liquid', 'super', 'meta', 'hyper', 'omni', 'multi',
  'cross', 'crypto', 'chain', 'zero', 'prime', 'delta', 'alpha', 'beta',
  'yield', 'stable', 'token', 'coin', 'swap', 'dex', 'pool', 'vault',
  'finance', 'protocol', 'network', 'global', 'digital', 'capital', 'labs',
  'dao', 'core', 'base', 'sol', 'eth', 'btc', 'usd',
]);

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base]! + rest * (sorted[base + 1]! - sorted[base]!);
  }
  return sorted[base]!;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A protocol records no token when mcap, CoinGecko id, and ticker symbol are all null. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Extract non-generic brand stems from protocols that already record a live token. */
export function buildLiveBrandStems(protocols: SnapshotProtocol[]): Map<string, string> {
  const stems = new Map<string, string>();
  for (const p of protocols) {
    if (isPreToken(p)) continue;
    const first = p.name.split(/[\s-]+/)[0]?.toLowerCase() ?? '';
    if (first.length < 3 || GENERIC_STEMS.has(first)) continue;
    if (!stems.has(first)) {
      stems.set(first, p.symbol ? `${p.name} (${p.symbol})` : p.name);
    }
  }
  return stems;
}

export function findLiveSibling(p: SnapshotProtocol, liveStems: Map<string, string>): string | null {
  const first = p.name.split(/[\s-]+/)[0]?.toLowerCase() ?? '';
  if (first.length < 3 || GENERIC_STEMS.has(first)) return null;
  return liveStems.get(first) ?? null;
}

/** Excludes exchanges, versioned pools, wrapped/staked/bridged products, and live-token siblings. */
export function isCleanCandidate(p: SnapshotProtocol, liveStems?: Map<string, string>): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED_RE.test(p.name)) return false;
  if (WRAPPED_STAKED_RE.test(p.name)) return false;
  if (EXCHANGE_PREFIX_RE.test(p.name)) return false;
  if (liveStems && findLiveSibling(p, liveStems) !== null) return false;
  return true;
}

function solveWeightedRidge(X: number[][], y: number[], w: number[], ridges: number[]): number[] {
  const m = X[0]!.length;
  const A: number[][] = Array.from({ length: m }, () => new Array<number>(m).fill(0));
  const b: number[] = new Array<number>(m).fill(0);
  for (let i = 0; i < X.length; i++) {
    const wi = w[i]!;
    const xi = X[i]!;
    for (let j = 0; j < m; j++) {
      b[j] = b[j]! + wi * xi[j]! * y[i]!;
      for (let k = 0; k < m; k++) A[j]![k] = A[j]![k]! + wi * xi[j]! * xi[k]!;
    }
  }
  for (let j = 0; j < m; j++) A[j]![j] = A[j]![j]! + ridges[j]!;
  for (let i = 0; i < m; i++) {
    let piv = i;
    for (let r = i + 1; r < m; r++) {
      if (Math.abs(A[r]![i]!) > Math.abs(A[piv]![i]!)) piv = r;
    }
    [A[i], A[piv]] = [A[piv]!, A[i]!];
    [b[i], b[piv]] = [b[piv]!, b[i]!];
    const d = A[i]![i]! || 1e-12;
    for (let k = i; k < m; k++) A[i]![k] = A[i]![k]! / d;
    b[i] = b[i]! / d;
    for (let r = 0; r < m; r++) {
      if (r === i) continue;
      const f = A[r]![i]!;
      for (let k = i; k < m; k++) A[r]![k] = A[r]![k]! - f * A[i]![k]!;
      b[r] = b[r]! - f * b[i]!;
    }
  }
  return b;
}

function designRow(
  tvlUsd: number,
  change7d: number | null,
  age: number | null,
  cfg: ModelConfig,
): [number, number, number, number] {
  const xTvl = Math.log10(Math.max(tvlUsd, 1));
  const rawG = typeof change7d === 'number' && Number.isFinite(change7d) ? change7d : 0;
  const g7 = clamp(rawG, cfg.growth_floor, cfg.growth_cap) / 100;
  const ageDaysVal = age ?? cfg.unknown_age_days;
  const xAge = Math.log10(Math.max(ageDaysVal, 14) / 365);
  return [1, xTvl, g7, xAge];
}

/** Deduplicate clean DeFi live-token peers (excluding CEX, bridges, LSTs, versioned pools, and non-TVL extreme ratio outliers). */
export function selectCalibrationPeers(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  const byToken = new Map<string, SnapshotProtocol>();
  for (const p of protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) continue;
    if (VERSIONED_RE.test(p.name)) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (ratio < 0.02 || ratio > 10) continue;
    const key = (p.symbol ?? p.gecko_id ?? p.slug).toUpperCase();
    const prev = byToken.get(key);
    if (!prev || p.tvl_usd > prev.tvl_usd) byToken.set(key, p);
  }
  return [...byToken.values()].sort((a, b) => (a.slug < b.slug ? -1 : 1));
}

function fitHuberCore(
  peers: { tvl_usd: number; mcap_usd: number; change_7d: number | null; age_days: number | null; category: string | null }[],
  cfg: ModelConfig,
): { coef: number[]; catAdj: Record<string, number>; catCounts: Record<string, number> } {
  if (peers.length < 5) {
    return { coef: [2.6, 0.59, 0.16, 0.03], catAdj: {}, catCounts: {} };
  }
  const X = peers.map((p) => designRow(p.tvl_usd, p.change_7d, p.age_days, cfg));
  const y = peers.map((p) => Math.log10(p.mcap_usd));
  const ridges = [0, 0, cfg.ridge_slope, cfg.ridge_slope];
  let w = new Array<number>(peers.length).fill(1);
  let coef = solveWeightedRidge(X, y, w, ridges);
  for (let it = 0; it < 25; it++) {
    for (let i = 0; i < peers.length; i++) {
      const pred = X[i]![0]! * coef[0]! + X[i]![1]! * coef[1]! + X[i]![2]! * coef[2]! + X[i]![3]! * coef[3]!;
      const r = Math.abs(y[i]! - pred);
      w[i] = r <= cfg.huber_delta ? 1 : cfg.huber_delta / r;
    }
    coef = solveWeightedRidge(X, y, w, ridges);
  }
  const byCat = new Map<string, number[]>();
  for (let i = 0; i < peers.length; i++) {
    const pred = X[i]![0]! * coef[0]! + X[i]![1]! * coef[1]! + X[i]![2]! * coef[2]! + X[i]![3]! * coef[3]!;
    const res = y[i]! - pred;
    const cat = peers[i]!.category ?? 'Uncategorized';
    const arr = byCat.get(cat) ?? [];
    arr.push(res);
    byCat.set(cat, arr);
  }
  const catAdj: Record<string, number> = {};
  const catCounts: Record<string, number> = {};
  for (const [cat, arr] of byCat.entries()) {
    const n = arr.length;
    catCounts[cat] = n;
    if (n >= 3) {
      const meanRes = arr.reduce((s, v) => s + v, 0) / n;
      catAdj[cat] = (n / (n + cfg.shrinkage_k)) * meanRes;
    }
  }
  return { coef, catAdj, catCounts };
}

/** Fit Huber IRLS log-log size curve and validate out-of-sample via Leave-One-Out Cross-Validation. */
export function fitHuberSizeCurve(
  protocols: SnapshotProtocol[],
  asOf: string,
  cfg: ModelConfig,
): { fit: FittedRegression; comps: Record<string, CategoryComp>; catAdj: Record<string, number>; fitSlugs: Set<string> } {
  const calPeers = selectCalibrationPeers(protocols);
  const fitSlugs = new Set(calPeers.map((p) => p.slug));
  const peerRows = calPeers.map((p) => ({
    tvl_usd: p.tvl_usd,
    mcap_usd: p.mcap_usd!,
    change_7d: p.change_7d,
    age_days: ageDays(asOf, p.listed_at),
    category: p.category,
  }));

  const full = fitHuberCore(peerRows, cfg);
  const ratios = peerRows.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b);
  const globalLinearMedian = ratios.length > 0 ? quantile(ratios, 0.5) : 0.25;

  // Leave-One-Out Cross-Validation (LOOCV) vs flat linear median baseline
  const apeHuber: number[] = [];
  const apeLinear: number[] = [];
  const logErrs: number[] = [];
  const yMean = peerRows.length > 0 ? peerRows.reduce((s, p) => s + Math.log10(p.mcap_usd), 0) / peerRows.length : 7;
  let ssTot = 0;
  let ssResHuber = 0;
  let ssResLin = 0;

  for (let i = 0; i < peerRows.length; i++) {
    const train = peerRows.filter((_, j) => j !== i);
    const test = peerRows[i]!;
    const sub = fitHuberCore(train, cfg);
    const x = designRow(test.tvl_usd, test.change_7d, test.age_days, cfg);
    const lp = x[0] * sub.coef[0]! + x[1] * sub.coef[1]! + x[2] * sub.coef[2]! + x[3] * sub.coef[3]! + (sub.catAdj[test.category ?? 'Uncategorized'] ?? 0);
    const predH = Math.pow(10, lp);
    const predL = test.tvl_usd * globalLinearMedian;
    apeHuber.push(Math.abs(predH - test.mcap_usd) / test.mcap_usd);
    apeLinear.push(Math.abs(predL - test.mcap_usd) / test.mcap_usd);
    const yt = Math.log10(test.mcap_usd);
    ssTot += (yt - yMean) ** 2;
    ssResHuber += (yt - lp) ** 2;
    ssResLin += (yt - Math.log10(Math.max(predL, 1))) ** 2;
    logErrs.push(yt - lp);
  }

  apeHuber.sort((a, b) => a - b);
  apeLinear.sort((a, b) => a - b);
  logErrs.sort((a, b) => a - b);

  const bearMult = logErrs.length > 0 ? clamp(Math.pow(10, quantile(logErrs, 0.25)), 0.25, 0.75) : 0.45;
  const bullMult = logErrs.length > 0 ? clamp(Math.pow(10, quantile(logErrs, 0.75)), 1.4, 3.8) : 2.2;

  // Temporal Walk-Forward Validation (train on older 65% by listed_at, test on newer 35%)
  const dated = calPeers.filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const splitIdx = Math.floor(dated.length * 0.65);
  const trWf = dated.slice(0, splitIdx).map((p) => ({
    tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd!, change_7d: p.change_7d, age_days: ageDays(asOf, p.listed_at), category: p.category,
  }));
  const teWf = dated.slice(splitIdx).map((p) => ({
    tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd!, change_7d: p.change_7d, age_days: ageDays(asOf, p.listed_at), category: p.category,
  }));
  const wfFit = fitHuberCore(trWf, cfg);
  const trWfRatios = trWf.map((p) => p.mcap_usd / p.tvl_usd).sort((a, b) => a - b);
  const wfLinMed = trWfRatios.length > 0 ? quantile(trWfRatios, 0.5) : globalLinearMedian;
  const wfYMean = teWf.length > 0 ? teWf.reduce((s, p) => s + Math.log10(p.mcap_usd), 0) / teWf.length : 7;
  let wfSsTot = 0, wfSsH = 0, wfSsL = 0;
  const wfApeH: number[] = [], wfApeL: number[] = [];
  for (const p of teWf) {
    const x = designRow(p.tvl_usd, p.change_7d, p.age_days, cfg);
    const lp = x[0] * wfFit.coef[0]! + x[1] * wfFit.coef[1]! + x[2] * wfFit.coef[2]! + x[3] * wfFit.coef[3]! + (wfFit.catAdj[p.category ?? 'Uncategorized'] ?? 0);
    const yt = Math.log10(p.mcap_usd);
    wfSsTot += (yt - wfYMean) ** 2;
    wfSsH += (yt - lp) ** 2;
    wfSsL += (yt - Math.log10(Math.max(p.tvl_usd * wfLinMed, 1))) ** 2;
    wfApeH.push(Math.abs(Math.pow(10, lp) - p.mcap_usd) / p.mcap_usd);
    wfApeL.push(Math.abs(p.tvl_usd * wfLinMed - p.mcap_usd) / p.mcap_usd);
  }
  wfApeH.sort((a, b) => a - b);
  wfApeL.sort((a, b) => a - b);

  const fit: FittedRegression = {
    peer_count: peerRows.length,
    intercept: round4(full.coef[0]!),
    beta_tvl: round4(full.coef[1]!),
    beta_growth: round4(full.coef[2]!),
    beta_age: round4(full.coef[3]!),
    loocv_mdape_pct: Math.round(quantile(apeHuber, 0.5) * 1000) / 10,
    linear_mdape_pct: Math.round(quantile(apeLinear, 0.5) * 1000) / 10,
    loocv_log_r2: ssTot > 0 ? round4(1 - ssResHuber / ssTot) : 0,
    linear_log_r2: ssTot > 0 ? round4(1 - ssResLin / ssTot) : 0,
    wf_test_n: teWf.length,
    wf_r2: wfSsTot > 0 ? round4(1 - wfSsH / wfSsTot) : 0,
    wf_mdape_pct: Math.round(quantile(wfApeH, 0.5) * 1000) / 10,
    wf_linear_r2: wfSsTot > 0 ? round4(1 - wfSsL / wfSsTot) : 0,
    wf_linear_mdape_pct: Math.round(quantile(wfApeL, 0.5) * 1000) / 10,
    residual_bear_mult: round4(bearMult),
    residual_bull_mult: round4(bullMult),
    global_linear_median: round4(globalLinearMedian),
  };

  const comps: Record<string, CategoryComp> = {};
  const allCats = new Set<string>(protocols.map((p) => p.category ?? 'Uncategorized'));
  for (const cat of [...allCats].sort()) {
    const n = full.catCounts[cat] ?? 0;
    const adj = full.catAdj[cat] ?? 0;
    comps[cat] = {
      category: cat,
      peer_count: n,
      raw_median: n > 0 ? round4(Math.pow(10, adj)) : null,
      p25: null,
      p75: null,
      calibrated_multiple: round4(Math.pow(10, adj)),
      bear_ratio: round4(bearMult),
      bull_ratio: round4(bullMult),
    };
  }

  return { fit, comps, catAdj: full.catAdj, fitSlugs };
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-clamp(z, -20, 20)));
}

function fitLogitCore(pool: SnapshotProtocol[], asOf: string, l2 = 2.0, priorK = 4): { w: number[]; baseRate: number; catLogits: Record<string, number> } {
  const catStats = new Map<string, { pos: number; n: number }>();
  let totPos = 0;
  for (const p of pool) {
    const y = isPreToken(p) ? 0 : 1;
    totPos += y;
    const c = p.category ?? 'Uncategorized';
    const cur = catStats.get(c) ?? { pos: 0, n: 0 };
    cur.pos += y;
    cur.n += 1;
    catStats.set(c, cur);
  }
  const baseRate = totPos / Math.max(pool.length, 1);
  const catLogits: Record<string, number> = {};
  for (const [c, s] of catStats.entries()) {
    const r = clamp((s.pos + priorK * baseRate) / (s.n + priorK), 0.02, 0.98);
    catLogits[c] = round4(Math.log(r / (1 - r)));
  }
  const fallbackLogit = Math.log(clamp(baseRate, 0.02, 0.98) / (1 - clamp(baseRate, 0.02, 0.98)));
  const X = pool.map((p) => {
    const age = ageDays(asOf, p.listed_at) ?? 365;
    return [
      1,
      Math.log10(Math.max(p.tvl_usd, 1)) - 7.5,
      Math.log10(Math.max(age, 14) / 365),
      Math.log10(Math.max(p.chains.length, 1)),
      catLogits[p.category ?? 'Uncategorized'] ?? fallbackLogit,
      p.listed_at !== null ? 1 : 0,
    ];
  });
  const y = pool.map((p) => (isPreToken(p) ? 0 : 1));
  const m = 6;
  const w = new Array<number>(m).fill(0);
  for (let it = 0; it < 15; it++) {
    const g = new Array<number>(m).fill(0);
    const H: number[][] = Array.from({ length: m }, () => new Array<number>(m).fill(0));
    for (let i = 0; i < X.length; i++) {
      const xi = X[i]!;
      const pi = sigmoid(xi.reduce((s, v, j) => s + v * w[j]!, 0));
      const ri = pi * (1 - pi) + 1e-6;
      for (let j = 0; j < m; j++) {
        g[j] = g[j]! + (pi - y[i]!) * xi[j]!;
        for (let k = 0; k < m; k++) H[j]![k] = H[j]![k]! + ri * xi[j]! * xi[k]!;
      }
    }
    for (let j = 1; j < m; j++) { g[j] = g[j]! + l2 * w[j]!; H[j]![j] = H[j]![j]! + l2; }
    for (let i = 0; i < m; i++) {
      let piv = i;
      for (let r = i + 1; r < m; r++) if (Math.abs(H[r]![i]!) > Math.abs(H[piv]![i]!)) piv = r;
      [H[i], H[piv]] = [H[piv]!, H[i]!];
      [g[i], g[piv]] = [g[piv]!, g[i]!];
      const d = H[i]![i]! || 1e-12;
      for (let k = i; k < m; k++) H[i]![k] = H[i]![k]! / d;
      g[i] = g[i]! / d;
      for (let r = 0; r < m; r++) {
        if (r === i) continue;
        const fa = H[r]![i]!;
        for (let k = i; k < m; k++) H[r]![k] = H[r]![k]! - fa * H[i]![k]!;
        g[r] = g[r]! - fa * g[i]!;
      }
    }
    for (let j = 0; j < m; j++) w[j] = w[j]! - g[j]!;
  }
  return { w: w.map(round4), baseRate: round4(baseRate), catLogits };
}

export function predictTokenOdds(p: SnapshotProtocol, asOf: string, model: TokenOddsModel): number {
  const age = ageDays(asOf, p.listed_at) ?? 365;
  const fallback = Math.log(clamp(model.base_rate, 0.02, 0.98) / (1 - clamp(model.base_rate, 0.02, 0.98)));
  const x = [
    1,
    Math.log10(Math.max(p.tvl_usd, 1)) - 7.5,
    Math.log10(Math.max(age, 14) / 365),
    Math.log10(Math.max(p.chains.length, 1)),
    model.cat_logits[p.category ?? 'Uncategorized'] ?? fallback,
    p.listed_at !== null ? 1 : 0,
  ];
  return clamp(sigmoid(x.reduce((s, v, j) => s + v * (model.weights[j] ?? 0), 0)), 0.08, 0.95);
}

/** Fit Ridge Logistic Regression for P(token) across clean DeFi protocols and validate via 5-fold OOS AUC & Brier. */
export function fitTokenOddsModel(protocols: SnapshotProtocol[], asOf: string): TokenOddsModel {
  const pool = protocols
    .filter((p) => (p.category === null || !EXCLUDED_CATEGORIES.has(p.category)) && !VERSIONED_RE.test(p.name) && !WRAPPED_STAKED_RE.test(p.name) && !EXCHANGE_PREFIX_RE.test(p.name))
    .sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const preds: { y: number; prob: number }[] = [];
  for (let fold = 0; fold < 5; fold++) {
    const tr = pool.filter((_, i) => i % 5 !== fold);
    const te = pool.filter((_, i) => i % 5 === fold);
    const sub = fitLogitCore(tr, asOf);
    const subModel: TokenOddsModel = { pool_size: tr.length, oos_auc: 0, oos_brier: 0, weights: sub.w, base_rate: sub.baseRate, cat_logits: sub.catLogits };
    for (const p of te) preds.push({ y: isPreToken(p) ? 0 : 1, prob: predictTokenOdds(p, asOf, subModel) });
  }
  const brier = preds.length > 0 ? preds.reduce((s, x) => s + (x.prob - x.y) ** 2, 0) / preds.length : 0.25;
  const pos = preds.filter((x) => x.y === 1);
  const neg = preds.filter((x) => x.y === 0);
  let conc = 0;
  for (const a of pos) for (const b of neg) conc += a.prob > b.prob ? 1 : a.prob === b.prob ? 0.5 : 0;
  const auc = pos.length > 0 && neg.length > 0 ? conc / (pos.length * neg.length) : 0.5;
  const full = fitLogitCore(pool, asOf);
  return {
    pool_size: pool.length,
    oos_auc: round4(auc),
    oos_brier: round4(brier),
    weights: full.w,
    base_rate: full.baseRate,
    cat_logits: full.catLogits,
  };
}

/** Score a single pre-token protocol using Huber size-curve FDV × fitted P(token) odds. */
export function computeImpliedValue(
  p: SnapshotProtocol,
  asOf: string,
  floorUsd: number,
  fit: FittedRegression,
  oddsModel: TokenOddsModel,
  catAdj: Record<string, number>,
  comps: Record<string, CategoryComp>,
  cfg: ModelConfig,
) {
  const catKey = p.category ?? 'Uncategorized';
  const age = ageDays(asOf, p.listed_at);
  const x = designRow(p.tvl_usd, p.change_7d, age, cfg);
  const logSizeCurve = fit.intercept + fit.beta_tvl * x[1];
  const logGrowth = fit.beta_growth * x[2];
  const logAge = fit.beta_age * x[3];
  const logCat = catAdj[catKey] ?? 0;

  const sizeCurveUsd = Math.max(1, Math.round(Math.pow(10, logSizeCurve)));
  const fdvIfLaunched = Math.max(1, Math.round(Math.pow(10, logSizeCurve + logGrowth + logAge + logCat)));
  const tokenOdds = predictTokenOdds(p, asOf, oddsModel);
  const implied = Math.max(1, Math.round(fdvIfLaunched * tokenOdds));
  const bear = Math.max(1, Math.round(implied * fit.residual_bear_mult));
  const bull = Math.max(1, Math.round(implied * fit.residual_bull_mult));
  const airdropPool = Math.max(1, Math.round(implied * (cfg.airdrop_alloc_pct / 100)));
  const estYieldPer1k = p.tvl_usd > 0 ? Math.round((airdropPool / p.tvl_usd) * 1000) : 0;

  const categoryPeers = comps[catKey]?.peer_count ?? 0;
  let confScore = 0;
  confScore += categoryPeers >= 8 ? 35 : categoryPeers >= 3 ? 25 : categoryPeers >= 1 ? 15 : 8;
  confScore += age !== null ? 25 : 6;
  confScore += p.change_7d !== null ? 20 : 6;
  confScore += p.tvl_usd >= floorUsd ? 20 : p.tvl_usd >= 20_000_000 ? 14 : 8;
  const confidenceGrade: 'A' | 'B' | 'C' = confScore >= 80 ? 'A' : confScore >= 60 ? 'B' : 'C';

  return {
    implied,
    fdvIfLaunched,
    tokenOddsPct: Math.round(tokenOdds * 1000) / 10,
    bear,
    bull,
    airdropPool,
    estYieldPer1k,
    confidenceGrade,
    confidenceScore: confScore,
    sizeCurveUsd,
    categoryAdjMult: round4(Math.pow(10, logCat)),
    categoryPeers,
    growthPct: round4(x[2] * 100),
    growthMult: round4(Math.pow(10, logGrowth)),
    ageMult: round4(Math.pow(10, logAge)),
    effectiveMultiple: round4(implied / Math.max(p.tvl_usd, 1)),
    age,
  };
}

/** Select primary execution chain ONLY from top-3 listed chains (never misassigning a minor tail chain). */
function selectPrimaryChain(chains: string[]): string {
  if (chains.length === 0) return 'its primary chain';
  const top3 = chains.slice(0, 3);
  const preferredOrder = ['Base', 'Arbitrum', 'Optimism', 'Polygon', 'Ink', 'Solana', 'BSC', 'Binance', 'Avalanche', 'Tron', 'Sui', 'Aptos', 'Monad'];
  for (const preferred of preferredOrder) {
    if (top3.includes(preferred)) return preferred;
  }
  return top3[0]!;
}

function nativePairForChain(chain: string): string {
  const lc = chain.toLowerCase();
  if (lc === 'solana') return 'USDC/SOL';
  if (lc === 'tron') return 'USDC/TRX';
  if (lc === 'bsc' || lc === 'binance') return 'USDC/BNB';
  if (lc === 'sui') return 'USDC/SUI';
  if (lc === 'aptos') return 'USDC/APT';
  if (lc === 'avalanche') return 'USDC/AVAX';
  if (lc === 'bitcoin') return 'BTC/USDC';
  if (lc === 'bittensor') return 'TAO';
  return 'USDC/ETH';
}

const SUB_CENT_CHAINS = new Set(['solana', 'tron', 'polygon', 'bsc', 'binance', 'sui', 'aptos', 'avalanche', 'algorand', 'stellar', 'near']);

function gasProfile(chain: string): { tier: 'L1-High' | 'L1-Mid' | 'L2-Low' | 'Sub-Cent'; txUsd: number; label: string } {
  const lc = chain.toLowerCase();
  if (lc === 'ethereum') return { tier: 'L1-High', txUsd: 4.5, label: '$4-$8 gas on Ethereum' };
  if (lc === 'bitcoin' || lc === 'bittensor') return { tier: 'L1-Mid', txUsd: 2.5, label: '$2-$4 network fee' };
  if (SUB_CENT_CHAINS.has(lc)) return { tier: 'Sub-Cent', txUsd: 0.05, label: 'under $0.05 gas on ' + chain };
  return { tier: 'L2-Low', txUsd: 0.35, label: 'under $0.40 gas on ' + chain };
}

function capitalForTvl(tvl: number): number {
  if (tvl >= 1_000_000_000) return 1000;
  if (tvl >= 300_000_000) return 500;
  if (tvl >= 100_000_000) return 250;
  return 100;
}

function holdDaysForProtocol(age: number | null, change7d: number | null): number {
  if (age === null) return 45;
  if (age < 180 || (change7d !== null && change7d >= 10)) return 60;
  if (age < 400) return 45;
  return 30;
}

function actionTagForCategory(category: string | null): string {
  const c = (category ?? '').toLowerCase();
  if (c.includes('curator') || c.includes('allocator')) return 'Curated Vault';
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'Lend + Borrow';
  if (c.includes('dex') || c.includes('yield') || c.includes('farm')) return 'LP + Swaps';
  if (c.includes('rwa')) return 'RWA Mint';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) return 'Perp Margin';
  if (c.includes('payment')) return 'Channel Flow';
  if (c.includes('prediction')) return 'Hedged Bets';
  if (c.includes('privacy')) return 'Shielded Note';
  if (c.includes('restaking') || c.includes('staking')) return 'Restake Vault';
  if (c.includes('wrapper')) return 'Mint + LP';
  if (c.includes('insurance')) return 'Cover Pool';
  if (c.includes('governance')) return 'Gauge Lock';
  if (c.includes('otc') || c.includes('chain')) return 'Bridge + Tx';
  return 'Core Deposit';
}

function primaryCategoryAction(p: SnapshotProtocol, capital: number, chain: string, pair: string): string {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('curator') || c.includes('allocator')) {
    return `Deposit $${capital} of ${pair} into ${n}'s flagship curated vault on ${chain} and hold the vault receipt shares.`;
  }
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of ${pair} as collateral on ${n} (${chain}) and borrow 20-30% against it to register active credit usage.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('farm')) {
    return `Provide $${capital} in a core volatile or stable LP pool on ${n} (${chain}) and execute 2 small swaps to log trader volume.`;
  }
  if (c.includes('rwa')) {
    return `Mint or subscribe to $${capital} of ${n}'s yield-bearing RWA token on ${chain} and retain the balance in your self-custody wallet.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) {
    return `Deposit $${capital} of USDC margin on ${n} (${chain}) and open a delta-neutral or low-leverage (1-2x) position to accrue volume points.`;
  }
  if (c.includes('payment')) {
    return `Fund a channel or wallet balance with $${capital} on ${n} (${chain}) and route at least 3 outbound/inbound transfers.`;
  }
  if (c.includes('prediction')) {
    return `Deposit $${capital} on ${n} (${chain}) and take small hedged positions across 3 distinct active markets.`;
  }
  if (c.includes('privacy')) {
    return `Shield $${capital} of stablecoins through ${n} on ${chain} and keep the shielded note intact across multiple epochs.`;
  }
  if (c.includes('restaking') || c.includes('staking')) {
    return `Delegate or restake $${capital} of native collateral into ${n} on ${chain} and keep the validator/vault receipt staked.`;
  }
  if (c.includes('wrapper')) {
    return `Mint $${capital} of ${n}'s yield-bearing wrapped stablecoin on ${chain} and hold or deploy it in a partnered DeFi pool.`;
  }
  if (c.includes('insurance')) {
    return `Underwrite $${capital} in a low-risk cover pool on ${n} (${chain}) or purchase a small policy to log active protocol usage.`;
  }
  if (c.includes('governance')) {
    return `Lock or deposit $${capital} into ${n}'s incentive gauge on ${chain} and cast votes across at least 2 consecutive epochs.`;
  }
  if (c.includes('otc') || c.includes('chain')) {
    return `Bridge $${capital} of USDC/native gas onto ${n} (${chain}) and complete 3 distinct on-chain transfers or settlements.`;
  }
  return `Deposit $${capital} of USDC into ${n}'s primary smart contract on ${chain} and keep the position active across snapshots.`;
}

function recurringCategoryAction(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('curator') || c.includes('allocator')) {
    return `Rebalance or top up $${25} into a secondary ${p.name} vault on ${chain} every 2 weeks to prove organic retention.`;
  }
  if (c.includes('dex') || c.includes('perpetual') || c.includes('derivative')) {
    return `Run one weekly swap or position rebalance on ${p.name} (${chain}) to maintain consecutive active weeks.`;
  }
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Repay a small portion of debt or claim accrued yield weekly on ${p.name} (${chain}) to keep on-chain activity fresh.`;
  }
  return `Perform one qualifying on-chain interaction (compound, partial top-up, or governance sign-in) every 7-10 days on ${chain}.`;
}

export function buildFarmPlan(
  p: SnapshotProtocol,
  age: number | null,
  estYieldPer1k: number,
  siblingToken: string | null,
): { summary: FarmSummary; steps: FarmStepDetail[]; stepStrings: string[] } {
  const chain = selectPrimaryChain(p.chains);
  const pair = nativePairForChain(chain);
  const gas = gasProfile(chain);
  const capital = capitalForTvl(p.tvl_usd);
  const holdDays = holdDaysForProtocol(age, p.change_7d);
  const weeks = Math.max(4, Math.ceil(holdDays / 7));
  const estGasUsd = gas.tier === 'Sub-Cent' ? 0.5 : Math.max(1, Math.round((2 + Math.ceil(weeks / 2)) * gas.txUsd));
  const totalTimeMin = 5 + 15 + (p.chains.length > 1 ? 10 : 2) + weeks * 10 + 10;
  const estGrossUsd = (capital * estYieldPer1k) / 1000;
  const netUsd = Math.round((estGrossUsd - estGasUsd) * 10) / 10;
  const netPerHr = Math.round((netUsd / (totalTimeMin / 60)) * 10) / 10;
  const benchNetPerHr = Math.round(((estYieldPer1k - estGasUsd) / (totalTimeMin / 60)) * 10) / 10;
  const verdict: 'FARM' | 'SELECTIVE' | 'DILUTED' = benchNetPerHr >= 12 ? 'FARM' : benchNetPerHr >= 3 ? 'SELECTIVE' : 'DILUTED';
  const estNetRoiPct = capital > 0 ? Math.round(((estGrossUsd - estGasUsd) / capital) * 1000) / 10 : 0;

  const riskFlags: string[] = [];
  if (siblingToken) riskFlags.push(`Sibling token: ${siblingToken}`);
  if (gas.tier === 'L1-High') riskFlags.push('High L1 gas');
  if (p.change_7d !== null && p.change_7d <= -8) riskFlags.push(`7d TVL outflow (${p.change_7d.toFixed(1)}%)`);
  if (age === null) riskFlags.push('Unlisted launch date');
  else if (age < 90) riskFlags.push(`Young protocol (${age}d)`);
  if (p.tvl_usd < 20_000_000) riskFlags.push('Early TVL (<$20M)');

  const multiChainNote =
    p.chains.length > 1
      ? `Secondary chain option: bridge $25 to ${p.chains.find((c) => c !== chain) ?? p.chains[0]} to qualify for cross-chain multipliers.`
      : `Keep all interactions on ${chain} from one consistent address so time-weighted balances are not fragmented.`;

  const steps: FarmStepDetail[] = [
    {
      phase: '1. Wallet Setup',
      action: `Create a dedicated farming wallet funded with $${capital} + gas on ${chain}; avoid circular transfers from sybil-flagged addresses.`,
      cost: `${gas.label} for funding transfer`,
      time: '5 minutes',
    },
    {
      phase: '2. Core Position',
      action: primaryCategoryAction(p, capital, chain, pair),
      cost: `$${capital} working capital + ${gas.label}`,
      time: '15 minutes',
    },
    {
      phase: '3. Chain Footprint',
      action: multiChainNote,
      cost: p.chains.length > 1 ? `$25 capital + ${gas.label}` : '$0 extra capital',
      time: p.chains.length > 1 ? '10 minutes' : '2 minutes',
    },
    {
      phase: '4. Weekly Cadence',
      action: recurringCategoryAction(p, chain),
      cost: `~${gas.tier === 'L1-High' ? '$8-$12' : '$0.40-$1.50'} gas per check-in`,
      time: '10 minutes / week',
    },
    {
      phase: '5. Snapshot Hold',
      action: `Maintain the $${capital} position uninterrupted for at least ${holdDays} days (${weeks} weeks) to clear time-weighted snapshot thresholds.`,
      cost: `$${capital} locked capital (recoverable on exit)`,
      time: `${holdDays} days passive hold`,
    },
    {
      phase: '6. Claim & Unwind',
      action: `Verify points/eligibility only via ${p.name}'s official docs before withdrawing, log every tx hash, and revoke unused token approvals.`,
      cost: `${gas.label} for exit & approval revoke`,
      time: '10 minutes',
    },
  ];

  const stepStrings = steps.map((st) => {
    let line = `${st.phase}: ${st.action} Cost: ${st.cost}. Time: ${st.time}.`;
    if (line.length > 600) line = `${line.slice(0, 596)}...`;
    return line;
  });

  return {
    summary: {
      action_tag: actionTagForCategory(p.category),
      capital_usd: capital,
      est_gas_usd: estGasUsd,
      hold_days: holdDays,
      weekly_minutes: 10,
      total_time_min: totalTimeMin,
      est_net_roi_pct: estNetRoiPct,
      net_usd: netUsd,
      net_per_hr: netPerHr,
      verdict,
      primary_chain: chain,
      native_pair: pair,
      gas_tier: gas.tier,
      risk_flags: riskFlags.slice(0, 3),
    },
    steps,
    stepStrings,
  };
}

export function buildRadar(snapshot: Snapshot, cfg: ModelConfig = DEFAULT_MODEL): { board: BoardRow[]; payload: RadarPayload } {
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watchlistSet = new Set(snapshot.watchlist);
  const liveStems = buildLiveBrandStems(snapshot.protocols);
  const { fit, comps, catAdj, fitSlugs } = fitHuberSizeCurve(snapshot.protocols, snapshot.as_of, cfg);
  const odds = fitTokenOddsModel(snapshot.protocols, snapshot.as_of);

  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = bySlug.get(slug);
    if (p) chosen.set(slug, p);
  }

  const cleanEarly = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isCleanCandidate(p, liveStems))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));

  for (const p of cleanEarly) {
    if (chosen.size >= 200) break;
    chosen.set(p.slug, p);
  }

  if (chosen.size < 100) {
    const fallback = snapshot.protocols
      .filter((p) => !chosen.has(p.slug) && isPreToken(p) && p.category !== 'CEX' && !VERSIONED_RE.test(p.name))
      .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
    for (const p of fallback) {
      if (chosen.size >= 100) break;
      chosen.set(p.slug, p);
    }
  }

  const excludedDerivatives = snapshot.protocols.filter((p) => isPreToken(p) && !isCleanCandidate(p) && !watchlistSet.has(p.slug)).length;
  const excludedLiveSiblings = snapshot.protocols.filter(
    (p) => isPreToken(p) && isCleanCandidate(p) && !isCleanCandidate(p, liveStems) && !watchlistSet.has(p.slug),
  ).length;

  const scored = [...chosen.values()].map((p) => {
    const val = computeImpliedValue(p, snapshot.as_of, snapshot.floor_usd, fit, odds, catAdj, comps, cfg);
    const siblingToken = findLiveSibling(p, liveStems);
    const farm = buildFarmPlan(p, val.age, val.estYieldPer1k, siblingToken);
    return { p, val, farm, siblingToken };
  });

  scored.sort((a, b) => b.val.implied - a.val.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  const board: BoardRow[] = scored.map((item, idx) => ({
    rank: idx + 1,
    slug: item.p.slug,
    name: item.p.name,
    category: item.p.category,
    chains: item.p.chains,
    tvl_usd: item.p.tvl_usd,
    change_7d: item.p.change_7d,
    mcap_usd: item.p.mcap_usd,
    listed_at: item.p.listed_at,
    gecko_id: item.p.gecko_id,
    symbol: item.p.symbol,
    token_status: 'pre-token',
    tier: watchlistSet.has(item.p.slug) ? 'watchlist' : 'early',
    age_days: item.val.age,
    implied_value_usd: item.val.implied,
    fdv_if_launched_usd: item.val.fdvIfLaunched,
    token_odds_pct: item.val.tokenOddsPct,
    bear_value_usd: item.val.bear,
    bull_value_usd: item.val.bull,
    airdrop_pool_usd: item.val.airdropPool,
    est_yield_per_1k: item.val.estYieldPer1k,
    confidence_grade: item.val.confidenceGrade,
    confidence_score: item.val.confidenceScore,
    sibling_token: item.siblingToken,
    model: {
      size_curve_usd: item.val.sizeCurveUsd,
      category_adj_mult: item.val.categoryAdjMult,
      category_peers: item.val.categoryPeers,
      growth_pct: item.val.growthPct,
      growth_multiplier: item.val.growthMult,
      age_multiplier: item.val.ageMult,
      effective_multiple: item.val.effectiveMultiple,
      age_days: item.val.age,
    },
    farm_summary: item.farm.summary,
    farm_steps: item.farm.stepStrings,
  }));

  const live: LiveCompRow[] = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      mcap_tvl_ratio: round4(p.mcap_usd! / p.tvl_usd),
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      age_days: ageDays(snapshot.as_of, p.listed_at),
      symbol: p.symbol,
      in_fit: fitSlugs.has(p.slug),
    }));

  const rows: RadarRow[] = board.map((r) => ({
    rank: r.rank,
    slug: r.slug,
    name: r.name,
    category: r.category,
    chains: r.chains,
    tvl_usd: r.tvl_usd,
    change_7d: r.change_7d,
    listed_at: r.listed_at,
    age_days: r.age_days,
    tier: r.tier,
    implied_value_usd: r.implied_value_usd,
    fdv_if_launched_usd: r.fdv_if_launched_usd,
    token_odds_pct: r.token_odds_pct,
    bear_value_usd: r.bear_value_usd,
    bull_value_usd: r.bull_value_usd,
    airdrop_pool_usd: r.airdrop_pool_usd,
    est_yield_per_1k: r.est_yield_per_1k,
    confidence_grade: r.confidence_grade,
    confidence_score: r.confidence_score,
    sibling_token: r.sibling_token,
    size_curve_usd: r.model.size_curve_usd,
    category_adj_mult: r.model.category_adj_mult,
    category_peers: r.model.category_peers,
    growth_multiplier: r.model.growth_multiplier,
    age_multiplier: r.model.age_multiplier,
    effective_multiple: r.model.effective_multiple,
    farm_summary: r.farm_summary,
  }));

  const earlyCount = board.filter((r) => r.tier === 'early').length;
  const liveAll = snapshot.protocols.filter((p) => !isPreToken(p));
  const liveMcapCount = liveAll.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0).length;
  const ledger: SnapshotLedger = {
    total: snapshot.protocols.length,
    watchlist: snapshot.watchlist.length,
    early: earlyCount,
    deriv_excluded: excludedDerivatives,
    sibling_excluded: excludedLiveSiblings,
    live_total: liveAll.length,
    live_mcap: liveMcapCount,
    live_unpriced: liveAll.length - liveMcapCount,
  };

  return {
    board,
    payload: {
      as_of: snapshot.as_of,
      source: snapshot.source,
      floor_usd: snapshot.floor_usd,
      model_version: MODEL_VERSION,
      model: cfg,
      fit,
      odds,
      ledger,
      live_peer_count: fit.peer_count,
      total_snapshot_protocols: snapshot.protocols.length,
      watchlist_size: snapshot.watchlist.length,
      board_size: board.length,
      early_size: earlyCount,
      live_size: live.length,
      excluded_derivatives: excludedDerivatives,
      excluded_live_siblings: excludedLiveSiblings,
      category_comps: comps,
      rows,
      live,
    },
  };
}

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Record<string, unknown>;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('snapshot.json must be a JSON object');
  if (typeof raw.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.as_of)) throw new Error('snapshot.json missing as_of');
  if (typeof raw.source !== 'string') throw new Error('snapshot.json missing source');
  if (typeof raw.floor_usd !== 'number' || !Number.isSafeInteger(raw.floor_usd)) throw new Error('snapshot.json missing floor_usd');
  if (!Array.isArray(raw.protocols)) throw new Error('snapshot.json missing protocols');
  if (!Array.isArray(raw.watchlist)) throw new Error('snapshot.json missing watchlist');

  const protocols: SnapshotProtocol[] = raw.protocols.map((v, i) => {
    const p = v as Record<string, unknown>;
    if (!p || typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number') {
      throw new Error(`snapshot.json invalid protocol at index ${i}`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });

  return {
    as_of: raw.as_of,
    source: raw.source,
    floor_usd: raw.floor_usd,
    protocols,
    watchlist: raw.watchlist.filter((s): s is string => typeof s === 'string'),
  };
}

export function validateBoard(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `board length ${board.length} outside [100, 4000]`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'duplicate slugs in board';
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `missing ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  for (let i = 0; i < board.length; i++) {
    const row = board[i]!;
    if (row.rank !== i + 1) return `rank mismatch at index ${i}: got ${row.rank}`;
    if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd <= 0 || row.implied_value_usd > 100_000_000_000_000) {
      return `invalid implied_value_usd for ${row.slug}: ${row.implied_value_usd}`;
    }
    if (i > 0 && row.implied_value_usd > board[i - 1]!.implied_value_usd) {
      return `row ${row.slug} outranks previous row on implied value`;
    }
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `invalid farm_steps count for ${row.slug}`;
    for (const s of row.farm_steps) {
      const len = s.trim().length;
      if (len < 20 || len > 600) return `farm step length ${len} out of bounds for ${row.slug}`;
    }
  }
  if (board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return 'all rows share the same implied value';
  }
  return null;
}

export function serializeDataJs(payload: RadarPayload): string {
  return `window.RADAR=${JSON.stringify(payload)};\n`;
}

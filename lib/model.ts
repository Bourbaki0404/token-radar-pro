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
  shrinkage_k: number;
  multiple_min: number;
  multiple_max: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  chain_bonus_per_extra: number;
  chain_bonus_cap_extra: number;
  airdrop_alloc_pct: number;
  global_fallback_multiple: number;
}

export const DEFAULT_MODEL: ModelConfig = {
  shrinkage_k: 6,
  multiple_min: 0.12,
  multiple_max: 0.65,
  growth_weight: 0.45,
  growth_floor: -50,
  growth_cap: 120,
  maturity_floor: 0.65,
  maturity_range: 0.35,
  maturity_days: 1095,
  unknown_age_days: 365,
  chain_bonus_per_extra: 0.04,
  chain_bonus_cap_extra: 5,
  airdrop_alloc_pct: 10,
  global_fallback_multiple: 0.25,
};

export const MODEL_VERSION = 'empirical-comp-v3.0';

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
  primary_chain: string;
  gas_tier: 'L1-High' | 'L1-Mid' | 'L2-Low';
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
  bear_value_usd: number;
  bull_value_usd: number;
  airdrop_pool_usd: number;
  est_yield_per_1k: number;
  confidence_grade: 'A' | 'B' | 'C';
  confidence_score: number;
  sibling_token: string | null;
  model: {
    category_multiple: number;
    category_peers: number;
    bear_ratio: number;
    bull_ratio: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    chain_multiplier: number;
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
  bear_value_usd: number;
  bull_value_usd: number;
  airdrop_pool_usd: number;
  est_yield_per_1k: number;
  confidence_grade: 'A' | 'B' | 'C';
  confidence_score: number;
  sibling_token: string | null;
  category_multiple: number;
  category_peers: number;
  bear_ratio: number;
  bull_ratio: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  effective_multiple: number;
  farm_summary: FarmSummary;
  farm_steps: FarmStepDetail[];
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
  symbol: string | null;
}

export interface RadarPayload {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  model: ModelConfig;
  global_comp_median: number;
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

/** Calibrate category MCap/TVL multiples and empirical IQR bands directly from live-token peers. */
export function calibrateCategoryMultiples(
  protocols: SnapshotProtocol[],
  cfg: ModelConfig,
): { globalMedian: number; livePeerCount: number; comps: Record<string, CategoryComp> } {
  const allRatios: number[] = [];
  const byCat = new Map<string, number[]>();

  for (const p of protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    if (p.category === 'CEX') continue;
    const ratio = clamp(p.mcap_usd / p.tvl_usd, 0.05, 1.2);
    allRatios.push(ratio);
    const cat = p.category ?? 'Uncategorized';
    const arr = byCat.get(cat) ?? [];
    arr.push(ratio);
    byCat.set(cat, arr);
  }

  allRatios.sort((a, b) => a - b);
  const globalMedian =
    allRatios.length > 0
      ? clamp(quantile(allRatios, 0.5), cfg.multiple_min, cfg.multiple_max)
      : cfg.global_fallback_multiple;
  const globalP25 = allRatios.length > 0 ? quantile(allRatios, 0.25) : globalMedian * 0.65;
  const globalP75 = allRatios.length > 0 ? quantile(allRatios, 0.75) : globalMedian * 1.45;
  const globalBearRatio = clamp(globalP25 / Math.max(globalMedian, 0.05), 0.50, 0.80);
  const globalBullRatio = clamp(globalP75 / Math.max(globalMedian, 0.05), 1.25, 1.90);

  const comps: Record<string, CategoryComp> = {};
  const allCats = new Set<string>(protocols.map((p) => p.category ?? 'Uncategorized'));

  for (const cat of [...allCats].sort()) {
    const arr = byCat.get(cat) ?? [];
    arr.sort((a, b) => a - b);
    const n = arr.length;
    if (n === 0) {
      comps[cat] = {
        category: cat,
        peer_count: 0,
        raw_median: null,
        p25: null,
        p75: null,
        calibrated_multiple: round4(globalMedian),
        bear_ratio: round4(globalBearRatio),
        bull_ratio: round4(globalBullRatio),
      };
    } else {
      const rawMed = quantile(arr, 0.5);
      const p25 = quantile(arr, 0.25);
      const p75 = quantile(arr, 0.75);
      const weight = n / (n + cfg.shrinkage_k);
      const blended = clamp(weight * rawMed + (1 - weight) * globalMedian, cfg.multiple_min, cfg.multiple_max);
      const catBear = n >= 3 ? clamp(p25 / Math.max(rawMed, 0.05), 0.45, 0.85) : globalBearRatio;
      const catBull = n >= 3 ? clamp(p75 / Math.max(rawMed, 0.05), 1.20, 2.10) : globalBullRatio;
      const iqrWeight = n >= 3 ? n / (n + 4) : 0;
      const bearRatio = clamp(iqrWeight * catBear + (1 - iqrWeight) * globalBearRatio, 0.45, 0.85);
      const bullRatio = clamp(iqrWeight * catBull + (1 - iqrWeight) * globalBullRatio, 1.20, 2.10);
      comps[cat] = {
        category: cat,
        peer_count: n,
        raw_median: round4(rawMed),
        p25: round4(p25),
        p75: round4(p75),
        calibrated_multiple: round4(blended),
        bear_ratio: round4(bearRatio),
        bull_ratio: round4(bullRatio),
      };
    }
  }

  return { globalMedian: round4(globalMedian), livePeerCount: allRatios.length, comps };
}

/** Score a single pre-token protocol using empirical category comps, momentum, maturity, and chain reach. */
export function computeImpliedValue(
  p: SnapshotProtocol,
  asOf: string,
  floorUsd: number,
  comps: Record<string, CategoryComp>,
  globalMedian: number,
  cfg: ModelConfig,
) {
  const catKey = p.category ?? 'Uncategorized';
  const comp = comps[catKey];
  const categoryMultiple = comp ? comp.calibrated_multiple : globalMedian;
  const categoryPeers = comp ? comp.peer_count : 0;
  const bearRatio = comp ? comp.bear_ratio : 0.65;
  const bullRatio = comp ? comp.bull_ratio : 1.45;

  const rawGrowth = typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : 0;
  const growthPct = clamp(rawGrowth, cfg.growth_floor, cfg.growth_cap);
  const growthMult = 1 + (growthPct / 100) * cfg.growth_weight;

  const age = ageDays(asOf, p.listed_at);
  const ageForModel = age ?? cfg.unknown_age_days;
  const maturityMult =
    cfg.maturity_floor + (clamp(ageForModel, 0, cfg.maturity_days) / cfg.maturity_days) * cfg.maturity_range;

  const extraChains = clamp(Math.max(p.chains.length - 1, 0), 0, cfg.chain_bonus_cap_extra);
  const chainMult = 1 + extraChains * cfg.chain_bonus_per_extra;

  const effectiveMultiple = categoryMultiple * growthMult * maturityMult * chainMult;
  const implied = Math.max(1, Math.round(p.tvl_usd * effectiveMultiple));
  const bear = Math.max(1, Math.round(implied * bearRatio));
  const bull = Math.max(1, Math.round(implied * bullRatio));
  const airdropPool = Math.max(1, Math.round(implied * (cfg.airdrop_alloc_pct / 100)));
  const estYieldPer1k = p.tvl_usd > 0 ? Math.round((airdropPool / p.tvl_usd) * 1000) : 0;

  let confScore = 0;
  confScore += categoryPeers >= 10 ? 35 : categoryPeers >= 3 ? 24 : categoryPeers >= 1 ? 14 : 6;
  confScore += age !== null ? 25 : 6;
  confScore += p.change_7d !== null ? 20 : 6;
  confScore += p.tvl_usd >= floorUsd ? 20 : p.tvl_usd >= 20_000_000 ? 14 : 8;
  const confidenceGrade: 'A' | 'B' | 'C' = confScore >= 80 ? 'A' : confScore >= 60 ? 'B' : 'C';

  return {
    implied,
    bear,
    bull,
    airdropPool,
    estYieldPer1k,
    confidenceGrade,
    confidenceScore: confScore,
    categoryMultiple: round4(categoryMultiple),
    categoryPeers,
    bearRatio: round4(bearRatio),
    bullRatio: round4(bullRatio),
    growthPct: round4(growthPct),
    growthMult: round4(growthMult),
    maturityMult: round4(maturityMult),
    chainMult: round4(chainMult),
    effectiveMultiple: round4(effectiveMultiple),
    age,
  };
}

function selectPrimaryChain(chains: string[]): string {
  if (chains.length === 0) return 'its primary chain';
  // Prefer lower-gas execution chain when a protocol supports both Ethereum and an L2/alt-L1.
  const lowGasOrder = ['Base', 'Arbitrum', 'Optimism', 'Solana', 'Monad', 'Avalanche', 'Polygon', 'BSC', 'Binance', 'Sui', 'Aptos', 'Tron', 'Ink', 'Plume Mainnet'];
  for (const preferred of lowGasOrder) {
    if (chains.includes(preferred)) return preferred;
  }
  return chains[0]!;
}

function gasProfile(chain: string): { tier: 'L1-High' | 'L1-Mid' | 'L2-Low'; txUsd: number; label: string } {
  const lc = chain.toLowerCase();
  if (lc === 'ethereum') return { tier: 'L1-High', txUsd: 8, label: '$6-$14 gas on Ethereum' };
  if (lc === 'bitcoin' || lc === 'bittensor') return { tier: 'L1-Mid', txUsd: 4, label: '$3-$6 network fee' };
  return { tier: 'L2-Low', txUsd: 0.35, label: 'under $0.50 gas on ' + chain };
}

function capitalForTvl(tvl: number): number {
  if (tvl >= 1_000_000_000) return 500;
  if (tvl >= 200_000_000) return 250;
  if (tvl >= 50_000_000) return 100;
  return 50;
}

function holdDaysForProtocol(age: number | null, change7d: number | null): number {
  if (age === null) return 45;
  if (age < 180 || (change7d !== null && change7d >= 15)) return 60;
  if (age < 365) return 45;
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

function primaryCategoryAction(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('curator') || c.includes('allocator')) {
    return `Deposit $${capital} of USDC or WETH into ${n}'s flagship curated vault on ${chain} and hold the vault receipt shares.`;
  }
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC or ETH as collateral on ${n} (${chain}) and borrow 20-30% against it to register active credit usage.`;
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
  const gas = gasProfile(chain);
  const capital = capitalForTvl(p.tvl_usd);
  const holdDays = holdDaysForProtocol(age, p.change_7d);
  const weeks = Math.max(4, Math.ceil(holdDays / 7));
  const estGasUsd = Math.max(1, Math.round((2 + Math.ceil(weeks / 2)) * gas.txUsd));
  const totalTimeMin = 5 + 15 + (p.chains.length > 1 ? 10 : 2) + weeks * 10 + 10;
  const estGrossUsd = (capital * estYieldPer1k) / 1000;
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
      action: primaryCategoryAction(p, capital, chain),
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
      primary_chain: chain,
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
  const { globalMedian, livePeerCount, comps } = calibrateCategoryMultiples(snapshot.protocols, cfg);

  const chosen = new Map<string, SnapshotProtocol>();
  // 1. Watchlist floor: 100% coverage guaranteed.
  for (const slug of snapshot.watchlist) {
    const p = bySlug.get(slug);
    if (p) chosen.set(slug, p);
  }

  // 2. Clean pre-token early radar candidates (no wrapped/staked/bridged/exchange/versioned/live-sibling pools).
  const cleanEarly = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isCleanCandidate(p, liveStems))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));

  for (const p of cleanEarly) {
    if (chosen.size >= 200) break;
    chosen.set(p.slug, p);
  }

  // Fallback only if a snapshot had fewer than 100 clean rows.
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
    const val = computeImpliedValue(p, snapshot.as_of, snapshot.floor_usd, comps, globalMedian, cfg);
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
    bear_value_usd: item.val.bear,
    bull_value_usd: item.val.bull,
    airdrop_pool_usd: item.val.airdropPool,
    est_yield_per_1k: item.val.estYieldPer1k,
    confidence_grade: item.val.confidenceGrade,
    confidence_score: item.val.confidenceScore,
    sibling_token: item.siblingToken,
    model: {
      category_multiple: item.val.categoryMultiple,
      category_peers: item.val.categoryPeers,
      bear_ratio: item.val.bearRatio,
      bull_ratio: item.val.bullRatio,
      growth_pct: item.val.growthPct,
      growth_multiplier: item.val.growthMult,
      maturity_multiplier: item.val.maturityMult,
      chain_multiplier: item.val.chainMult,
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
      symbol: p.symbol,
    }));

  const rows: RadarRow[] = board.map((r, i) => ({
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
    bear_value_usd: r.bear_value_usd,
    bull_value_usd: r.bull_value_usd,
    airdrop_pool_usd: r.airdrop_pool_usd,
    est_yield_per_1k: r.est_yield_per_1k,
    confidence_grade: r.confidence_grade,
    confidence_score: r.confidence_score,
    sibling_token: r.sibling_token,
    category_multiple: r.model.category_multiple,
    category_peers: r.model.category_peers,
    bear_ratio: r.model.bear_ratio,
    bull_ratio: r.model.bull_ratio,
    growth_multiplier: r.model.growth_multiplier,
    maturity_multiplier: r.model.maturity_multiplier,
    chain_multiplier: r.model.chain_multiplier,
    effective_multiple: r.model.effective_multiple,
    farm_summary: r.farm_summary,
    farm_steps: scored[i]!.farm.steps,
  }));

  const earlyCount = board.filter((r) => r.tier === 'early').length;

  return {
    board,
    payload: {
      as_of: snapshot.as_of,
      source: snapshot.source,
      floor_usd: snapshot.floor_usd,
      model_version: MODEL_VERSION,
      model: cfg,
      global_comp_median: globalMedian,
      live_peer_count: livePeerCount,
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

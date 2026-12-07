# TokenLaunch Radar (`token-radar-pro`)

[![make.fun token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/c/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/Bourbaki0404/token-radar-pro/rank.svg)](https://make.fun/c/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/Bourbaki0404/token-radar-pro/reward.svg)](https://make.fun/c/token-radar-01)

Entry for the [make.fun `token-radar-01` competition](https://make.fun/c/token-radar-01): an empirical, zero-dependency Node 22 token launch radar and static web dashboard that identifies pre-token DeFi protocols from DefiLlama's sealed snapshot, estimates implied launch valuations via live-peer category calibration, and generates concrete, costed, time-boxed farming playbooks.

## Highlights

- **100% Watchlist Coverage + Early Radar Discovery**: Covers all 40 watchlist protocols (`>= $50M` TVL) plus 158 clean pre-token early radar candidates (`198` ranked rows total), while cleanly excluding 144 wrapped, staked, bridged, exchange, and versioned derivative products and separating live-token protocols into a dedicated **Live Comps** tab.
- **Empirical Category-Calibrated Valuation Model (`empirical-comp-v2.1`)**:
  - Calibrates category `MCap / TVL` multiples directly from live-token peers in the sealed snapshot (winsorized `[0.05, 1.20]`, empirical Bayes shrinkage `k = 6` toward the global live median `0.25x`).
  - Applies bounded 7-day TVL momentum (`growthMult`), pre-token operating maturity (`maturityMult`), and multi-chain footprint (`chainMult`) factors.
  - Zero hardcoded protocol names — every protocol is scored by the same transparent formula, with Bear/Base/Bull valuation bands and estimated 10% community airdrop pool & yield per `$1,000` TVL.
- **Concrete 6-Step Farming Plans**: Chain-aware gas tiers (Ethereum L1 vs L2/alt-L1), TVL-calibrated working capital (`$50`–`$500`), age/momentum-calibrated hold horizons (`30`–`60` days), and category-specific on-chain actions with explicit cost and time estimates.
- **Interactive Zero-Network Dashboard**: Built with vanilla HTML/CSS/JS (`< 52 KB` total source, zero external URLs or frameworks) featuring instant search, scope tabs, category/chain/momentum filters, multi-column sorting, a live **Model Sandbox**, and a protocol **Detail Drawer** with SVG valuation waterfall and interactive farming checklist.

## Run Locally

```bash
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Outputs `/output/board.json`, `/output/data.js`, `/output/dashboard/`, `/output/screenshots/`, and `/output/dossier.json`.

## License

MIT — see [LICENSE](LICENSE).

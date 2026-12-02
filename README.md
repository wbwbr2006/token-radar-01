# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/wbwbr2006/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/wbwbr2006/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar v1 — a ranked board of 198 pre-token protocols from the sealed 2026-11-14 DefiLlama snapshot, scored by a log-log scale curve fitted on the 128 peers that already trade (log10(mcap) = 0.5223 · log10(TVL) + 3.0247, R² = 0.194, leave-one-out median error 0.531 dex). Every value carries its leave-one-out 80% interval, and every protocol gets a costed six-step farm plan. The board covers the full 40-protocol watchlist plus 158 early rows; the other 560 protocols in the snapshot are accounted for in the dashboard (416 already issued a token, 144 excluded by the stated rules). No growth, age, category or odds terms in v1: on the 128 peers none of them improved leave-one-out error, so they were left out rather than fitted as noise.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

---

Entered on [make.fun](https://make.fun/?ref=YOUR_REFERRAL_CODE&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards

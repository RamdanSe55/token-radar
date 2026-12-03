# RamdanSe55/token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/RamdanSe55/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/RamdanSe55/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Rank pre-token protocols (pre-Farcast, pre-Kaito, pre-Pre-TGE) by an implied
value score built only from their follower counts, so a degen can see which
early projects already have real attention before they launch a token.

The model (`lib/model.ts`) computes an attention floor from each protocol's
follower counts, then an implied valuation as a multiple of that floor. It is
trained on listed tokens' pre-launch follower counts vs. post-listing market
caps (`dataset.json`), holding out listed tokens to measure honest error
(MAPE). The dashboard (`dashboard/`) shows the pre-token opportunities ranked
by implied value, with a detail view and a category filter.

## Run it

```sh
npm install
npm run build   # regenerate dashboard/data.js from dataset.json
npm run serve   # open http://localhost:8787/
```

Tests: `npx vitest run` (model math, data build, serve, screenshot).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

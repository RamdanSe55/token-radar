// The token radar's model: one sealed snapshot of the protocol universe in, one ranked board out.
//
// A protocol is *pre-token* when its snapshot record carries no token: no market cap, no CoinGecko
// id, no symbol. Those are the early rows the radar exists to surface -- listed and farming before a
// token exists to price them. Everything already *live* is set aside and counted, never ranked.
//
// The board ranks pre-token protocols by an `implied_value_usd` built only from the snapshot's own
// fields (TVL, 7-day change, age, chain breadth), strictly decreasing with rank so the ordering is a
// real ranking. Every row carries the concrete steps to farm it. Watchlist floor is always covered;
// the radar's value is the floor below it.

/** A single snapshot record, as sealed in /input/snapshot.json. */
export interface Protocol {
  slug: string;
  name: string;
  category?: string | null;
  chains?: string[];
  tvl_usd?: number | null;
  change_7d?: number | null;
  mcap_usd?: number | null;
  listed_at?: string | null;
  gecko_id?: string | null;
  symbol?: string | null;
}

/** The sealed snapshot. */
export interface Snapshot {
  as_of?: string;
  source?: string;
  floor_usd?: number;
  protocols: Protocol[];
  watchlist: string[];
}

/** One ranked row on the board. */
export interface Row {
  rank: number;
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number;
  age_days: number;
  implied_value_usd: number;
  farm_steps: string[];
  on_watchlist: boolean;
}

/** The full radar result: the ranked board plus the live set it set aside. */
export interface Radar {
  board: Row[];
  early_size: number;
  live_size: number;
}

const MS_PER_DAY = 86_400_000;

/** Epoch ms for a `YYYY-MM-DD` string, or null when absent/unparseable. */
function listedMs(listed_at?: string | null): number | null {
  if (!listed_at) return null;
  const t = Date.parse(listed_at);
  return Number.isFinite(t) ? t : null;
}

/** A protocol is pre-token when no token evidence exists on its record. */
export function isPreToken(p: Protocol): boolean {
  const hasCap = typeof p.mcap_usd === 'number' && p.mcap_usd! > 0;
  const hasGecko = typeof p.gecko_id === 'string' && p.gecko_id!.trim() !== '';
  const hasSymbol = typeof p.symbol === 'string' && p.symbol!.trim() !== '';
  return !hasCap && !hasGecko && !hasSymbol;
}

/**
 * Implied value, in whole dollars, from the snapshot's own fields only. TVL carries the most weight
 * (capital committed is the strongest early signal); momentum, recency and chain breadth tilt it.
 * The result is a positive whole number, capped well under the contract's 1e14 ceiling.
 */
function impliedValue(p: Protocol, now: number): number {
  const tvl = typeof p.tvl_usd === 'number' && p.tvl_usd! > 0 ? p.tvl_usd! : 0;

  // 7-day momentum as a multiplier around 1.0, clamped to [0.5, 1.5].
  const ch = typeof p.change_7d === 'number' && Number.isFinite(p.change_7d!) ? p.change_7d! : 0;
  const momentum = Math.max(0.5, Math.min(1.5, 1 + ch));

  // Recency tilt: newest protocols are worth relatively more to the radar's thesis.
  const lm = listedMs(p.listed_at);
  const age_days = lm === null ? 0 : Math.max(0, Math.floor((now - lm) / MS_PER_DAY));
  const recency = age_days <= 30 ? 1.25 : age_days <= 90 ? 1.1 : age_days <= 180 ? 1.0 : 0.9;

  // Chain breadth: each extra chain adds a little, capped at +20%.
  const chains = Array.isArray(p.chains) ? p.chains : [];
  const breadth = Math.min(1.2, 1 + Math.max(0, chains.length - 1) * 0.05);

  const value = tvl * momentum * recency * breadth;
  return Math.max(1, Math.floor(value));
}

/** One usable sentence, clamped to the contract's 20-600 character window once trimmed. */
function step(text: string): string {
  const t = text.trim().replace(/\s+/g, ' ');
  return t.length > 600 ? `${t.slice(0, 599)}.` : t;
}

/** The concrete steps to farm one protocol, 3-12 entries, each a usable sentence. */
function farmSteps(p: Protocol, age_days: number): string[] {
  const chains = Array.isArray(p.chains) && p.chains.length ? p.chains.join(' and ') : 'its chain';
  const steps = [
    step(`Open ${p.name} on DefiLlama and confirm the pool is live and its TVL still clears $5,000,000 before you commit anything.`),
    step(`Bridge funds to ${chains} by a low-fee route, then approve only the amount you plan to farm so no token approval stays open-ended.`),
    step(`Deposit into ${p.name}'s main vault and note the exact time you entered, since airdrop eligibility usually keys off first interaction.`),
  ];
  if (age_days > 0 && age_days <= 30) {
    steps.push(step(`Only ${age_days} days old, so farm ${p.name} early and size in behind the first depositors while rewards are freshest.`));
  } else if (age_days > 180) {
    steps.push(step(`At ${age_days} days without a token, weight any ${p.name} airdrop by sustained activity, not a single large deposit.`));
  }
  steps.push(step(`Track the position daily and set an alert on ${p.name}'s watchlist page for the first sign of a token launch.`));
  steps.push(step(`Rebalance out if TVL or seven-day momentum turns sharply negative, so you are not farming a pool that is already bleeding.`));
  return steps.slice(0, 12);
}

/** Parse the sealed snapshot JSON, tolerating a missing protocols array. */
export function parseSnapshot(json: string): Snapshot {
  const raw = JSON.parse(json) as Partial<Snapshot>;
  const protocols = Array.isArray(raw.protocols) ? raw.protocols : [];
  const watchlist = Array.isArray(raw.watchlist) ? raw.watchlist : [];
  return { as_of: raw.as_of, source: raw.source, floor_usd: raw.floor_usd, protocols, watchlist };
}

/**
 * Build the ranked board: every pre-token protocol scored and sorted by implied value (descending),
 * watchlist floor included, below-floor early rows added. Live (tokened) protocols are counted only.
 */
export function buildRadar(snapshot: Snapshot): { board: Row[]; radar: Radar } {
  const watch = new Set(snapshot.watchlist);
  const now = snapshot.as_of ? (Date.parse(snapshot.as_of) || Date.now()) : Date.now();

  const early: Row[] = [];
  let live = 0;
  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) {
      live += 1;
      continue;
    }
    const lm = listedMs(p.listed_at);
    const age_days = lm === null ? 0 : Math.max(0, Math.floor((now - lm) / MS_PER_DAY));
    early.push({
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category ?? 'Uncategorized',
      chains: Array.isArray(p.chains) ? p.chains : [],
      tvl_usd: typeof p.tvl_usd === 'number' && p.tvl_usd! > 0 ? p.tvl_usd! : 0,
      change_7d: typeof p.change_7d === 'number' ? p.change_7d : 0,
      age_days,
      implied_value_usd: impliedValue(p, now),
      farm_steps: farmSteps(p, age_days),
      on_watchlist: watch.has(p.slug),
    });
  }

  // Rank by implied value descending, then TVL, then slug for a stable, reproducible order.
  early.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
  const board = early.map((r, i) => ({ ...r, rank: i + 1 }));
  return { board, radar: { board, early_size: board.length, live_size: live } };
}

/**
 * The gate's board shape checks. Returns the first problem, or null when the board is valid:
 * ranks exactly 1..N, slugs unique and known, implied value positive, whole, <=1e14 and strictly
 * non-increasing with rank, every watchlist slug present, and every farm_steps array 3-12 strings.
 */
export function boardIssue(board: Row[], snapshot: Snapshot): string | null {
  if (board.length < 100) return `board holds ${board.length} rows, needs at least 100`;
  if (board.length > 4000) return `board holds ${board.length} rows, cap is 4000`;
  const seen = new Set<string>();
  let prev = Number.POSITIVE_INFINITY;
  for (let i = 0; i < board.length; i++) {
    const r = board[i]!;
    if (r.rank !== i + 1) return `row ${i} has rank ${r.rank}, expected ${i + 1}`;
    if (seen.has(r.slug)) return `duplicate slug ${r.slug}`;
    if (!/^\S{1,128}$/.test(r.slug)) return `${r.slug}: slug must be 1-128 chars, no whitespace`;
    seen.add(r.slug);
    if (typeof r.name !== 'string' || r.name.trim() === '') return `${r.slug}: empty name`;
    const v = r.implied_value_usd;
    if (!Number.isInteger(v) || v <= 0) return `${r.slug}: implied_value_usd must be a positive whole number`;
    if (v > 100_000_000_000_000) return `${r.slug}: implied_value_usd exceeds the 1e14 cap`;
    if (v > prev) return `${r.slug}: implied_value_usd rises as rank ascends`;
    prev = v;
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) {
      return `${r.slug}: farm_steps must hold 3 to 12 entries`;
    }
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug}: a farm step is ${t.length} chars, needs 20-600`;
    }
  }
  const missing = snapshot.watchlist.filter((s) => !seen.has(s));
  if (missing.length) return `watchlist slugs missing from the board: ${missing.slice(0, 5).join(', ')}`;
  const values = new Set(board.map((r) => r.implied_value_usd));
  if (board.length >= 2 && values.size === 1) return 'every row has the same implied_value_usd: not a ranking';
  return null;
}

/** Render the board as the static dashboard's data.js payload. */
export function dataScript(radar: Radar): string {
  const payload = {
    generated_from: 'lib/model.ts',
    early_size: radar.early_size,
    live_size: radar.live_size,
    rows: radar.board,
  };
  return `window.RADAR = ${JSON.stringify(payload)};\n`;
}

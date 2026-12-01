// Leading-signal backtest for IREN — pure functions shared by the dashboard
// (LeadingSignals section) and the CLI (scripts/lead-lag-backtest.ts).
//
// Question: which signals, observed at today's close, have predicted IREN's
// return over the next 1, 5 or 20 trading days?
//
// Rules that keep the test honest:
//  - A signal at day t uses only data known by t's close. The forward return
//    runs from t's close to t+h's close, so you could actually have traded it.
//  - Raw IREN returns are the target. Sector AI sentiment is kept in, not
//    stripped out, because that's the trade you'd actually be holding.
//  - Overlapping windows and slow-moving signals are counted at their
//    effective (independent) sample size, not the raw day count.
//  - Every signal is scored on the first 60% of its history and re-checked
//    on the last 40% it never saw. A "lead" must hold in both.
//  - Many signals × horizons are tested at once, so the strongest label also
//    needs to survive a Bonferroni correction for the number of tests.

import type { PricePoint } from './eventStudy';

export const LL_TARGET = 'IREN';
export const LL_PEERS = ['CRWV', 'NBIS', 'WULF', 'CIFR'] as const;
/** Tickers the backtest reads from market_prices. */
export const LL_TICKERS = ['IREN', 'CRWV', 'NBIS', 'WULF', 'CIFR', 'QQQ', 'SMH', 'NVDA', 'BTC-USD'];
/** Start of IREN's AI-cloud era: it bought its first H100s and began
 *  marketing AI cloud in early 2024. */
export const LL_START = '2024-01-01';
export const HORIZONS = [1, 5, 20] as const;
export type Horizon = (typeof HORIZONS)[number];

// Tickers that trade on weekends and whose daily bar closes after the US close
// (Yahoo dates crypto bars in UTC). Use the previous calendar day's bar so a
// US trading day never sees a price set after 4 pm ET.
const LAGGED_BY_ONE_DAY = new Set(['BTC-USD']);

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export type EventCategory = 'policy' | 'capex' | 'iren_contract' | 'peer_contract' | 'supply' | 'earnings';

export interface SignalEvent {
  date: string; // first trading day the news could be acted on (YYYY-MM-DD)
  category: EventCategory;
  label: string;
  /** Expected sign for IREN if the narrative is right: +1 bullish, −1 bearish. */
  expected?: 1 | -1;
  source_url?: string | null;
}

export interface GpuRatePoint {
  month: string; // YYYY-MM, the month the rate describes
  usdPerHour: number;
  gpu: 'H100';
  source: string;
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------

export type Confidence = 'leads' | 'hint' | 'unstable' | 'none' | 'too_little_data';

export interface HorizonScore {
  horizon: Horizon;
  n: number; // days with both signal and forward return
  nEff: number; // independent observations after overlap/persistence
  ic: number; // Spearman rank correlation, full sample
  pValue: number; // two-sided, on nEff
  icTrain: number; // first 60%
  icTest: number; // last 40%
  testStart: string;
  /** Mean forward return after the top-fifth signal days minus after the bottom-fifth. */
  topMinusBottom: number;
  /** Share of days IREN's forward return had the sign the signal predicted (full sample). */
  hitRate: number;
  confidence: Confidence;
}

export interface SignalScore {
  id: string;
  label: string;
  family: SignalFamily;
  note: string;
  persistence: number;
  firstDate: string | null;
  horizons: HorizonScore[];
  best: HorizonScore | null; // horizon with the strongest held-out evidence
  /** Today's reading and where it sits in its own history (0–1). */
  latest: { date: string; value: number; percentile: number } | null;
}

export interface LagProfile {
  ticker: string;
  /** corr(ticker return on day t, IREN return on day t+k). k>0 = ticker leads. */
  points: { k: number; corr: number; n: number }[];
}

export interface EventCategoryScore {
  category: EventCategory;
  events: number;
  /** IREN's move on the event day itself (close before → close of the day). */
  avgReaction: number;
  horizons: {
    horizon: Horizon;
    n: number;
    avgForward: number; // mean IREN forward return after events
    baseline: number; // mean forward return over all days
    excess: number;
    hitRate: number; // share of events followed by a positive forward return
    pValue: number; // vs random-date draws of the same size
    confidence: Confidence;
  }[];
  rows: {
    event: SignalEvent;
    status: 'ok' | 'pending';
    day?: string;
    reaction?: number;
    fwd: Partial<Record<Horizon, number>>;
  }[];
}

export interface BacktestResult {
  start: string;
  end: string;
  tradingDays: number;
  tests: number; // signal × horizon tests run (for the multiple-testing note)
  bonferroniP: number;
  expectedFalseHints: number;
  signals: SignalScore[]; // ranked
  lagProfiles: LagProfile[];
  events: EventCategoryScore[];
  baseline: Record<Horizon, { mean: number; upShare: number }>;
}

// ---------------------------------------------------------------------------
// Small stats helpers
// ---------------------------------------------------------------------------

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : NaN);

function ranks(xs: number[]): number[] {
  const idx = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(xs.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const r = (i + j) / 2;
    for (let k = i; k <= j; k++) out[idx[k][1]] = r;
    i = j + 1;
  }
  return out;
}

export function pearson(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 3) return NaN;
  const ma = mean(a);
  const mb = mean(b);
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : NaN;
}

export const spearman = (a: number[], b: number[]) => pearson(ranks(a), ranks(b));

// Standard normal CDF (Abramowitz–Stegun 7.1.26).
function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** Two-sided p-value for a correlation r on nEff independent observations. */
export function corrPValue(r: number, nEff: number): number {
  if (!Number.isFinite(r) || nEff < 4) return 1;
  const t = (r * Math.sqrt(nEff - 2)) / Math.sqrt(Math.max(1e-12, 1 - r * r));
  return 2 * (1 - normCdf(Math.abs(t)));
}

// Deterministic RNG so the dashboard and CLI agree run to run.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Price panel
// ---------------------------------------------------------------------------

interface Panel {
  days: string[]; // IREN trading days, ascending
  close: Map<string, (number | null)[]>; // per ticker, aligned to days (as-of)
}

function prevDay(d: string): string {
  return new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

function buildPanel(prices: PricePoint[], start: string): Panel {
  const byTicker = new Map<string, PricePoint[]>();
  for (const p of prices) {
    if (!Number.isFinite(p.close) || p.close <= 0) continue;
    const list = byTicker.get(p.ticker) ?? [];
    list.push(p);
    byTicker.set(p.ticker, list);
  }
  for (const list of byTicker.values()) list.sort((a, b) => a.trade_date.localeCompare(b.trade_date));

  const days = (byTicker.get(LL_TARGET) ?? []).map((p) => p.trade_date).filter((d) => d >= start);
  const close = new Map<string, (number | null)[]>();
  for (const [ticker, list] of byTicker) {
    const lagged = LAGGED_BY_ONE_DAY.has(ticker);
    const out: (number | null)[] = [];
    let j = -1;
    for (const d of days) {
      const asOf = lagged ? prevDay(d) : d;
      while (j + 1 < list.length && list[j + 1].trade_date <= asOf) j++;
      // A stale price (no bar within 5 calendar days) counts as missing.
      const ok = j >= 0 && Date.parse(asOf) - Date.parse(list[j].trade_date) <= 5 * 86_400_000;
      out.push(ok ? list[j].close : null);
    }
    close.set(ticker, out);
  }
  return { days, close };
}

function ret(panel: Panel, ticker: string, i: number, lookback: number): number | null {
  const c = panel.close.get(ticker);
  if (!c || i - lookback < 0) return null;
  const a = c[i - lookback];
  const b = c[i];
  return a != null && b != null ? b / a - 1 : null;
}

function basketRet(panel: Panel, i: number, lookback: number): number | null {
  const rs = LL_PEERS.map((t) => ret(panel, t, i, lookback)).filter((x): x is number => x != null);
  return rs.length >= 2 ? mean(rs) : null;
}

function fwd(panel: Panel, i: number, h: number): number | null {
  const c = panel.close.get(LL_TARGET)!;
  if (i + h >= c.length) return null;
  const a = c[i];
  const b = c[i + h];
  return a != null && b != null ? b / a - 1 : null;
}

// ---------------------------------------------------------------------------
// Signal definitions
// ---------------------------------------------------------------------------

export type SignalFamily = 'peers' | 'sector' | 'catch_up' | 'momentum' | 'gpu_rates' | 'crypto';

interface SignalDef {
  id: string;
  label: string;
  family: SignalFamily;
  note: string;
  /** Days a reading stays roughly the same (its own overlap). */
  persistence: number;
  value: (panel: Panel, i: number, ctx: Ctx) => number | null;
}

interface Ctx {
  gpuChange3m: (day: string) => number | null;
  gpuChange1m: (day: string) => number | null;
}

const SIGNALS: SignalDef[] = [
  {
    id: 'crwv_1d', label: 'CoreWeave, last day', family: 'peers', persistence: 1,
    note: "CRWV's return today. Does the biggest neocloud move first?",
    value: (p, i) => ret(p, 'CRWV', i, 1),
  },
  {
    id: 'nbis_1d', label: 'Nebius, last day', family: 'peers', persistence: 1,
    note: "NBIS's return today.",
    value: (p, i) => ret(p, 'NBIS', i, 1),
  },
  {
    id: 'peers_1d', label: 'Neocloud peers, last day', family: 'peers', persistence: 1,
    note: 'Equal-weight CRWV, NBIS, WULF, CIFR, today.',
    value: (p, i) => basketRet(p, i, 1),
  },
  {
    id: 'peers_5d', label: 'Neocloud peers, last week', family: 'peers', persistence: 5,
    note: 'Peer basket over the last 5 trading days.',
    value: (p, i) => basketRet(p, i, 5),
  },
  {
    id: 'gap_5d', label: 'IREN behind peers, last week', family: 'catch_up', persistence: 5,
    note: 'Peer basket minus IREN over 5 days. Positive = IREN lagged; does it catch up?',
    value: (p, i) => {
      const b = basketRet(p, i, 5);
      const t = ret(p, LL_TARGET, i, 5);
      return b != null && t != null ? b - t : null;
    },
  },
  {
    id: 'gap_20d', label: 'IREN behind peers, last month', family: 'catch_up', persistence: 20,
    note: 'Peer basket minus IREN over 20 days.',
    value: (p, i) => {
      const b = basketRet(p, i, 20);
      const t = ret(p, LL_TARGET, i, 20);
      return b != null && t != null ? b - t : null;
    },
  },
  {
    id: 'smh_1d', label: 'Chip stocks (SMH), last day', family: 'sector', persistence: 1,
    note: 'Semiconductor ETF today: the AI-wide mood.',
    value: (p, i) => ret(p, 'SMH', i, 1),
  },
  {
    id: 'smh_5d', label: 'Chip stocks (SMH), last week', family: 'sector', persistence: 5,
    note: 'Semiconductor ETF over 5 days.',
    value: (p, i) => ret(p, 'SMH', i, 5),
  },
  {
    id: 'nvda_1d', label: 'Nvidia, last day', family: 'sector', persistence: 1,
    note: "NVDA's return today.",
    value: (p, i) => ret(p, 'NVDA', i, 1),
  },
  {
    id: 'qqq_1d', label: 'Nasdaq-100, last day', family: 'sector', persistence: 1,
    note: 'QQQ today: the broad tech market.',
    value: (p, i) => ret(p, 'QQQ', i, 1),
  },
  {
    id: 'btc_1d', label: 'Bitcoin, last day', family: 'crypto', persistence: 1,
    note: "IREN's old business. Uses the prior day's bar so nothing leaks past the US close.",
    value: (p, i) => ret(p, 'BTC-USD', i, 1),
  },
  {
    id: 'iren_5d', label: 'IREN own trend, last week', family: 'momentum', persistence: 5,
    note: 'Does IREN keep going (momentum) or snap back (reversal)?',
    value: (p, i) => ret(p, LL_TARGET, i, 5),
  },
  {
    id: 'iren_20d', label: 'IREN own trend, last month', family: 'momentum', persistence: 20,
    note: 'IREN over the last 20 trading days.',
    value: (p, i) => ret(p, LL_TARGET, i, 20),
  },
  {
    id: 'gpu_3m', label: 'H100 rental rate, 3-month change', family: 'gpu_rates', persistence: 63,
    note: 'Monthly H100 $/hr, counted only from the month after it is published. Very few independent points.',
    value: (p, i, ctx) => ctx.gpuChange3m(p.days[i]),
  },
  {
    id: 'gpu_1m', label: 'H100 rental rate, 1-month change', family: 'gpu_rates', persistence: 21,
    note: 'Same series, month-over-month.',
    value: (p, i, ctx) => ctx.gpuChange1m(p.days[i]),
  },
];

function gpuContext(points: GpuRatePoint[]): Ctx {
  const sorted = [...points].sort((a, b) => a.month.localeCompare(b.month));
  // A month's rate is assumed public from the 1st of the following month.
  const knownFrom = (m: string) => {
    const [y, mo] = m.split('-').map(Number);
    const d = new Date(Date.UTC(y, mo, 1)); // month index mo = next month
    return d.toISOString().slice(0, 10);
  };
  const withKnown = sorted.map((p) => ({ ...p, known: knownFrom(p.month) }));
  const latestIdx = (day: string) => {
    let j = -1;
    for (let k = 0; k < withKnown.length; k++) if (withKnown[k].known <= day) j = k;
    return j;
  };
  const change = (lag: number) => (day: string) => {
    const j = latestIdx(day);
    if (j - lag < 0) return null;
    // Require consecutive months so a gap in the series isn't read as a 1-month move.
    const a = withKnown[j - lag];
    const b = withKnown[j];
    const months = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7));
    if (months(b.month) - months(a.month) !== lag) return null;
    return b.usdPerHour / a.usdPerHour - 1;
  };
  return { gpuChange3m: change(3), gpuChange1m: change(1) };
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

function label(
  p: number,
  icTrain: number,
  icTest: number,
  nEff: number,
  bonferroniP: number,
): Confidence {
  if (nEff < 15) return 'too_little_data';
  const sameSign = Math.sign(icTrain) === Math.sign(icTest) && icTrain !== 0;
  if (!sameSign && Math.abs(icTrain) > 0.1 && Math.abs(icTest) > 0.1) return 'unstable';
  if (p < bonferroniP && sameSign) return 'leads';
  if (p < 0.05 && sameSign) return 'hint';
  return 'none';
}

const CONF_RANK: Record<Confidence, number> = { leads: 4, hint: 3, unstable: 1, none: 0, too_little_data: -1 };

function scoreSignal(
  def: SignalDef,
  panel: Panel,
  ctx: Ctx,
  bonferroniP: number,
): SignalScore {
  const vals = panel.days.map((_, i) => def.value(panel, i, ctx));
  const firstIdx = vals.findIndex((v) => v != null);

  const horizons: HorizonScore[] = HORIZONS.map((h) => {
    const xs: number[] = [];
    const ys: number[] = [];
    const ds: string[] = [];
    for (let i = 0; i < panel.days.length; i++) {
      const v = vals[i];
      const f = fwd(panel, i, h);
      if (v == null || f == null) continue;
      xs.push(v);
      ys.push(f);
      ds.push(panel.days[i]);
    }
    const n = xs.length;
    const nEff = Math.floor(n / Math.max(h, def.persistence));
    const ic = spearman(xs, ys);
    const split = Math.floor(n * 0.6);
    // Leave a gap of h days between train and test so their windows don't overlap.
    const icTrain = spearman(xs.slice(0, split), ys.slice(0, split));
    const icTest = spearman(xs.slice(split + h), ys.slice(split + h));
    const pValue = corrPValue(ic, nEff);

    const order = xs.map((_, k) => k).sort((a, b) => xs[a] - xs[b]);
    const q = Math.floor(n / 5);
    const bottom = mean(order.slice(0, q).map((k) => ys[k]));
    const top = mean(order.slice(n - q).map((k) => ys[k]));
    const dir = Math.sign(ic) || 1;
    const hits = xs.filter((x, k) => x !== 0 && ys[k] !== 0 && Math.sign(x) * dir === Math.sign(ys[k])).length;
    const nonzero = xs.filter((x, k) => x !== 0 && ys[k] !== 0).length;

    return {
      horizon: h,
      n,
      nEff,
      ic,
      pValue,
      icTrain,
      icTest,
      testStart: ds[split + h] ?? '',
      topMinusBottom: q > 0 ? top - bottom : NaN,
      hitRate: nonzero ? hits / nonzero : NaN,
      confidence: n < 30 ? 'too_little_data' : label(pValue, icTrain, icTest, nEff, bonferroniP),
    };
  });

  const ranked = [...horizons].sort(
    (a, b) =>
      CONF_RANK[b.confidence] - CONF_RANK[a.confidence] ||
      Math.abs(b.icTest || 0) - Math.abs(a.icTest || 0),
  );

  let latest: SignalScore['latest'] = null;
  for (let i = vals.length - 1; i >= 0; i--) {
    const v = vals[i];
    if (v == null) continue;
    const hist = vals.filter((x): x is number => x != null);
    latest = { date: panel.days[i], value: v, percentile: hist.filter((x) => x <= v).length / hist.length };
    break;
  }

  return {
    id: def.id,
    label: def.label,
    family: def.family,
    note: def.note,
    persistence: def.persistence,
    firstDate: firstIdx >= 0 ? panel.days[firstIdx] : null,
    horizons,
    best: ranked[0] ?? null,
    latest,
  };
}

function lagProfile(panel: Panel, ticker: string, maxLag = 5): LagProfile {
  const points: LagProfile['points'] = [];
  for (let k = -maxLag; k <= maxLag; k++) {
    const a: number[] = [];
    const b: number[] = [];
    for (let i = 1; i < panel.days.length; i++) {
      const j = i + k;
      if (j < 1 || j >= panel.days.length) continue;
      const x = ret(panel, ticker, i, 1);
      const y = ret(panel, LL_TARGET, j, 1);
      if (x == null || y == null) continue;
      a.push(x);
      b.push(y);
    }
    points.push({ k, corr: pearson(a, b), n: a.length });
  }
  return { ticker, points };
}

function scoreEvents(panel: Panel, events: SignalEvent[]): EventCategoryScore[] {
  const iren = panel.close.get(LL_TARGET)!;
  const allFwd = new Map<Horizon, number[]>(
    HORIZONS.map((h) => [h, panel.days.map((_, i) => fwd(panel, i, h)).filter((x): x is number => x != null)]),
  );
  const cats: EventCategory[] = ['policy', 'capex', 'iren_contract', 'peer_contract', 'supply', 'earnings'];

  return cats
    .map((category) => {
      const evs = events.filter((e) => e.category === category).sort((a, b) => a.date.localeCompare(b.date));
      const rows: EventCategoryScore['rows'] = evs.map((event) => {
        const i = panel.days.findIndex((d) => d >= event.date);
        if (i < 1) return { event, status: 'pending' as const, fwd: {} };
        const prev = iren[i - 1];
        const cur = iren[i];
        const f: Partial<Record<Horizon, number>> = {};
        for (const h of HORIZONS) {
          const v = fwd(panel, i, h);
          if (v != null) f[h] = v;
        }
        return {
          event,
          status: 'ok' as const,
          day: panel.days[i],
          reaction: prev != null && cur != null ? cur / prev - 1 : undefined,
          fwd: f,
        };
      });
      const ok = rows.filter((r) => r.status === 'ok');
      const rng = mulberry32(category.length * 7919 + evs.length);

      const horizons = HORIZONS.map((h) => {
        const xs = ok.map((r) => r.fwd[h]).filter((x): x is number => x != null);
        const pool = allFwd.get(h)!;
        const baseline = mean(pool);
        const avg = mean(xs);
        // Empirical p: how often do random sets of the same size, drawn from
        // all days, sit at least this far from the average day?
        let extreme = 0;
        const DRAWS = 2000;
        if (xs.length && pool.length) {
          for (let d = 0; d < DRAWS; d++) {
            let s = 0;
            for (let k = 0; k < xs.length; k++) s += pool[Math.floor(rng() * pool.length)];
            if (Math.abs(s / xs.length - baseline) >= Math.abs(avg - baseline)) extreme++;
          }
        }
        const pValue = xs.length ? (extreme + 1) / (DRAWS + 1) : 1;
        const confidence: Confidence =
          xs.length < 5 ? 'too_little_data' : pValue < 0.01 ? 'leads' : pValue < 0.05 ? 'hint' : 'none';
        return {
          horizon: h,
          n: xs.length,
          avgForward: avg,
          baseline,
          excess: avg - baseline,
          hitRate: xs.length ? xs.filter((x) => x > 0).length / xs.length : NaN,
          pValue,
          confidence,
        };
      });

      return {
        category,
        events: ok.length,
        avgReaction: mean(ok.map((r) => r.reaction).filter((x): x is number => x != null)),
        horizons,
        rows,
      };
    })
    .filter((c) => c.rows.length > 0);
}

export function runBacktest(
  prices: PricePoint[],
  events: SignalEvent[],
  gpu: GpuRatePoint[],
  start = LL_START,
): BacktestResult {
  const panel = buildPanel(prices, start);
  const ctx = gpuContext(gpu);
  const tests = SIGNALS.length * HORIZONS.length;
  const bonferroniP = 0.05 / tests;

  const signals = SIGNALS.map((d) => scoreSignal(d, panel, ctx, bonferroniP)).sort(
    (a, b) =>
      CONF_RANK[b.best?.confidence ?? 'none'] - CONF_RANK[a.best?.confidence ?? 'none'] ||
      Math.abs(b.best?.icTest || 0) - Math.abs(a.best?.icTest || 0),
  );

  const baseline = Object.fromEntries(
    HORIZONS.map((h) => {
      const xs = panel.days.map((_, i) => fwd(panel, i, h)).filter((x): x is number => x != null);
      return [h, { mean: mean(xs), upShare: xs.filter((x) => x > 0).length / (xs.length || 1) }];
    }),
  ) as BacktestResult['baseline'];

  return {
    start: panel.days[0] ?? start,
    end: panel.days[panel.days.length - 1] ?? start,
    tradingDays: panel.days.length,
    tests,
    bonferroniP,
    expectedFalseHints: tests * 0.05,
    signals,
    lagProfiles: ['CRWV', 'NBIS', 'SMH', 'BTC-USD'].map((t) => lagProfile(panel, t)),
    events: scoreEvents(panel, events),
    baseline,
  };
}

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  leads: 'Leads',
  hint: 'Weak hint',
  unstable: 'Flipped',
  none: 'No edge',
  too_little_data: 'Too little data',
};

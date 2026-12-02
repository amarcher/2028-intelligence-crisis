// Leading-signal backtest for IREN, runnable without the database.
// Fetches daily closes from Yahoo Finance, runs src/lib/leadLag.ts, and writes
// scripts/out/lead-lag-report.md and scripts/out/lead-lag.json.
//
// Run with Node 22.6+ (native TypeScript):  node scripts/lead-lag-backtest.ts

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_EVENTS, fmtPct, type PricePoint } from '../src/lib/eventStudy.ts';
import { CONFIDENCE_LABEL, LL_TICKERS, runBacktest, type SignalEvent } from '../src/lib/leadLag.ts';
import { CATEGORY_LABEL, CURATED_EVENTS, GPU_H100_MONTHLY } from '../src/lib/signalData.ts';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), 'out');

async function fetchYahoo(ticker: string, range = '5y'): Promise<PricePoint[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?range=${range}&interval=1d`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`${ticker}: HTTP ${res.status}`);
  const json = await res.json();
  const r = json.chart.result[0];
  const ts: number[] = r.timestamp;
  const closes: (number | null)[] = r.indicators.adjclose?.[0]?.adjclose ?? r.indicators.quote[0].close;
  return ts.flatMap((t, i) => {
    const c = closes[i];
    return c == null ? [] : [{ ticker, trade_date: new Date(t * 1000).toISOString().slice(0, 10), close: c }];
  });
}

const pct = (x: number) => fmtPct(x);
const r2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '—');

async function main() {
  const prices = (await Promise.all(LL_TICKERS.map((t) => fetchYahoo(t)))).flat();
  const policy: SignalEvent[] = SEED_EVENTS.filter((e) => e.kind === 'policy').map((e) => ({
    date: e.event_date,
    category: 'policy',
    label: e.label,
  }));
  const res = runBacktest(prices, [...policy, ...CURATED_EVENTS], GPU_H100_MONTHLY);

  const lines: string[] = [];
  lines.push(`# IREN leading-signal backtest`, '');
  lines.push(`${res.start} to ${res.end}, ${res.tradingDays} trading days. ${res.tests} signal × horizon tests;`);
  lines.push(`by chance alone ~${res.expectedFalseHints.toFixed(1)} would show p < 0.05. "Leads" needs p < ${res.bonferroniP.toFixed(4)} and the same sign on held-out data.`, '');
  lines.push(`Baseline IREN forward return: ` + Object.entries(res.baseline).map(([h, b]) => `${h}d avg ${pct(b.mean)}, up ${(b.upShare * 100).toFixed(0)}% of the time`).join('; '), '');
  lines.push('## Continuous signals (ranked)', '');
  lines.push('| Signal | Since | Horizon | n eff | IC all | IC train | IC test | Top−bottom fifth | Hit rate | Verdict |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const s of res.signals) {
    for (const h of s.horizons) {
      lines.push(`| ${s.label} | ${s.firstDate ?? '—'} | ${h.horizon}d | ${h.nEff} | ${r2(h.ic)} | ${r2(h.icTrain)} | ${r2(h.icTest)} | ${pct(h.topMinusBottom)} | ${(h.hitRate * 100).toFixed(0)}% | ${CONFIDENCE_LABEL[h.confidence]} (p=${h.pValue.toFixed(3)}) |`);
    }
  }
  lines.push('', '## Lead/lag profile (corr of ticker day t with IREN day t+k)', '');
  for (const p of res.lagProfiles) {
    lines.push(`- ${p.ticker}: ` + p.points.map((x) => `k=${x.k}: ${r2(x.corr)}`).join(', '));
  }
  lines.push('', '## Events', '');
  for (const c of res.events) {
    lines.push(`### ${CATEGORY_LABEL[c.category]} (${c.events} events, avg same-day IREN move ${pct(c.avgReaction)})`, '');
    for (const h of c.horizons) {
      lines.push(`- ${h.horizon}d after: avg ${pct(h.avgForward)} vs baseline ${pct(h.baseline)} (excess ${pct(h.excess)}), up ${(h.hitRate * 100).toFixed(0)}%, p=${h.pValue.toFixed(3)} → ${CONFIDENCE_LABEL[h.confidence]}`);
    }
    for (const r of c.rows) {
      lines.push(`  - ${r.event.date} ${r.event.label}: ` + (r.status === 'pending' ? 'pending' : `day ${pct(r.reaction ?? NaN)}, +1d ${pct(r.fwd[1] ?? NaN)}, +5d ${pct(r.fwd[5] ?? NaN)}, +20d ${pct(r.fwd[20] ?? NaN)}`));
    }
    lines.push('');
  }
  lines.push('## Current readings', '');
  for (const s of res.signals) {
    if (s.latest) lines.push(`- ${s.label}: ${pct(s.latest.value)} on ${s.latest.date} (${(s.latest.percentile * 100).toFixed(0)}th percentile of its history)`);
  }

  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'lead-lag-report.md'), lines.join('\n') + '\n');
  await writeFile(join(OUT_DIR, 'lead-lag.json'), JSON.stringify(res, null, 2));
  await writeFile(join(OUT_DIR, 'prices.json'), JSON.stringify(prices));
  console.log(lines.join('\n'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

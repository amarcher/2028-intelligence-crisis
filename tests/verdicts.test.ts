import { strict as assert } from 'node:assert';
import { computeEventStudy, type PricePoint, type PolicyEvent } from '../src/lib/eventStudy.ts';
import { computeSignals } from '../src/lib/signals.ts';
import { computeProximity } from '../src/lib/proximity.ts';
import { policyVerdict, thesisVerdict } from '../src/lib/verdicts.ts';

// 60 trading days; the basket wobbles ±2% a day against a flat index.
function syntheticPrices(): PricePoint[] {
  const out: PricePoint[] = [];
  const level: Record<string, number> = { IREN: 10, CRWV: 10, NBIS: 10, WULF: 10, CIFR: 10, QQQ: 100 };
  const start = Date.parse('2026-08-03T00:00:00Z');
  for (let i = 0; i < 60; i++) {
    const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    for (const t of Object.keys(level)) {
      if (i > 0 && t !== 'QQQ') level[t] *= i % 2 ? 1.02 : 0.98;
      out.push({ ticker: t, trade_date: date, close: level[t] });
    }
  }
  return out;
}

Deno.test('Event study reports a rolling-window noise baseline the same length as event windows', () => {
  const events: PolicyEvent[] = [{ event_date: '2026-08-20', kind: 'policy', label: 'x' }];
  const study = computeEventStudy(syntheticPrices(), events);
  assert.ok(Number.isFinite(study.typicalWindowLayer1));
  assert.ok(study.typicalWindowLayer1 > 0);
  // IREN moves exactly like its peers, so IREN-vs-group noise is zero.
  assert.ok(Math.abs(study.typicalWindowLayer2) < 1e-9);
});

Deno.test('Policy verdict says "no effect" when policy windows move less than normal noise', () => {
  const study = computeEventStudy(syntheticPrices(), [{ event_date: '2026-08-20', kind: 'policy', label: 'x' }]);
  const quiet = {
    ...study,
    summary: study.summary.map((s) => (s.kind === 'policy' ? { ...s, avgAbsLayer1: study.typicalWindowLayer1 * 0.4 } : s)),
  };
  const v = policyVerdict(quiet, [{ close_time: '2027-01-01T00:00:00Z', yes_price: 0.23 }]);
  assert.equal(v.tone, 'against');
  assert.equal(v.confidence, 'low');
  assert.match(v.headline, /has not moved/);
  assert.ok(v.watch.some((w) => /23% by 2027-01-01/.test(w)));
});

Deno.test('Policy verdict flags policy days that stand out', () => {
  const study = computeEventStudy(syntheticPrices(), [{ event_date: '2026-08-20', kind: 'policy', label: 'x' }]);
  const loud = {
    ...study,
    summary: study.summary.map((s) => (s.kind === 'policy' ? { ...s, avgAbsLayer1: study.typicalWindowLayer1 * 3 } : s)),
  };
  assert.equal(policyVerdict(loud).tone, 'supports');
});

Deno.test('Policy verdict with no completed policy windows says so', () => {
  const study = computeEventStudy([], [{ event_date: '2026-12-10', kind: 'policy', label: 'future' }]);
  assert.equal(policyVerdict(study).tone, 'unknown');
});

Deno.test('Thesis verdict with no data reports no reading', () => {
  const now = new Date('2026-11-08T16:00:00Z');
  const signals = computeSignals({ jolts: [], claims: [], sp500: [], caseShiller: [], saas: [], hyOas: [], now });
  const proximity = computeProximity({ jolts: [], claims: [], caseShiller: [], hyOas: [], saas: [], sp500Fired: false });
  const v = thesisVerdict({ signals, proximity });
  assert.equal(v.tone, 'unknown');
});

Deno.test('Thesis verdict notes software beating AI as evidence against', () => {
  const now = new Date('2026-11-08T16:00:00Z');
  const signals = computeSignals({ jolts: [], claims: [], sp500: [], caseShiller: [], saas: [], hyOas: [], now });
  const pending = { ...signals, signals: signals.signals.map((s) => ({ ...s, state: 'pending' as const })) };
  const proximity = computeProximity({ jolts: [], claims: [], caseShiller: [], hyOas: [], saas: [], sp500Fired: false });
  const v = thesisVerdict({ signals: pending, proximity, saasVsAi20d: 1.3 });
  assert.equal(v.tone, 'against');
  assert.ok(v.evidence.some((e) => /beating AI stocks by 1.3/.test(e)));
});

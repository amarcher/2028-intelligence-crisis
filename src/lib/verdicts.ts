// Plain-English verdicts for the two hypotheses the dashboard tracks.
// Pure functions (no React) so they can be unit tested alongside signals.ts.
//
// Each verdict answers three questions a reader actually has:
//   1. What does the data say right now?  (headline + evidence)
//   2. How much should I trust that?       (confidence + why)
//   3. What would change my mind?           (watch list)

import type { SignalsResult } from './signals.ts';
import type { TriggerProximity } from './proximity.ts';
import type { EventStudyResult } from './eventStudy.ts';

const sentence = (label: string) => label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();

export type Tone = 'supports' | 'against' | 'mixed' | 'unknown';
export type Confidence = 'low' | 'medium' | 'high';

export interface Verdict {
  headline: string;
  tone: Tone;
  confidence: Confidence;
  confidenceWhy: string;
  evidence: string[];
  watch: string[];
}


// ---------------------------------------------------------------------------
// Original thesis: AI displaces white-collar work → spending falls → contagion
// ---------------------------------------------------------------------------

export interface ThesisInput {
  signals: SignalsResult;
  proximity: TriggerProximity[];
  /** SaaS basket return minus AI basket return over 20 sessions, in percent. */
  saasVsAi20d?: number | null;
}

export function thesisVerdict({ signals, proximity, saasVsAi20d }: ThesisInput): Verdict {
  const total = signals.signals.length;
  const fired = signals.signals.filter((s) => s.state === 'fired');
  const unknown = signals.signals.filter((s) => s.state === 'unknown');
  const evidence: string[] = [];
  const watch: string[] = [];

  if (total === 0 || unknown.length === total) {
    return {
      headline: 'No current reading — the economic data has not loaded.',
      tone: 'unknown',
      confidence: 'low',
      confidenceWhy: 'No inputs available.',
      evidence: [],
      watch: [],
    };
  }

  evidence.push(
    fired.length === 0
      ? `0 of ${total} danger lines crossed.`
      : `${fired.length} of ${total} danger lines crossed: ${fired.map((s) => s.label.toLowerCase()).join(', ')}.`,
  );

  if (saasVsAi20d != null && Number.isFinite(saasVsAi20d)) {
    evidence.push(
      saasVsAi20d < 0
        ? `Software stocks are lagging AI stocks by ${Math.abs(saasVsAi20d).toFixed(1)} points over 20 trading days, which fits the thesis.`
        : `Software stocks are beating AI stocks by ${saasVsAi20d.toFixed(1)} points over 20 trading days, which cuts against the thesis.`,
    );
  }

  const labor = signals.signals.filter((s) => s.key === 'jolts' || s.key === 'claims');
  if (labor.length && labor.every((s) => s.state === 'pending')) {
    evidence.push(`The labor market, the core of the thesis, shows no break: openings ${labor[0].reading}, weekly jobless filings ${labor[1]?.reading ?? '—'}.`);
  }

  if (unknown.length) evidence.push(`${unknown.length} reading${unknown.length > 1 ? 's are' : ' is'} stale or missing.`);

  // Watch: the closest pending lines first, then anything already crossed (does it persist?).
  const pending = proximity
    .filter((p) => p.progressPct != null && p.etaMonths !== 0)
    .filter((p) => signals.signals.find((s) => s.key === p.key)?.state === 'pending')
    .sort((a, b) => (b.progressPct ?? 0) - (a.progressPct ?? 0));
  for (const p of pending.slice(0, 2)) {
    const pace = p.etaMonths == null ? 'not moving toward the line at its current pace' : `about ${p.etaMonths} months away at its current pace`;
    watch.push(`${p.label}: ${Math.min(p.progressPct ?? 0, 100)}% of the way, ${pace}.`);
  }
  for (const s of fired) watch.push(`${sentence(s.label)}: already crossed. Watch whether it holds or pulls back.`);
  if (signals.signals.find((s) => s.key === 'claims')?.state === 'pending') {
    watch.push('Weekly jobless filings above 300K would be the clearest sign the thesis is starting.');
  }

  let headline: string;
  let tone: Tone;
  if (fired.length >= 3) {
    headline = 'The crisis chain looks underway: several danger lines have crossed.';
    tone = 'supports';
  } else if (fired.length === 2) {
    headline = 'Early signs: two danger lines have crossed, but the labor market is the tell.';
    tone = 'mixed';
  } else {
    headline = 'Not showing up yet. The economy looks like a normal slowdown, not an AI-driven crisis.';
    tone = 'against';
  }

  return {
    headline,
    tone,
    confidence: 'low',
    confidenceWhy:
      'The thresholds are judgment calls that have never been tested, and most readings are monthly and lag by weeks. The thesis targets 2027–28, so "not yet" is not "wrong".',
    evidence,
    watch: watch.slice(0, 4),
  };
}

// ---------------------------------------------------------------------------
// Neocloud policy: does data center regulation move IREN and its peers?
// ---------------------------------------------------------------------------

export interface PolicyOdds {
  close_time: string | null;
  yes_price: number | null;
}

export function policyVerdict(study: EventStudyResult, odds: PolicyOdds[] = []): Verdict {
  const ok = study.results.filter((r) => r.status === 'ok');
  const policy = ok.filter((r) => r.event.kind === 'policy');
  const other = ok.filter((r) => r.event.kind === 'other');
  const pol = study.summary.find((s) => s.kind === 'policy');
  const oth = study.summary.find((s) => s.kind === 'other');
  const noise = study.typicalWindowLayer1;
  const evidence: string[] = [];
  const watch: string[] = [];

  if (!pol || policy.length === 0 || !Number.isFinite(noise)) {
    return {
      headline: 'Not enough price history around policy events to say anything yet.',
      tone: 'unknown',
      confidence: 'low',
      confidenceWhy: 'No completed policy event windows.',
      evidence: [],
      watch: [],
    };
  }

  const ratio = pol.avgAbsLayer1 / noise;
  const p = (x: number) => (x * 100).toFixed(1);

  evidence.push(
    `Around ${policy.length} policy events, the neocloud group moved ${p(pol.avgAbsLayer1)}% vs the Nasdaq-100 on average. A normal 4-day stretch moves ${p(noise)}%.`,
  );
  if (oth && other.length) {
    evidence.push(
      `Around ${other.length} non-policy events (earnings, big AI news) the group moved ${p(oth.avgAbsLayer1)}%, so company and AI news matter more than regulation.`,
    );
  }
  if (Number.isFinite(study.typicalWindowLayer2) && Number.isFinite(pol.avgAbsLayer2)) {
    const irenVsPeers = pol.avgAbsLayer2 / study.typicalWindowLayer2;
    evidence.push(
      irenVsPeers > 1.25
        ? `IREN did move differently from its peers on policy news (${p(pol.avgAbsLayer2)}% vs ${p(study.typicalWindowLayer2)}% normally), which fits its Texas exposure.`
        : `IREN did not stand out from its peers on policy news (${p(pol.avgAbsLayer2)}% vs ${p(study.typicalWindowLayer2)}% normally).`,
    );
  }

  let headline: string;
  let tone: Tone;
  if (ratio < 0.8) {
    headline = 'Regulation news has not moved the neocloud trade. AI-wide mood explains the swings.';
    tone = 'against';
  } else if (ratio <= 1.5) {
    headline = 'Policy days look like ordinary days. No measurable regulation effect yet.';
    tone = 'against';
  } else {
    headline = 'Policy days stand out: the neocloud group moves more than usual on regulation news.';
    tone = 'supports';
  }

  for (const r of study.results.filter((x) => x.status === 'pending' && x.event.kind === 'policy').slice(-2)) {
    watch.push(`${r.event.event_date}: ${r.event.label}.`);
  }
  const sorted = [...odds].filter((o) => o.yes_price != null).sort((a, b) => (a.close_time ?? '').localeCompare(b.close_time ?? ''));
  if (sorted.length) {
    const near = sorted[0];
    const far = sorted[sorted.length - 1];
    watch.push(
      `Prediction market odds of a state data center moratorium law: ${Math.round(near.yes_price! * 100)}% by ${near.close_time?.slice(0, 10)}` +
        (far !== near ? `, ${Math.round(far.yes_price! * 100)}% by ${far.close_time?.slice(0, 10)}.` : '.') +
        ' A jump here with no move in the stocks would confirm the market is ignoring regulation.',
    );
  }
  watch.push('Each new policy event adds a data point. About 10 would make this a real test.');

  const confidence: Confidence = policy.length >= 20 ? 'high' : policy.length >= 10 ? 'medium' : 'low';
  return {
    headline,
    tone,
    confidence,
    confidenceWhy: `Only ${policy.length} policy events so far, and event windows aren't adjusted for overlapping news. One surprise could flip this.`,
    evidence,
    watch: watch.slice(0, 4),
  };
}


// Hand-curated inputs for the leading-signal backtest (src/lib/leadLag.ts).
//
// Dates are the first trading day the news could be acted on: news released
// after the US close is dated the next trading day. Policy events come from the
// policy_events table in Supabase instead of this file.
//
// Keep this list small and sourced. Adding events after seeing how IREN moved
// is the easiest way to fool yourself, so add new ones as they happen, not in
// hindsight.

import type { GpuRatePoint, SignalEvent } from './leadLag';

export const CURATED_EVENTS: SignalEvent[] = [
  // Hyperscaler capex and AI-demand news (Microsoft, Alphabet, Amazon, Meta guidance).
  { date: '2025-01-22', category: 'capex', expected: 1, label: 'Stargate $500B AI infrastructure plan announced' },
  { date: '2025-01-27', category: 'capex', expected: -1, label: 'DeepSeek R1 shock: "cheap AI" questions capex' },
  { date: '2025-01-30', category: 'capex', expected: 1, label: 'Microsoft and Meta Q4 2024 results reaffirm capex' },
  { date: '2025-02-05', category: 'capex', expected: 1, label: 'Alphabet guides 2025 capex to $75B' },
  { date: '2025-02-07', category: 'capex', expected: 1, label: 'Amazon signals ~$100B 2025 capex' },
  { date: '2025-05-01', category: 'capex', expected: 1, label: 'Microsoft and Meta Q1 2025 results, capex held or raised' },
  { date: '2025-07-24', category: 'capex', expected: 1, label: 'Alphabet raises 2025 capex to $85B' },
  { date: '2025-07-31', category: 'capex', expected: 1, label: 'Microsoft and Meta Q2 2025 results, capex raised' },
  { date: '2025-09-22', category: 'capex', expected: 1, label: 'Nvidia to invest up to $100B in OpenAI' },
  { date: '2025-10-30', category: 'capex', expected: 1, label: 'Microsoft, Alphabet, Meta Q3 2025 results, capex raised' },
  { date: '2026-01-29', category: 'capex', expected: 1, label: 'Microsoft and Meta Q4 2025 results' },
  { date: '2026-02-05', category: 'capex', expected: 1, label: 'Alphabet guides 2026 capex to $175–185B' },
  { date: '2026-02-06', category: 'capex', expected: 1, label: 'Amazon guides ~$200B 2026 capex' },
  {
    date: '2026-04-30', category: 'capex', expected: 1, label: 'Alphabet and Meta raise 2026 capex forecasts',
    source_url: 'https://www.spglobal.com/market-intelligence/en/news-insights/articles/2026/4/microsoft-tops-revenue-estimates-alphabet-meta-raise-2026-capex-forecasts-101213427',
  },
  {
    date: '2026-07-30', category: 'capex', expected: 1, label: 'Meta and Microsoft Q2 2026 results, AI spending up',
    source_url: 'https://axios.com/2026/07/29/meta-microsoft-earnings-reports-ai',
  },

  // IREN's own contracts and milestones.
  {
    date: '2025-11-03', category: 'iren_contract', expected: 1, label: 'IREN signs $9.7B Microsoft AI cloud contract',
    source_url: 'https://iren.gcs-web.com/news-releases/news-release-details/iren-secures-97bn-ai-cloud-contract-microsoft',
  },
  {
    date: '2026-05-07', category: 'iren_contract', expected: 1, label: 'IREN signs $3.4B Nvidia AI cloud contract',
    source_url: 'https://www.nasdaq.com/press-release/iren-secures-34bn-ai-cloud-contract-nvidia-2026-05-07',
  },
  { date: '2026-08-13', category: 'iren_contract', expected: 1, label: 'Microsoft accepts IREN Horizon 1' },
  { date: '2026-10-12', category: 'iren_contract', expected: 1, label: 'Report: IREN in talks with Anthropic (unconfirmed)' },

  // Big neocloud peer contracts.
  { date: '2025-09-09', category: 'peer_contract', expected: 1, label: 'Nebius signs $17.4B Microsoft contract' },
  { date: '2025-09-30', category: 'peer_contract', expected: 1, label: 'CoreWeave signs $14.2B Meta contract' },
  {
    date: '2026-03-17', category: 'peer_contract', expected: 1, label: 'Nebius signs up-to-$27B Meta contract',
    source_url: 'https://siliconangle.com/2026/03/16/nebius-secures-27b-ai-infrastructure-commitment-meta-platforms/',
  },
  {
    date: '2026-04-09', category: 'peer_contract', expected: 1, label: 'CoreWeave signs $21B Meta expansion',
    source_url: 'https://thenextweb.com/news/meta-coreweave-21-billion-ai-cloud-deal',
  },

  // New compute supply from SpaceX/xAI (peripheral: more supply competes with neoclouds).
  { date: '2026-02-03', category: 'supply', expected: -1, label: 'SpaceX acquires xAI (Colossus joins SpaceX)' },
  {
    date: '2026-05-06', category: 'supply', expected: -1, label: 'Anthropic buys all Colossus 1 compute ($1.25B/month)',
    source_url: 'https://en.wikipedia.org/wiki/Initial_public_offering_of_SpaceX',
  },
  { date: '2026-05-20', category: 'supply', expected: -1, label: 'SpaceX S-1 discloses space data center plans' },
  { date: '2026-06-05', category: 'supply', expected: -1, label: 'Google buys Colossus compute (~$920M/month)' },
  { date: '2026-06-12', category: 'supply', expected: -1, label: 'SpaceX IPO starts trading' },
  {
    date: '2026-07-20', category: 'supply', expected: -1, label: 'WSJ: SpaceX in talks to sell compute to the Pentagon',
    source_url: 'https://www.thestar.com.my/tech/tech-news/2026/07/18/musk039s-spacex-in-talks-to-supply-the-pentagon-with-computing-power-wsj-reports',
  },
  {
    date: '2026-11-25', category: 'supply', expected: -1, label: 'FCC approves up to 1M SpaceX orbital compute modules',
    source_url: 'https://www.aljazeera.com/news/2026/11/25/us-grants-spacex-approval-for-1-million-space-data-centres',
  },
];

export const CATEGORY_LABEL: Record<SignalEvent['category'], string> = {
  policy: 'Data center policy',
  capex: 'Hyperscaler capex and AI demand news',
  iren_contract: 'IREN contracts and milestones',
  peer_contract: 'Peer neocloud contracts',
  supply: 'SpaceX/xAI compute supply',
  earnings: 'IREN earnings',
};

// H100 rental rate, $/GPU-hour, one value per month.
//
// There is no free, continuous monthly H100 index back to 2024, so this is a
// splice and should be read as approximate:
//   2024: SemiAnalysis one-year contract survey, quarter midpoints.
//   2025–2026: Silicon Data H100 rental index (SDH100RT) readings.
// Months between anchors are linearly interpolated (marked `interp`).
// Sources: rillor.com/insights/h100-rental-price-history-2023-to-2026,
// silicondata.com/blog/h100-price-spike, uvik.net/blog/gpu-price-index.
const GPU_ANCHORS: [string, number, string][] = [
  ['2024-02', 2.8, 'SemiAnalysis 1-yr contract, Q1 mid'],
  ['2024-05', 2.35, 'SemiAnalysis 1-yr contract, Q2 mid'],
  ['2024-08', 2.3, 'SemiAnalysis 1-yr contract, Q3 mid'],
  ['2024-11', 2.0, 'SemiAnalysis 1-yr contract, Q4 mid'],
  ['2025-01', 2.5, 'Silicon Data index, post-DeepSeek peak'],
  ['2025-02', 2.3, 'Silicon Data index'],
  ['2025-05', 2.37, 'Silicon Data index (May 27)'],
  ['2025-08', 2.24, 'Silicon Data index'],
  ['2025-09', 2.14, 'Silicon Data index, mid-Sep low'],
  ['2025-12', 2.0, 'Silicon Data SDH100RT (Dec 9)'],
  ['2026-01', 2.2, 'Silicon Data SDH100RT (Jan 6)'],
  ['2026-04', 2.47, 'Silicon Data neocloud index trough (Apr 8)'],
  ['2026-05', 2.66, 'Silicon Data neocloud index (May 4–30 avg)'],
  ['2026-06', 2.79, 'Silicon Data neocloud index (Jun 5)'],
  ['2026-07', 2.75, 'Silicon Data neocloud index (Jul 27)'],
  ['2026-10', 2.86, 'Silicon Data SDH100RT (Oct 7–31 avg)'],
  ['2026-11', 3.06, 'Silicon Data SDH100RT (Nov 10)'],
];

function monthIndex(m: string) {
  return Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;
}
function monthStr(i: number) {
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

export const GPU_H100_MONTHLY: GpuRatePoint[] = (() => {
  const out: GpuRatePoint[] = [];
  for (let k = 0; k < GPU_ANCHORS.length; k++) {
    const [m, v, src] = GPU_ANCHORS[k];
    out.push({ month: m, usdPerHour: v, gpu: 'H100', source: src });
    const next = GPU_ANCHORS[k + 1];
    if (!next) break;
    const a = monthIndex(m);
    const b = monthIndex(next[0]);
    for (let i = a + 1; i < b; i++) {
      const v2 = v + ((next[1] - v) * (i - a)) / (b - a);
      out.push({ month: monthStr(i), usdPerHour: Math.round(v2 * 1000) / 1000, gpu: 'H100', source: 'interp' });
    }
  }
  return out;
})();

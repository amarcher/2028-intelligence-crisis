import { EVIDENCE_VERSION } from '../../lib/evidence';
import { useEffect, useState } from 'react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '../../lib/constants';
import { supabase } from '../../lib/supabase';
import ChartSection from '../ui/ChartSection';

interface TaiPoint {
  date: string;
  score: number;
  stance: string;
  version: string;
}

interface EquityPoint {
  date: string;
  agent: number;
  spy: number | null;
}

/** The paper account measured against just buying the S&P 500, and the
 *  agent's fast software-vs-AI score over time. */
export default function AgentCharts() {
  const [tai, setTai] = useState<TaiPoint[]>([]);
  const [equity, setEquity] = useState<EquityPoint[]>([]);

  useEffect(() => {
    if (!supabase) return;
    supabase
      .from('meta_indices')
      .select('observed_at, value, detail')
      .eq('key', 'tai')
      .order('observed_at', { ascending: false })
      .limit(120)
      .then(({ data }) => {
        if (!data) return;
        setTai(
          [...data].reverse().filter(r => !data.some(point => point.detail?.version === EVIDENCE_VERSION) || r.detail?.version === EVIDENCE_VERSION).map((r) => ({
            date: String(r.observed_at).slice(5, 10),
            score: Number(r.value),
            version: (r.detail as { version?: string } | null)?.version ?? 'legacy / unaudited',
            stance: (r.detail as { stance?: string } | null)?.stance ?? '—',
          })),
        );
      });
    supabase
      .from('agent_equity_snapshots')
      .select('taken_at, equity, spy_close')
      .order('taken_at', { ascending: false })
      .limit(500)
      .then(({ data }) => {
        if (!data || data.length === 0) return;
        const chronological = [...data].reverse();
        const first = chronological.find((r) => r.equity != null && r.spy_close != null) ?? chronological[0];
        const baseEq = Number(first.equity) || 1;
        const baseSpy = Number(first.spy_close) || null;
        setEquity(
          chronological.map((r) => ({
            date: String(r.taken_at).slice(5, 10),
            agent: (Number(r.equity) / baseEq) * 100,
            spy: baseSpy && r.spy_close != null ? (Number(r.spy_close) / baseSpy) * 100 : null,
          })),
        );
      });
  }, []);

  const latestTai = tai.length > 0 ? tai[tai.length - 1] : null;

  return (
    <div>
        <p className="text-[11px] my-2" style={{ color: COLORS.textDim }}>Fast-score definition: {latestTai?.version ?? 'unavailable'}. {latestTai?.version !== EVIDENCE_VERSION ? 'Legacy scores used inconsistent revenue cohorts; do not compare them with corrected scores.' : 'Corrected same-company revenue comparisons. This is an unvalidated research score, not a probability.'}</p>
        {/* TAI history */}
        <ChartSection
          title={`FAST SIGNAL (SOFTWARE-VS-AI PRESSURE) — ${latestTai ? `${latestTai.score}/100 · ${latestTai.stance.toUpperCase()} · as of ${latestTai.date}` : 'no history yet (starts recording each agent check-in)'}`}
          height={160}
        >
          <ResponsiveContainer>
            <LineChart data={tai} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
              <XAxis dataKey="date" tick={{ fontSize: 9, fill: COLORS.textDim }} interval="preserveStartEnd" minTickGap={40} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: COLORS.textDim }} />
              <Tooltip
                contentStyle={{ background: COLORS.bg, border: `1px solid ${COLORS.border}`, fontSize: 11 }}
              />
              <Line type="monotone" dataKey="score" stroke={COLORS.accent} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartSection>

        {/* Equity vs SPY */}
        <ChartSection
          title="PAPER ACCOUNT VS JUST BUYING THE S&P 500 (both start at 100)"
          height={160}
        >
          <ResponsiveContainer>
            <LineChart data={equity} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
              <XAxis dataKey="date" tick={{ fontSize: 9, fill: COLORS.textDim }} interval="preserveStartEnd" minTickGap={40} />
              <YAxis domain={['auto', 'auto']} tick={{ fontSize: 9, fill: COLORS.textDim }} />
              <Tooltip
                contentStyle={{ background: COLORS.bg, border: `1px solid ${COLORS.border}`, fontSize: 11 }}
              />
              <Line type="monotone" dataKey="agent" name="agent" stroke={COLORS.accent} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="spy" name="S&P 500" stroke={COLORS.textDim} strokeWidth={1.5} dot={false} strokeDasharray="4 3" />
            </LineChart>
          </ResponsiveContainer>
        </ChartSection>

        <div className="text-[11px] mt-1 leading-[1.5]" style={{ color: COLORS.textDim }}>
          History starts the day the measurement tables went live.
        </div>
    </div>
  );
}

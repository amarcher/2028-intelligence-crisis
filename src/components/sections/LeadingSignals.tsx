import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '../../lib/constants';
import { fmtPct } from '../../lib/eventStudy';
import {
  CONFIDENCE_LABEL,
  LL_TARGET,
  type BacktestResult,
  type Confidence,
  type HorizonScore,
} from '../../lib/leadLag';
import { CATEGORY_LABEL, GPU_H100_MONTHLY } from '../../lib/signalData';
import SectionCard from '../ui/SectionCard';
import MiniStat from '../ui/MiniStat';

const th = 'text-left text-[10px] tracking-[0.08em] font-mono font-bold py-2 pr-3';
const td = 'text-[12px] py-2 pr-3 align-top';

const CONF_COLOR: Record<Confidence, string> = {
  leads: COLORS.positive,
  hint: COLORS.warning,
  unstable: COLORS.accent,
  none: COLORS.textDim,
  too_little_data: COLORS.textDim,
};

function Badge({ c }: { c: Confidence }) {
  return (
    <span
      className="text-[9px] font-bold tracking-[0.08em] font-mono px-1.5 py-[2px] rounded whitespace-nowrap"
      style={{ color: CONF_COLOR[c], border: `1px solid ${CONF_COLOR[c]}` }}
    >
      {CONFIDENCE_LABEL[c].toUpperCase()}
    </span>
  );
}

const r2 = (x: number | undefined) => (x == null || !Number.isFinite(x) ? '—' : x.toFixed(2));
const pct0 = (x: number) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : '—');

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

/** One sentence a non-quant can act on. */
function readout(h: HorizonScore): string {
  if (h.confidence === 'too_little_data') return 'Not enough independent history to judge yet.';
  if (h.confidence === 'unstable') return 'Worked one way early on and the other way later. Treat as noise.';
  if (h.confidence === 'none') return 'No reliable link to what IREN did next.';
  const dir = h.ic > 0 ? 'higher' : 'lower';
  const strength = h.confidence === 'leads' ? 'Held up out of sample' : 'Weak and could be chance';
  return `${strength}: a high reading has meant ${dir} IREN returns over the next ${h.horizon} day${h.horizon > 1 ? 's' : ''} (top vs bottom fifth ${fmtPct(h.topMinusBottom)}).`;
}

interface Props {
  result: BacktestResult;
  isLoading: boolean;
  error: string | null;
}

export default function LeadingSignals({ result, isLoading, error }: Props) {
  const leads = result.signals.filter((s) => s.best?.confidence === 'leads');
  const hints = result.signals.flatMap((s) => s.horizons).filter((h) => h.confidence === 'hint' || h.confidence === 'leads');
  const crwv = result.lagProfiles.find((p) => p.ticker === 'CRWV');
  const gpuLatest = GPU_H100_MONTHLY[GPU_H100_MONTHLY.length - 1];
  const gpu3mAgo = GPU_H100_MONTHLY[GPU_H100_MONTHLY.length - 4];
  const gpuChange = gpuLatest && gpu3mAgo ? gpuLatest.usdPerHour / gpu3mAgo.usdPerHour - 1 : NaN;
  const empty = result.tradingDays < 60;

  return (
    <div id="section-leading-signals">
      <SectionCard
        eyebrow="HYPOTHESIS 2 · LEADING SIGNALS"
        title={`Which signals have called ${LL_TARGET}'s next move?`}
        quote="Each signal is read at today's close and scored against IREN's return over the next 1, 5 and 20 trading days. It is fitted on the first 60% of history and re-checked on the last 40% it never saw."
        accentColor={COLORS.teal}
      >
        {isLoading && (
          <div className="text-[11px] font-mono" style={{ color: COLORS.textDim }}>
            Loading prices…
          </div>
        )}
        {!isLoading && error && (
          <div className="text-[11px] font-mono" style={{ color: COLORS.accent }}>
            Query failed: {error}
          </div>
        )}
        {!isLoading && !error && empty && (
          <div
            className="text-[12px] leading-[1.55] px-4 py-3 rounded"
            style={{ color: COLORS.textDim, background: COLORS.bg, border: `1px dashed ${COLORS.border}` }}
          >
            Not enough price history yet. Invoke <code style={{ color: COLORS.text }}>neocloud-pull</code> with{' '}
            <code style={{ color: COLORS.text }}>{'{"range":"5y"}'}</code> to backfill.
          </div>
        )}

        {!isLoading && !empty && (
          <>
            <div className="grid grid-cols-3 gap-2.5 mb-4 max-md:grid-cols-2 max-sm:grid-cols-1">
              <MiniStat
                label="SIGNALS THAT LEAD"
                value={String(leads.length)}
                change={leads.length ? leads.map((s) => s.label).join(', ') : 'none passed every check'}
                signal={leads.length ? 'reassuring' : 'neutral'}
              />
              <MiniStat
                label="PASSED p < 0.05"
                value={String(hints.length)}
                change={`of ${result.tests} tests; ~${result.expectedFalseHints.toFixed(1)} expected by luck`}
                signal="neutral"
              />
              <MiniStat
                label="HISTORY"
                value={`${result.tradingDays} days`}
                change={`${result.start} → ${result.end}`}
                signal="neutral"
              />
            </div>

            <div className="overflow-x-auto mb-5">
              <table className="w-full" style={{ color: COLORS.text }}>
                <thead style={{ color: COLORS.textDim, borderBottom: `1px solid ${COLORS.border}` }}>
                  <tr>
                    <th className={th}>SIGNAL</th>
                    <th className={th}>VERDICT</th>
                    <th className={th}>HORIZON</th>
                    <th className={th} title="Rank correlation: first 60% → held-out 40%">FIT → HELD OUT</th>
                    <th className={th}>WHAT IT MEANS</th>
                    <th className={th}>READING NOW</th>
                  </tr>
                </thead>
                <tbody>
                  {result.signals.map((s) => {
                    const h = s.best;
                    if (!h) return null;
                    return (
                      <tr key={s.id} style={{ borderBottom: `1px solid ${COLORS.border}` }}>
                        <td className={td}>
                          <div style={{ color: COLORS.textBright }}>{s.label}</div>
                          <div className="text-[10px]" style={{ color: COLORS.textDim }}>
                            {s.note} {s.firstDate ? `Since ${s.firstDate}.` : ''}
                          </div>
                        </td>
                        <td className={td}>
                          <Badge c={h.confidence} />
                        </td>
                        <td className={`${td} font-mono`}>{h.horizon}d</td>
                        <td className={`${td} font-mono whitespace-nowrap`}>
                          {r2(h.icTrain)} → {r2(h.icTest)}
                          <div className="text-[10px]" style={{ color: COLORS.textDim }}>
                            n={h.nEff} · p={h.pValue < 0.001 ? '<0.001' : h.pValue.toFixed(3)}
                          </div>
                        </td>
                        <td className={`${td} text-[11px]`} style={{ color: COLORS.text }}>
                          {readout(h)}
                        </td>
                        <td className={`${td} font-mono whitespace-nowrap`}>
                          {s.latest ? (
                            <>
                              {fmtPct(s.latest.value)}
                              <div className="text-[10px]" style={{ color: COLORS.textDim }}>
                                {ordinal(Math.round(s.latest.percentile * 100))} pct · {s.latest.date.slice(5)}
                              </div>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="text-[10px] font-mono mt-2 leading-[1.6]" style={{ color: COLORS.textDim }}>
                Each row shows the signal's best horizon. "Leads" needs p &lt; {result.bonferroniP.toFixed(4)} (corrected for{' '}
                {result.tests} tests) and the same direction in the held-out 40%. "Weak hint" passes p &lt; 0.05 only. n counts
                independent observations after removing overlap, not raw days. Returns are raw IREN, so the AI-wide mood stays in.
              </div>
            </div>

            {crwv && (
              <div className="mb-5">
                <div className="text-[10px] tracking-[0.15em] font-mono font-bold mb-1" style={{ color: COLORS.textDim }}>
                  DOES COREWEAVE MOVE FIRST? CORRELATION OF CRWV ON DAY t WITH IREN ON DAY t+k
                </div>
                <div className="text-[11px] mb-2" style={{ color: COLORS.textDim }}>
                  A tall bar at k=0 means they move together the same day. A bar at k=+1 or later would mean CoreWeave leads
                  and you could act on it.
                </div>
                <div style={{ width: '100%', height: 160 }}>
                  <ResponsiveContainer>
                    <BarChart data={crwv.points} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                      <XAxis dataKey="k" tick={{ fill: COLORS.textDim, fontSize: 10 }} stroke={COLORS.border} />
                      <YAxis tick={{ fill: COLORS.textDim, fontSize: 10 }} stroke={COLORS.border} domain={[-0.2, 1]} />
                      <ReferenceLine y={0} stroke={COLORS.border} />
                      <Tooltip
                        cursor={{ fill: COLORS.bgCardHover }}
                        contentStyle={{ background: COLORS.tooltipBg, border: `1px solid ${COLORS.border}`, fontSize: 11 }}
                        formatter={(v) => [Number(v).toFixed(2), 'corr']}
                        labelFormatter={(k) => `k = ${k}`}
                      />
                      <Bar dataKey="corr">
                        {crwv.points.map((p) => (
                          <Cell key={p.k} fill={p.k === 0 ? COLORS.textDim : p.k > 0 ? COLORS.teal : COLORS.border} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="text-[10px] font-mono" style={{ color: COLORS.textDim }}>
                  {result.lagProfiles
                    .map((p) => {
                      const at = (k: number) => p.points.find((x) => x.k === k)?.corr;
                      return `${p.ticker}: same day ${r2(at(0))}, next day ${r2(at(1))}`;
                    })
                    .join(' · ')}
                </div>
              </div>
            )}

            <div className="overflow-x-auto mb-5">
              <div className="text-[10px] tracking-[0.15em] font-mono font-bold mb-2" style={{ color: COLORS.textDim }}>
                EVENTS · IREN'S RETURN AFTER THE NEWS, BOUGHT AT THAT DAY'S CLOSE
              </div>
              <table className="w-full" style={{ color: COLORS.text }}>
                <thead style={{ color: COLORS.textDim, borderBottom: `1px solid ${COLORS.border}` }}>
                  <tr>
                    <th className={th}>EVENT TYPE</th>
                    <th className={th}>COUNT</th>
                    <th className={th}>SAME DAY</th>
                    <th className={th}>NEXT 5 DAYS VS NORMAL</th>
                    <th className={th}>NEXT 20 DAYS VS NORMAL</th>
                    <th className={th}>VERDICT</th>
                  </tr>
                </thead>
                <tbody>
                  {result.events.map((c) => {
                    const h5 = c.horizons.find((h) => h.horizon === 5)!;
                    const h20 = c.horizons.find((h) => h.horizon === 20)!;
                    const best = [h5, h20].sort((a, b) => a.pValue - b.pValue)[0];
                    return (
                      <tr key={c.category} style={{ borderBottom: `1px solid ${COLORS.border}` }}>
                        <td className={td}>
                          <details>
                            <summary className="cursor-pointer" style={{ color: COLORS.textBright }}>
                              {CATEGORY_LABEL[c.category]}
                            </summary>
                            <ul className="text-[10px] mt-1 font-mono leading-[1.6]" style={{ color: COLORS.textDim }}>
                              {c.rows.map((r) => (
                                <li key={`${r.event.date}-${r.event.label}`}>
                                  {r.event.date} {r.event.label}:{' '}
                                  {r.status === 'pending'
                                    ? 'not yet'
                                    : `day ${fmtPct(r.reaction)}, 5d ${fmtPct(r.fwd[5])}, 20d ${fmtPct(r.fwd[20])}`}
                                </li>
                              ))}
                            </ul>
                          </details>
                        </td>
                        <td className={`${td} font-mono`}>{c.events}</td>
                        <td className={`${td} font-mono`}>{fmtPct(c.avgReaction)}</td>
                        <td className={`${td} font-mono`}>
                          {fmtPct(h5.excess)}
                          <div className="text-[10px]" style={{ color: COLORS.textDim }}>
                            up {pct0(h5.hitRate)} · n={h5.n}
                          </div>
                        </td>
                        <td className={`${td} font-mono`}>
                          {fmtPct(h20.excess)}
                          <div className="text-[10px]" style={{ color: COLORS.textDim }}>
                            up {pct0(h20.hitRate)} · n={h20.n}
                          </div>
                        </td>
                        <td className={td}>
                          <Badge c={best.confidence} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="text-[10px] font-mono mt-2" style={{ color: COLORS.textDim }}>
                "vs normal" subtracts IREN's average return over every 5- or 20-day window since {result.start}. Verdicts compare
                each group with 2,000 random sets of the same number of days. Under 5 events is too few to judge.
              </div>
            </div>

            <div
              className="text-[12px] leading-[1.6] px-4 py-3 rounded"
              style={{ color: COLORS.text, background: COLORS.bg, border: `1px solid ${COLORS.border}` }}
            >
              <span className="font-bold" style={{ color: COLORS.textBright }}>
                The threat to watch: H100 rental rates.
              </span>{' '}
              ${gpuLatest?.usdPerHour.toFixed(2)}/hr in {gpuLatest?.month}, {fmtPct(gpuChange)} over 3 months. There is no free
              daily history, so the backtest has only ~{Math.floor(GPU_H100_MONTHLY.length / 3)} independent points and cannot
              judge it yet. A sustained 3-month drop of 10% or more would be the warning sign: it would mean new supply (including
              SpaceX/xAI capacity) is outrunning demand.
            </div>
          </>
        )}
      </SectionCard>
    </div>
  );
}

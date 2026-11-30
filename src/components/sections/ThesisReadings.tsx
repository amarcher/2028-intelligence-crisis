import { COLORS } from '../../lib/constants';
import type { SignalsResult } from '../../lib/signals';
import type { TriggerProximity } from '../../lib/proximity';
import SectionCard from '../ui/SectionCard';

interface ThesisReadingsProps {
  signals: SignalsResult;
  proximity: TriggerProximity[];
}

function paceText(p: TriggerProximity | undefined, fired: boolean): string {
  if (fired) return 'crossed';
  if (!p) return '';
  if (p.key === 'sp500') return 'pattern trigger, no pace estimate';
  if (p.progressPct == null) return 'no trend estimate';
  if (p.etaMonths == null) return 'not moving toward the line';
  if (p.etaMonths === 0) return 'level reached, waiting on persistence';
  return `~${p.etaMonths} months at current pace`;
}

/** The six danger lines for the original thesis, one row each: where it is,
 *  where the line is, how far along, and how fast it's moving. */
export default function ThesisReadings({ signals, proximity }: ThesisReadingsProps) {
  const { signals: rows, firedCount } = signals;
  return (
    <div id="section-thesis">
      <SectionCard
        eyebrow="HYPOTHESIS 1 · DETAIL"
        title="The six danger lines"
        quote="Each line is a level the 2028 scenario says the economy should cross on its way to crisis. Two or more crossing together would be the first real sign."
        accentColor={COLORS.accent}
      >
        <div className="text-[12px] mb-3 font-mono" style={{ color: COLORS.textDim }}>
          <span className="font-bold" style={{ color: firedCount >= 2 ? COLORS.accent : COLORS.textBright }}>
            {firedCount} of {rows.length}
          </span>{' '}
          crossed
        </div>
        <div className="flex flex-col gap-2">
          {rows.map((s) => {
            const fired = s.state === 'fired';
            const unknown = s.state === 'unknown';
            const p = proximity.find((x) => x.key === s.key);
            const pct = fired ? 100 : Math.min(p?.progressPct ?? 0, 100);
            const barColor = fired ? COLORS.accent : pct >= 60 ? COLORS.warning : COLORS.textDim;
            return (
              <div
                key={s.key}
                className="rounded-md p-3 px-4 border"
                style={{ background: COLORS.bg, borderColor: fired ? `${COLORS.accent}60` : COLORS.border }}
              >
                <div className="flex items-baseline justify-between gap-3 flex-wrap">
                  <span className="text-[13px] font-bold" style={{ color: COLORS.textBright }}>
                    {s.label.charAt(0) + s.label.slice(1).toLowerCase()}
                  </span>
                  <span
                    className="text-[10px] font-bold tracking-[0.08em] font-mono"
                    style={{ color: fired ? COLORS.accent : unknown ? COLORS.warning : COLORS.textDim }}
                  >
                    {unknown ? 'DATA STALE' : fired ? '▲ CROSSED' : '○ NOT YET'}
                  </span>
                </div>
                <div className="flex items-baseline gap-2 mt-1 flex-wrap">
                  <span className="text-[16px] font-extrabold font-display" style={{ color: COLORS.textBright }}>
                    {s.reading}
                  </span>
                  <span className="text-[11px]" style={{ color: COLORS.textDim }}>
                    line: {s.threshold}
                  </span>
                </div>
                {!unknown && s.key !== 'sp500' && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: COLORS.border }}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: barColor }} />
                    </div>
                    <span className="text-[10px] font-mono whitespace-nowrap" style={{ color: COLORS.textDim }}>
                      {pct}% · {paceText(p, fired)}
                    </span>
                  </div>
                )}
                <div className="text-[11px] mt-1.5 leading-[1.45]" style={{ color: COLORS.textDim }}>
                  {s.qualityIssue ?? s.note} · data as of {s.asOf ?? 'unavailable'}
                </div>
              </div>
            );
          })}
        </div>
        <div className="text-[11px] mt-3 leading-[1.55]" style={{ color: COLORS.textDim }}>
          Pace estimates extend the last ~3 months in a straight line; they answer "at this speed, when?",
          not "will it?".
        </div>
      </SectionCard>
    </div>
  );
}

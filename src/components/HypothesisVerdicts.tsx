import { COLORS } from '../lib/constants';
import type { Confidence, Tone, Verdict } from '../lib/verdicts';

const TONE: Record<Tone, { label: string; color: string }> = {
  supports: { label: 'DATA SUPPORTS IT', color: COLORS.accent },
  mixed: { label: 'MIXED', color: COLORS.warning },
  against: { label: 'DATA DOES NOT SUPPORT IT YET', color: COLORS.positive },
  unknown: { label: 'NO READING', color: COLORS.textDim },
};

const CONFIDENCE_LABEL: Record<Confidence, string> = {
  low: 'Low confidence',
  medium: 'Medium confidence',
  high: 'High confidence',
};

function ConfidenceDots({ level }: { level: Confidence }) {
  const n = level === 'high' ? 3 : level === 'medium' ? 2 : 1;
  return (
    <span className="inline-flex gap-1 align-middle" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 rounded-full inline-block"
          style={{ background: i < n ? COLORS.textBright : COLORS.border }}
        />
      ))}
    </span>
  );
}

interface VerdictCardProps {
  eyebrow: string;
  question: string;
  verdict: Verdict;
  isLoading?: boolean;
  detailsHref: string;
  accent: string;
}

function VerdictCard({ eyebrow, question, verdict, isLoading, detailsHref, accent }: VerdictCardProps) {
  const tone = TONE[verdict.tone];
  return (
    <section
      className="rounded-lg p-5 flex flex-col gap-3 relative overflow-hidden"
      style={{ background: COLORS.bgCard, border: `1px solid ${COLORS.border}` }}
    >
      <div className="absolute top-0 left-0 right-0 h-[2px]" style={{ background: `linear-gradient(90deg, ${accent}, transparent)` }} />
      <div>
        <div className="text-[10px] font-bold tracking-[0.15em] font-mono" style={{ color: accent }}>
          {eyebrow}
        </div>
        <div className="text-[13px] mt-1 leading-[1.5]" style={{ color: COLORS.textDim }}>
          {question}
        </div>
      </div>

      {isLoading ? (
        <div className="text-[13px]" style={{ color: COLORS.textDim }}>Loading…</div>
      ) : (
        <>
          <div>
            <span
              className="inline-block text-[10px] font-bold tracking-[0.08em] font-mono px-2 py-[3px] rounded mb-2"
              style={{ color: tone.color, background: `${tone.color}18`, border: `1px solid ${tone.color}40` }}
            >
              {tone.label}
            </span>
            <p className="text-[17px] font-extrabold leading-[1.35] font-display m-0" style={{ color: COLORS.textBright }}>
              {verdict.headline}
            </p>
          </div>

          {verdict.evidence.length > 0 && (
            <ul className="m-0 pl-4 flex flex-col gap-1.5 text-[13px] leading-[1.5]" style={{ color: COLORS.text }}>
              {verdict.evidence.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}

          <div className="text-[12px] leading-[1.5]" style={{ color: COLORS.textDim }}>
            <span className="font-bold mr-1.5" style={{ color: COLORS.text }}>
              <ConfidenceDots level={verdict.confidence} /> {CONFIDENCE_LABEL[verdict.confidence]}.
            </span>
            {verdict.confidenceWhy}
          </div>

          {verdict.watch.length > 0 && (
            <div className="pt-3" style={{ borderTop: `1px solid ${COLORS.border}` }}>
              <div className="text-[10px] font-bold tracking-[0.15em] font-mono mb-1.5" style={{ color: COLORS.textDim }}>
                WHAT TO WATCH NEXT
              </div>
              <ul className="m-0 pl-4 flex flex-col gap-1 text-[12.5px] leading-[1.5]" style={{ color: COLORS.text }}>
                {verdict.watch.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <a href={detailsHref} className="text-[11px] font-mono mt-auto" style={{ color: accent }}>
        See the data ↓
      </a>
    </section>
  );
}

interface HypothesisVerdictsProps {
  thesis: Verdict;
  thesisLoading?: boolean;
  policy: Verdict;
  policyLoading?: boolean;
}

export default function HypothesisVerdicts({ thesis, thesisLoading, policy, policyLoading }: HypothesisVerdictsProps) {
  return (
    <div className="grid grid-cols-2 gap-4 mb-12 max-md:grid-cols-1">
      <VerdictCard
        eyebrow="HYPOTHESIS 1 · THE 2028 CRISIS"
        question="Is AI starting to push white-collar workers out, cutting spending and spreading into credit markets?"
        verdict={thesis}
        isLoading={thesisLoading}
        detailsHref="#section-thesis"
        accent={COLORS.accent}
      />
      <VerdictCard
        eyebrow="HYPOTHESIS 2 · NEOCLOUD POLICY"
        question="Does data center regulation move IREN and its neocloud peers, or is it all AI-wide mood?"
        verdict={policy}
        isLoading={policyLoading}
        detailsHref="#section-neocloud"
        accent={COLORS.purple}
      />
    </div>
  );
}

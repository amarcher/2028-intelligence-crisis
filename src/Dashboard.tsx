import { useMemo } from 'react';
import Header from './components/Header';
import HypothesisVerdicts from './components/HypothesisVerdicts';
import ThesisReadings from './components/sections/ThesisReadings';
import NeocloudPolicyWatch from './components/sections/NeocloudPolicyWatch';
import LeadingSignals from './components/sections/LeadingSignals';
import ShippingPulse from './components/sections/ShippingPulse';
import AgentDigest from './components/sections/AgentDigest';
import AICapability from './components/sections/AICapability';
import SaaSDisruption from './components/sections/SaaSDisruption';
import LaborDisplacement from './components/sections/LaborDisplacement';
import ConsumerImpact from './components/sections/ConsumerImpact';
import FinancialContagion from './components/sections/FinancialContagion';
import ClaimTracker from './components/ClaimTracker';
import Methodology from './components/Methodology';
import { COLORS } from './lib/constants';
import { useThesisSignals } from './hooks/useThesisSignals';
import { useNeocloudWatch } from './hooks/useNeocloudWatch';
import { useAgentData } from './hooks/useAgentData';
import { computeEventStudy } from './lib/eventStudy';
import { policyVerdict, thesisVerdict } from './lib/verdicts';
import { runBacktest, type SignalEvent } from './lib/leadLag';
import { CURATED_EVENTS, GPU_H100_MONTHLY } from './lib/signalData';

const ONE_YEAR_AGO = (() => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  return d.toISOString().slice(0, 10);
})();

function SectionHeading({ children }: { children: string }) {
  return (
    <h2 className="text-[11px] font-bold tracking-[0.2em] font-mono mb-4 mt-2" style={{ color: COLORS.textDim }}>
      {children}
    </h2>
  );
}

export default function Dashboard() {
  const thesis = useThesisSignals();
  const neo = useNeocloudWatch();
  const agent = useAgentData();

  // The policy event study keeps its one-year window; the backtest uses the
  // full history since 2024.
  const study = useMemo(
    () => computeEventStudy(neo.prices.filter((p) => p.trade_date >= ONE_YEAR_AGO), neo.events),
    [neo.prices, neo.events],
  );
  const backtest = useMemo(() => {
    const policy: SignalEvent[] = neo.events
      .filter((e) => e.kind === 'policy')
      .map((e) => ({ date: e.event_date, category: 'policy', label: e.label, source_url: e.source_url }));
    return runBacktest(neo.prices, [...policy, ...CURATED_EVENTS], GPU_H100_MONTHLY);
  }, [neo.prices, neo.events]);
  const saasVsAi = agent.latestSnapshot?.drift?.active_sleeve?.momentum.saasVsAi20d ?? null;

  const thesisV = useMemo(
    () => thesisVerdict({ signals: thesis.signals, proximity: thesis.proximity, saasVsAi20d: saasVsAi }),
    [thesis.signals, thesis.proximity, saasVsAi],
  );
  const policyV = useMemo(() => policyVerdict(study, neo.odds), [study, neo.odds]);

  return (
    <>
      <Header />
      {import.meta.env.VITE_USE_REAL_DATA !== 'true' && (
        <p role="status" className="p-4 font-bold">DEMO MODE — sample data, not current evidence.</p>
      )}

      <HypothesisVerdicts
        thesis={thesisV}
        thesisLoading={thesis.isLoading}
        policy={policyV}
        policyLoading={neo.isLoading}
      />

      <ThesisReadings signals={thesis.signals} proximity={thesis.proximity} />
      <NeocloudPolicyWatch watch={neo} study={study} />
      <LeadingSignals result={backtest} isLoading={neo.isLoading} error={neo.error} />

      <SectionHeading>MORE CONTEXT</SectionHeading>
      <details className="rounded-lg mb-4" style={{ border: `1px solid ${COLORS.border}` }}>
        <summary className="cursor-pointer px-7 py-4 text-[13px]" style={{ color: COLORS.text }}>
          <span className="font-bold" style={{ color: COLORS.textBright }}>Shipping and freight</span> · the physical economy,
          a supporting check on Hypothesis 1
        </summary>
        <div className="px-3 pt-2">
          <ShippingPulse />
        </div>
      </details>

      <AgentDigest agent={agent} />

      <details className="rounded-lg mb-10" style={{ border: `1px solid ${COLORS.border}` }}>
        <summary className="cursor-pointer px-7 py-4 text-[13px]" style={{ color: COLORS.text }}>
          <span className="font-bold" style={{ color: COLORS.textBright }}>The original article, claim by claim</span> ·
          hand-written verdicts and charts from early 2026, not live signals
        </summary>
        <div className="px-3 pt-2">
          <p className="text-[12px] px-4 mb-6" style={{ color: COLORS.textDim }}>
            These verdicts were written by hand when the tracker launched and are not recomputed. Use the two cards at
            the top for the current read.
          </p>
          <ClaimTracker />
          <AICapability />
          <SaaSDisruption />
          <LaborDisplacement />
          <ConsumerImpact />
          <FinancialContagion />
        </div>
      </details>

      <Methodology />
    </>
  );
}

import { useMemo } from 'react';
import { FRED_SERIES } from '../lib/constants';
import { useEconomicData } from './useEconomicData';
import { useSaaSData } from './useSaaSData';
import { computeSignals } from '../lib/signals';
import { computeProximity } from '../lib/proximity';

/** The six danger-line readings for the original thesis, plus how close and
 *  how fast each is moving. Shared by the verdict panel and the detail card. */
export function useThesisSignals() {
  const jolts = useEconomicData(FRED_SERIES.jolts_openings, 'jolts');
  const claims = useEconomicData(FRED_SERIES.initial_claims, 'initial_claims');
  const sp500 = useEconomicData(FRED_SERIES.sp500, 'sp500');
  const caseShiller = useEconomicData(FRED_SERIES.case_shiller_national, 'case_shiller_national');
  const hyOas = useEconomicData(FRED_SERIES.hy_oas, 'hy_oas');
  const saas = useSaaSData();

  const isLoading = jolts.isLoading || claims.isLoading || sp500.isLoading || caseShiller.isLoading || hyOas.isLoading;

  return useMemo(() => {
    const signals = computeSignals({
      jolts: jolts.data,
      claims: claims.data,
      sp500: sp500.data,
      caseShiller: caseShiller.data,
      saas: saas.data,
      hyOas: hyOas.data,
    });
    const sp500Fired = signals.signals.find((s) => s.key === 'sp500')?.state === 'fired';
    const proximity = computeProximity({
      jolts: jolts.data,
      claims: claims.data,
      caseShiller: caseShiller.data,
      hyOas: hyOas.data,
      saas: saas.data,
      sp500Fired,
    }).map((p) =>
      signals.signals.find((s) => s.key === p.key)?.state === 'unknown'
        ? { ...p, etaMonths: null, progressPct: null, note: 'Unavailable or stale input; no trend estimate' }
        : p,
    );
    return { signals, proximity, isLoading };
  }, [jolts.data, claims.data, sp500.data, caseShiller.data, hyOas.data, saas.data, isLoading]);
}

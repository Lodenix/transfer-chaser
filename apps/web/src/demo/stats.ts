import type { CaseSummary } from '../../../server/src/contracts/case';

export type DemoSummaryStats = {
  totalCases: number;
  openCases: number;
  stuckKobo: number;
  cbnReadyCases: number;
  closedCases: number;
  returnedKobo: number;
};

/** Pure rollup of simulated demo cases for the summary strip. */
export function computeDemoStats(cases: readonly CaseSummary[]): DemoSummaryStats {
  let openCases = 0;
  let stuckKobo = 0;
  let cbnReadyCases = 0;
  let closedCases = 0;
  let returnedKobo = 0;

  for (const c of cases) {
    if (c.status === 'closed') {
      closedCases += 1;
      returnedKobo += c.amount_kobo;
    } else {
      openCases += 1;
      stuckKobo += c.amount_kobo;
      if (c.status === 'cbn_ready') cbnReadyCases += 1;
    }
  }

  return {
    totalCases: cases.length,
    openCases,
    stuckKobo,
    cbnReadyCases,
    closedCases,
    returnedKobo,
  };
}

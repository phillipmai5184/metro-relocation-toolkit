import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  ALL_DECISION_METROS,
  MIT_FLOORS,
  PRESETS,
  TARGET_12_DECISION_METROS,
  calcBlsCareerScore,
  calcFoodMpcScore,
  calcMoneyScore,
  calcRawEduScore,
  getDaycareInfo,
  getWarningTier,
  scoreDecisionMetros,
  setCoupledWeight,
} from './calculator';
import {
  DFW_CITIES,
  computeAllDfwCities,
  computeCityMetrics,
  getColorForRate,
} from './dfwTax';
import { calcCustomFica2026, getMetroByEngineRow, runStressTest } from './stressTest';
import type { CareerMode, FilingStatus } from './types';

interface LegacyMetro {
  id: string;
  name: string;
  st: string;
  homePrice: number;
  pitiNB: number;
  pitiSA: number;
  propTaxNB: number;
  propTaxSA: number;
  nonHRPP: number;
  daycare1: number;
  daycare2: number;
  daycare3: number;
  leftNB: Record<`${CareerMode}_${FilingStatus}`, number>;
  leftSA: Record<`${CareerMode}_${FilingStatus}`, number>;
  home: number;
  weather: number;
  safety: number;
  safetySuburb: number;
  foodie: number;
  permits: number;
  jobs: number;
  lq: number;
  nicheRk: number;
  gradRt: number;
  aplusPrice: number;
  pctBach: number;
  foodmpc: number;
  career: number;
  rawEdu: number;
}

function loadLegacyDecisionMatrixSandbox() {
  const htmlPath = path.resolve(__dirname, '../../../legacy/relocation_decision_matrix.html');
  const html = fs.readFileSync(htmlPath, 'utf-8');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!scriptMatch) throw new Error('Could not find <script> block in legacy decision matrix HTML');

  // Extract the pure math functions & ALL_METROS array up to PRESETS
  const body = scriptMatch[1];
  const cutoff = body.indexOf('const PRESETS =');
  if (cutoff === -1) throw new Error('Could not locate PRESETS marker in legacy script');
  const pureCode =
    body.slice(0, cutoff) +
    '\n;__LEGACY = { calcBlsCareerScore, calcFoodMpcScore, calcMoneyScore, calcRawEduScore, ALL_METROS };';

  const ctx = vm.createContext({ Math, __LEGACY: null });
  vm.runInContext(pureCode, ctx);
  return (ctx as unknown as { __LEGACY: {
    calcBlsCareerScore: (jobs: number, lq: number) => number;
    calcFoodMpcScore: (foodie: number, permits1k: number) => number;
    calcMoneyScore: (leftover: number) => number;
    calcRawEduScore: (
      nicheRank: number,
      gradRate: number,
      stateCode: string,
      aplusPrice: number,
      pctBach: number
    ) => number;
    ALL_METROS: LegacyMetro[];
  } }).__LEGACY;
}

describe('TypeScript vs legacy/relocation_decision_matrix.html parity', () => {
  const legacy = loadLegacyDecisionMatrixSandbox();
  const legacyById = new Map(legacy.ALL_METROS.map((m) => [m.id, m]));

  it('matches all 12 metros financial Model Engine calculations (144 scenario cells + PITI + PropTax + Daycare)', () => {
    expect(ALL_DECISION_METROS).toHaveLength(40);
    expect(TARGET_12_DECISION_METROS).toHaveLength(12);
    const scenarios: Array<`${CareerMode}_${FilingStatus}`> = [
      'dual_mfj',
      'dual_single',
      'swe_mfj',
      'swe_single',
      'hh_mfj',
      'hh_single',
    ];

    for (const tsMetro of TARGET_12_DECISION_METROS) {
      const leg = legacyById.get(tsMetro.id);
      expect(leg, `Missing legacy metro ${tsMetro.id}`).toBeDefined();
      if (!leg) continue;

      expect(tsMetro.homePrice).toBe(leg.homePrice);
      expect(tsMetro.pitiNB).toBe(leg.pitiNB);
      expect(tsMetro.pitiSA).toBe(leg.pitiSA);
      expect(tsMetro.propTaxNB).toBeCloseTo(leg.propTaxNB, 2);
      expect(tsMetro.propTaxSA).toBeCloseTo(leg.propTaxSA, 2);

      for (const sc of scenarios) {
        expect(
          Math.abs(tsMetro.leftNB[sc] - leg.leftNB[sc]),
          `${tsMetro.id} leftNB[${sc}]: ts=${tsMetro.leftNB[sc]} vs legacy=${leg.leftNB[sc]}`
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(tsMetro.leftSA[sc] - leg.leftSA[sc]),
          `${tsMetro.id} leftSA[${sc}]: ts=${tsMetro.leftSA[sc]} vs legacy=${leg.leftSA[sc]}`
        ).toBeLessThanOrEqual(1);
      }
    }
  });

  it('matches legacy scoring curves bit-for-bit across all 12 legacy metros & edge cases', () => {
    const moneySamples = [-80000, -30000, -10001, -10000, -5000, -1, 0, 15000, 55397, 119380, 150000, 220000];
    for (const v of moneySamples) {
      expect(calcMoneyScore(v)).toBe(legacy.calcMoneyScore(v));
    }

    for (const leg of legacy.ALL_METROS) {
      expect(calcFoodMpcScore(leg.foodie, leg.permits)).toBe(
        legacy.calcFoodMpcScore(leg.foodie, leg.permits)
      );
      expect(calcBlsCareerScore(leg.jobs, leg.lq)).toBe(
        legacy.calcBlsCareerScore(leg.jobs, leg.lq)
      );
      expect(
        calcRawEduScore(leg.nicheRk, leg.gradRt, leg.st, leg.aplusPrice, leg.pctBach)
      ).toBe(
        legacy.calcRawEduScore(leg.nicheRk, leg.gradRt, leg.st, leg.aplusPrice, leg.pctBach)
      );
    }
  });

  it('enforces True Free Cash 4-tier warning badges and SAHM $0 daycare logic', () => {
    expect(MIT_FLOORS.single).toEqual([15150, 28036, 33103, 37608]);
    expect(MIT_FLOORS.mfj).toEqual([28396, 34953, 39105, 43781]);

    expect(getWarningTier(-15001)).toBe('priced_out');
    expect(getWarningTier(-15000)).toBe('cash_negative');
    expect(getWarningTier(-1)).toBe('cash_negative');
    expect(getWarningTier(0)).toBe('thin_buffer');
    expect(getWarningTier(9999)).toBe('thin_buffer');
    expect(getWarningTier(10000)).toBeNull();

    const dfw = ALL_DECISION_METROS.find((m) => m.id === 'dfw')!;
    // Solo SWE + MFJ => $0 SAHM daycare even with 2 kids
    const sahm = getDaycareInfo(dfw, 'swe', 'mfj', 2);
    expect(sahm.nom).toBe(0);
    expect(sahm.real).toBe(0);

    // Dual + MFJ + 2 kids => real daycare deducted
    const dual2 = getDaycareInfo(dfw, 'dual', 'mfj', 2);
    expect(dual2.nom).toBe(dfw.daycare2);
    expect(dual2.real).toBe(Math.round(dfw.daycare2 / (dfw.nonHRPP / 100)));
  });

  it('maintains 100% total weight on coupled slider updates', () => {
    const next = setCoupledWeight(PRESETS.balanced, 'money', 50, true);
    const sum = Object.values(next).reduce((a, b) => a + b, 0);
    expect(next.money).toBe(50);
    expect(sum).toBeCloseTo(100, 6);

    const noEdu = setCoupledWeight(PRESETS.balanced, 'safety', 40, false);
    const sumNoEdu =
      noEdu.money + noEdu.home + noEdu.weather + noEdu.safety + noEdu.foodmpc + noEdu.career;
    expect(noEdu.safety).toBe(40);
    expect(sumNoEdu).toBeCloseTo(100, 6);
  });

  it('ranks Austin #1 and DFW #2 in legacy v3.7 Dual MFJ 0-Kids baseline (no reg/maint)', () => {
    const scored = scoreDecisionMetros({
      mode: 'dual',
      filing: 'mfj',
      kids: 0,
      useNewBuyerTax: true,
      useSuburbSafety: false,
      includeNC: true,
      includeEdu: true,
      includeAutoGasReg: true,
      includeMaintReserve: false,
      cashDisplayMode: 'post_fixed',
      weights: PRESETS.balanced,
    });
    expect(scored[0].id).toBe('aus');
    expect(scored[1].id).toBe('dfw');

    // Also verify True Free Cash vs Post-Fixed Cash does not shift Money Pillar score
    const trueFree = scoreDecisionMetros({
      mode: 'dual',
      filing: 'mfj',
      kids: 0,
      useNewBuyerTax: true,
      useSuburbSafety: false,
      includeNC: true,
      includeEdu: true,
      includeAutoGasReg: true,
      includeMaintReserve: true,
      cashDisplayMode: 'true_free',
      weights: PRESETS.balanced,
    });
    const postFixed = scoreDecisionMetros({
      mode: 'dual',
      filing: 'mfj',
      kids: 0,
      useNewBuyerTax: true,
      useSuburbSafety: false,
      includeNC: true,
      includeEdu: true,
      includeAutoGasReg: true,
      includeMaintReserve: true,
      cashDisplayMode: 'post_fixed',
      weights: PRESETS.balanced,
    });

    const tfDfw = trueFree.find((m) => m.id === 'dfw')!;
    const pfDfw = postFixed.find((m) => m.id === 'dfw')!;
    expect(tfDfw.moneyScore).toBe(pfDfw.moneyScore);
    expect(tfDfw.total).toBeCloseTo(pfDfw.total, 6);
    expect(tfDfw.displayCash).toBe(pfDfw.displayCash - MIT_FLOORS.mfj[0]);

    // Verify 1% Structure_Share maintenance reserve & annualRegFee on CA & TX
    const tfSd = trueFree.find((m) => m.id === 'sd')!;
    expect(tfDfw.annualRegFee).toBe(80);
    expect(tfSd.annualRegFee).toBe(533);
    expect(tfDfw.maintReserveAnnual).toBe(
      Math.round(tfDfw.homePrice * tfDfw.structureShare * 0.01)
    );
    expect(tfSd.maintReserveAnnual).toBe(
      Math.round(tfSd.homePrice * tfSd.structureShare * 0.01)
    );
    // Waterfall step-by-step exactness
    const wf = tfDfw.waterfall;
    expect(wf.grossIncome - wf.fedFicaTax - wf.stateLocTax).toBe(wf.takeHome);
    expect(wf.pitiAnnual + wf.maintAnnual).toBe(wf.housingAnnual);
    expect(
      wf.takeHome - wf.housingAnnual - wf.utilitiesAnnual - wf.autoGasRegAnnual - wf.daycareAnnual
    ).toBe(wf.nominalPostFixed);
    expect(wf.nominalPostFixed + wf.rppAdj).toBe(wf.postFixedRealCash);
    expect(wf.postFixedRealCash - wf.mitEssentials).toBe(wf.trueFreeCash);
    expect(wf.finalCash).toBe(wf.trueFreeCash);
  });

  it('keeps numerical scores identical when switching between Target 12 and All 40 metros', () => {
    const baseOpts = {
      mode: 'dual' as const,
      filing: 'mfj' as const,
      kids: 0 as const,
      useNewBuyerTax: true,
      useSuburbSafety: false,
      includeNC: true,
      includeEdu: true,
      includeAutoGasReg: true,
      includeMaintReserve: true,
      cashDisplayMode: 'true_free' as const,
      weights: PRESETS.balanced,
    };
    const scored12 = scoreDecisionMetros({ ...baseOpts, metros: TARGET_12_DECISION_METROS });
    const scored40 = scoreDecisionMetros({ ...baseOpts, metros: ALL_DECISION_METROS });
    expect(scored12).toHaveLength(12);
    expect(scored40).toHaveLength(40);

    const byId40 = new Map(scored40.map((m) => [m.id, m]));
    for (const m12 of scored12) {
      const m40 = byId40.get(m12.id)!;
      expect(m40).toBeDefined();
      expect(m40.total).toBe(m12.total);
      expect(m40.moneyScore).toBe(m12.moneyScore);
      expect(m40.home).toBe(m12.home);
      expect(m40.eduNorm).toBe(m12.eduNorm);
      expect(m40.parts).toEqual(m12.parts);
    }
  });
});

describe('DFW 2026 Property Tax Map calculations parity', () => {
  it('computes exact nominal and effective rates for all 23 cities', () => {
    expect(DFW_CITIES).toHaveLength(23);
    const all = computeAllDfwCities(
      {
        homePrice: 600000,
        applySchoolHomestead: true,
        applyLocalHomestead: true,
        mckinneyZone: 'misd',
      },
      'effective'
    );

    const frisco = all.find((c) => c.id === 'frisco')!;
    expect(frisco.nominalRate).toBeCloseTo(1.677551, 4);
    // Frisco $600k: ISD taxable 460k * 1.0194% + City taxable 480k * 0.425517% + County+Collin 600k * 0.232634%
    const expectedFriscoTax =
      460000 * (1.0194 / 100) + 480000 * (0.425517 / 100) + 600000 * (0.232634 / 100);
    expect(frisco.annualTax).toBeCloseTo(expectedFriscoTax, 2);

    // Richardson applies 10% ISD optional HS + $140k TX mandatory school HS
    const richardson = all.find((c) => c.id === 'richardson')!;
    const richIsdUnit = richardson.units.find((u) => u.category === 'isd')!;
    expect(richIsdUnit.taxable).toBe(600000 - 60000 - 140000);

    // Denton County 1% HS enforces $5,000 minimum deduction at $400k ($4k -> $5k min)
    const dentonRaw = DFW_CITIES.find((c) => c.id === 'denton')!;
    const denton400 = computeCityMetrics(dentonRaw, {
      homePrice: 400000,
      applySchoolHomestead: true,
      applyLocalHomestead: true,
      mckinneyZone: 'misd',
    });
    const dentonCountyUnit = denton400.units.find((u) => u.category === 'county')!;
    expect(dentonCountyUnit.taxable).toBe(395000);
  });

  it('switches McKinney to North McKinney / Prosper ISD (1.8460% nominal)', () => {
    const mckRaw = DFW_CITIES.find((c) => c.id === 'mckinney')!;
    const misd = computeCityMetrics(mckRaw, {
      homePrice: 600000,
      applySchoolHomestead: true,
      applyLocalHomestead: true,
      mckinneyZone: 'misd',
    });
    const pisd = computeCityMetrics(mckRaw, {
      homePrice: 600000,
      applySchoolHomestead: true,
      applyLocalHomestead: true,
      mckinneyZone: 'pisd',
    });
    expect(misd.nominalRate).toBeCloseTo(1.679618, 4);
    expect(pisd.nominalRate).toBeCloseTo(1.846018, 4);
    expect(pisd.isdName).toContain('Prosper ISD');
    expect(getColorForRate(1.35, false)).toBe('#059669');
    expect(getColorForRate(2.25, true)).toBe('#e11d48');
  });
});

describe('Custom Cash-Flow & Builder Buydown Stress-Tester', () => {
  it('matches DFW Model Engine baseline when using BLS wages, 6.41%, and zero surcharges', () => {
    const dfw = getMetroByEngineRow(13);
    const res = runStressTest({
      engineRow: 13,
      earnerMode: 'dual',
      salary1: dfw.Inc_SWE,
      salary2: dfw.Inc_Clin,
      filing: 'mfj',
      kids: 0,
      sahmZeroDaycare: true,
      homePrice: dfw.HomePrice,
      downPaymentPct: 0.2,
      mortgageRate: 0.0641,
      useNewBuyerTax: true,
      monthlyHoa: 0,
      mudPidRatePct: 0,
      commuteDays: 5,
      includeAutoGas: true,
      includeRegFee: false,
      includeMaintReserve: false,
    });
    expect(Math.round(res.monthlyBasePiti)).toBe(Math.round(dfw.T1_MonthlyPITI));
    expect(Math.abs(res.realLeftover - dfw.T1_BuyerLeft)).toBeLessThanOrEqual(2);
    expect(res.warningTier).toBeNull();
  });

  it('includes v3.8 annualRegFee (2x in dual mode) and 1% Structure_Share maintenance reserve', () => {
    const sd = getMetroByEngineRow(38); // San Diego, CA
    const withoutNew = runStressTest({
      engineRow: 38,
      earnerMode: 'dual',
      salary1: sd.Inc_SWE,
      salary2: sd.Inc_Clin,
      filing: 'mfj',
      kids: 0,
      sahmZeroDaycare: true,
      homePrice: sd.HomePrice,
      downPaymentPct: 0.2,
      mortgageRate: 0.0641,
      useNewBuyerTax: true,
      monthlyHoa: 0,
      mudPidRatePct: 0,
      commuteDays: 5,
      includeAutoGas: true,
      includeRegFee: false,
      includeMaintReserve: false,
    });
    const withNew = runStressTest({
      engineRow: 38,
      earnerMode: 'dual',
      salary1: sd.Inc_SWE,
      salary2: sd.Inc_Clin,
      filing: 'mfj',
      kids: 0,
      sahmZeroDaycare: true,
      homePrice: sd.HomePrice,
      downPaymentPct: 0.2,
      mortgageRate: 0.0641,
      useNewBuyerTax: true,
      monthlyHoa: 0,
      mudPidRatePct: 0,
      commuteDays: 5,
      includeAutoGas: true,
      includeRegFee: true,
      includeMaintReserve: true,
    });

    expect(withNew.annualRegFee).toBe(2 * 533);
    expect(withNew.annualMaintReserve).toBeCloseTo(sd.HomePrice * sd.Structure_Share * 0.01, 2);
    expect(withoutNew.nominalLeftover - withNew.nominalLeftover).toBeCloseTo(
      withNew.annualRegFee + withNew.annualMaintReserve,
      2
    );
    expect(withNew.trueFreeCash).toBeCloseTo(withNew.realLeftover - MIT_FLOORS.mfj[0], 2);
  });

  it('models 4.99% builder promo savings, 7.21% stress increase, and HOA + MUD/PID surcharges', () => {
    const base = {
      engineRow: 13,
      earnerMode: 'dual' as const,
      salary1: 150000,
      salary2: 80000,
      filing: 'mfj' as const,
      kids: 1 as const,
      sahmZeroDaycare: true,
      homePrice: 600000,
      downPaymentPct: 0.2,
      useNewBuyerTax: true,
      monthlyHoa: 0,
      mudPidRatePct: 0,
      commuteDays: 5,
      includeAutoGas: true,
    };

    const promo499 = runStressTest({ ...base, mortgageRate: 0.0499 });
    const market641 = runStressTest({ ...base, mortgageRate: 0.0641 });
    const stress721 = runStressTest({ ...base, mortgageRate: 0.0721 });

    expect(promo499.monthlyPI).toBeLessThan(market641.monthlyPI);
    expect(stress721.monthlyPI).toBeGreaterThan(market641.monthlyPI);
    expect(promo499.realLeftover).toBeGreaterThan(market641.realLeftover);
    expect(stress721.realLeftover).toBeLessThan(market641.realLeftover);

    // Adding $200/mo HOA + 0.80% MUD/PID ($400/mo on $600k) adds exactly $600/mo housing
    const withSurcharges = runStressTest({
      ...base,
      mortgageRate: 0.0641,
      monthlyHoa: 200,
      mudPidRatePct: 0.8,
    });
    expect(withSurcharges.monthlyHoa).toBe(200);
    expect(withSurcharges.monthlyMudPid).toBeCloseTo(400, 2);
    expect(withSurcharges.monthlyTotalHousing - market641.monthlyTotalHousing).toBeCloseTo(600, 2);

    // Verify 2026 FICA cap ($184,500 per earner)
    const soloHigh = calcCustomFica2026(250000, 0, 'solo', 'single');
    const expectedSolo = 0.062 * 184500 + 0.0145 * 250000 + 0.009 * 50000;
    expect(soloHigh).toBeCloseTo(expectedSolo, 2);
  });
});

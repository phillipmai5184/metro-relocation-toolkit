import {
  METROS_40_DATA,
  calcFedTax2026,
  calcPmt,
  getMitFloor,
  getWarningTier,
} from './calculator';
import type { FilingStatus, KidsCount, ModelEngineRecord, WarningTier } from './types';

export type EarnerMode = 'dual' | 'solo';

export interface StressTestInput {
  engineRow: number;
  earnerMode: EarnerMode;
  salary1: number;
  salary2: number;
  filing: FilingStatus;
  kids: KidsCount;
  sahmZeroDaycare: boolean;
  homePrice: number;
  downPaymentPct: number; // e.g. 0.20
  mortgageRate: number;   // e.g. 0.0641
  useNewBuyerTax: boolean;
  monthlyHoa: number;     // $/mo
  mudPidRatePct: number;  // e.g. 0.80 means +0.80% of homePrice/yr
  commuteDays: number;    // 0..5
  includeAutoGas: boolean;
  includeRegFee?: boolean;
  includeMaintReserve?: boolean;
}

export interface StressTestResult {
  metro: ModelEngineRecord;
  grossIncome: number;
  loanAmount: number;
  downPaymentDollars: number;
  ficaDollars: number;
  fedTaxDollars: number;
  stateLocDollars: number;
  itemizedDeduction: number;
  standardDeduction: number;
  isItemizing: boolean;
  takeHome: number;
  monthlyPI: number;
  monthlyBasePropTax: number;
  monthlyHomeIns: number;
  monthlyBasePiti: number;
  monthlyMaintReserve: number;
  annualMaintReserve: number;
  monthlyHoa: number;
  monthlyMudPid: number;
  monthlyTotalHousing: number;
  annualHousing: number;
  annualUtilities: number;
  annualRegFee: number;
  annualAutoGas: number;
  annualDaycare: number;
  nominalLeftover: number;
  realLeftover: number;
  trueFreeCash: number;
  nonHRPP: number;
  housingToGrossPct: number;
  mitFloor: number;
  warningTier: WarningTier;
}

const OASDI_CAP_2026 = 184500;

/** 2026 FICA per earner (6.2% OASDI up to $184,500 + 1.45% Medicare + 0.9% Addl Medicare) */
export function calcCustomFica2026(
  salary1: number,
  salary2: number,
  earnerMode: EarnerMode,
  filing: FilingStatus
): number {
  const s1 = Math.max(0, salary1);
  const s2 = earnerMode === 'dual' ? Math.max(0, salary2) : 0;
  const oasdi = 0.062 * (Math.min(s1, OASDI_CAP_2026) + Math.min(s2, OASDI_CAP_2026));
  const total = s1 + s2;
  const medicare = 0.0145 * total;
  const addlThresh = filing === 'mfj' ? 250000 : 200000;
  const addlMedicare = 0.009 * Math.max(0, total - addlThresh);
  return oasdi + medicare + addlMedicare;
}

/** Estimate effective state income tax rate for a custom income from the metro's 3 anchors */
export function estimateStateTaxRate(
  metro: ModelEngineRecord,
  grossIncome: number,
  filing: FilingStatus
): number {
  const points: Array<[number, number]> =
    filing === 'single'
      ? [
          [metro.Inc_HH, metro.StS_HH],
          [metro.Inc_SWE, metro.StS_SWE],
          [metro.Inc_Dual, metro.StS_Dual],
        ]
      : [
          [metro.Inc_HH, metro.StM_HH],
          [metro.Inc_SWE, metro.StM_SWE],
          [metro.Inc_Dual, metro.StM_Dual],
        ];

  points.sort((a, b) => a[0] - b[0]);
  if (grossIncome <= points[0][0]) return points[0][1];
  if (grossIncome >= points[2][0]) return points[2][1];

  for (let i = 0; i < 2; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    if (grossIncome >= x0 && grossIncome <= x1) {
      if (x1 === x0) return y0;
      const t = (grossIncome - x0) / (x1 - x0);
      return y0 + t * (y1 - y0);
    }
  }
  return points[1][1];
}

export function getMetroByEngineRow(engineRow: number): ModelEngineRecord {
  return (
    METROS_40_DATA.metros.find((m) => m.engine_row === engineRow) ?? METROS_40_DATA.metros[0]
  );
}

export function runStressTest(input: StressTestInput): StressTestResult {
  const metro = getMetroByEngineRow(input.engineRow);
  const benchmark = METROS_40_DATA.benchmark;

  const grossIncome =
    Math.max(0, input.salary1) + (input.earnerMode === 'dual' ? Math.max(0, input.salary2) : 0);

  const downPaymentDollars = input.homePrice * input.downPaymentPct;
  const loanAmount = Math.max(0, input.homePrice - downPaymentDollars);

  const basePropTaxRate = input.useNewBuyerTax ? metro.PropTax_NewBuyer : metro.PropTax_StateAvg;
  const mudPidRate = Math.max(0, input.mudPidRatePct) / 100;

  const stateRate = estimateStateTaxRate(metro, grossIncome, input.filing);
  const stateLocRate = stateRate + metro.LocalTax;
  const stateLocDollars = grossIncome * stateLocRate;

  const ficaDollars = calcCustomFica2026(
    input.salary1,
    input.salary2,
    input.earnerMode,
    input.filing
  );

  const standardDeduction = input.filing === 'single' ? 16100 : 32200;
  const mortInt = Math.min(loanAmount, 750000) * input.mortgageRate;
  const annualBasePropTax = input.homePrice * basePropTaxRate;
  const annualMudPid = input.homePrice * mudPidRate;
  const salt = Math.min(40400, stateLocDollars + annualBasePropTax + annualMudPid);
  const itemizedDeduction = mortInt + salt;
  const isItemizing = itemizedDeduction > standardDeduction;
  const activeDeduction = Math.max(standardDeduction, itemizedDeduction);

  const taxableInc = Math.max(0, grossIncome - activeDeduction);
  const fedTaxDollars = calcFedTax2026(taxableInc, input.filing);
  const takeHome = grossIncome - fedTaxDollars - ficaDollars - stateLocDollars;

  const monthlyPI = calcPmt(input.mortgageRate / 12, 360, -loanAmount);
  const monthlyBasePropTax = annualBasePropTax / 12;
  const monthlyHomeIns = (input.homePrice * metro.Structure_Share * metro.HomeInsRate) / 12;
  const monthlyBasePiti = monthlyPI + monthlyBasePropTax + monthlyHomeIns;
  const includeMaintReserve = input.includeMaintReserve ?? true;
  const annualMaintReserve = includeMaintReserve
    ? input.homePrice * metro.Structure_Share * 0.01
    : 0;
  const monthlyMaintReserve = annualMaintReserve / 12;
  const monthlyHoa = Math.max(0, input.monthlyHoa);
  const monthlyMudPid = annualMudPid / 12;
  const monthlyTotalHousing = monthlyBasePiti + monthlyMaintReserve + monthlyHoa + monthlyMudPid;
  const annualHousing = monthlyTotalHousing * 12;

  const annualUtilities =
    ((0.05 * benchmark.Inc_HH) / (benchmark.RPP_U / 100)) * (metro.RPP_U / 100);

  const includeRegFee = input.includeRegFee ?? true;
  const cars = input.earnerMode === 'dual' ? 2 : 1;
  const annualRegFee = input.includeAutoGas && includeRegFee ? cars * metro.annualRegFee : 0;
  const annualAutoGas = input.includeAutoGas
    ? cars * (metro.AutoIns + (input.commuteDays / 5) * 291 * metro.GasPrice) + annualRegFee
    : 0;

  let annualDaycare = 0;
  if (input.kids > 0 && !(input.earnerMode === 'solo' && input.filing === 'mfj' && input.sahmZeroDaycare)) {
    annualDaycare =
      input.kids === 1
        ? metro.Daycare_1Kid
        : input.kids === 2
          ? metro.Daycare_2Kids
          : metro.Daycare_3Kids;
  }

  const nonHRatio =
    (0.5 * metro.RPP_G + 0.5 * metro.RPP_O) / (0.5 * benchmark.RPP_G + 0.5 * benchmark.RPP_O);
  const nonHRPP = nonHRatio * 100;

  const nominalLeftover =
    takeHome - annualHousing - annualUtilities - annualAutoGas - annualDaycare;
  const realLeftover = nominalLeftover / nonHRatio;
  const mitFloor = getMitFloor(input.filing, input.kids);
  const trueFreeCash = realLeftover - mitFloor;

  const housingToGrossPct = grossIncome > 0 ? (annualHousing / grossIncome) * 100 : 0;
  const warningTier = getWarningTier(realLeftover, input.filing, input.kids);

  return {
    metro,
    grossIncome,
    loanAmount,
    downPaymentDollars,
    ficaDollars,
    fedTaxDollars,
    stateLocDollars,
    itemizedDeduction,
    standardDeduction,
    isItemizing,
    takeHome,
    monthlyPI,
    monthlyBasePropTax,
    monthlyHomeIns,
    monthlyBasePiti,
    monthlyMaintReserve,
    annualMaintReserve,
    monthlyHoa,
    monthlyMudPid,
    monthlyTotalHousing,
    annualHousing,
    annualUtilities,
    annualRegFee,
    annualAutoGas,
    annualDaycare,
    nominalLeftover,
    realLeftover,
    trueFreeCash,
    nonHRPP,
    housingToGrossPct,
    mitFloor,
    warningTier,
  };
}

export const BUYDOWN_SCENARIOS = [
  { label: '4.99% Builder Promo', rate: 0.0499, tag: 'Promo' },
  { label: '5.75% 2-1 Buydown', rate: 0.0575, tag: 'Buydown' },
  { label: '6.41% Market Baseline', rate: 0.0641, tag: 'v3.7 Base' },
  { label: '7.21% High-Rate Stress', rate: 0.0721, tag: 'Stress' },
] as const;

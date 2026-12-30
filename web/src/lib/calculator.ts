import metros40Raw from '@data/metros_40.json';
import decisionMatrix12Raw from '@data/decision_matrix_12.json';
import type {
  CareerMode,
  CashDisplayMode,
  DaycareInfo,
  DecisionMatrix12Dataset,
  DecisionMetroModel,
  FilingStatus,
  KidsCount,
  Metros40Dataset,
  ModelEngineRecord,
  PillarKey,
  PresetKey,
  ScoredMetro,
  WarningTier,
  WeightMap,
} from './types';

export const METROS_40_DATA = metros40Raw as Metros40Dataset;
export const DECISION_MATRIX_12_DATA = decisionMatrix12Raw as DecisionMatrix12Dataset;

export const STATE_PUBLIC_R1: Record<string, number> = {
  CA: 10,
  TX: 9,
  NC: 3,
};

export const MIT_FLOORS: Record<FilingStatus, readonly [number, number, number, number]> = {
  single: [15150, 28036, 33103, 37608],
  mfj: [28396, 34953, 39105, 43781],
};

export const PRESETS: Record<PresetKey, WeightMap> = {
  balanced: { money: 30, home: 15, weather: 15, safety: 10, foodmpc: 10, career: 10, edu: 10 },
  family:   { money: 25, home: 15, weather: 5,  safety: 15, foodmpc: 10, career: 10, edu: 20 },
  money:    { money: 45, home: 20, weather: 5,  safety: 5,  foodmpc: 5,  career: 10, edu: 10 },
  foodmpc:  { money: 25, home: 15, weather: 10, safety: 10, foodmpc: 25, career: 5,  edu: 10 },
  career:   { money: 25, home: 10, weather: 10, safety: 10, foodmpc: 10, career: 25, edu: 10 },
};

export const PILLAR_LABELS: Record<PillarKey, string> = {
  money: 'Money',
  home: 'Home Value',
  weather: 'Weather',
  safety: 'Safety',
  foodmpc: 'Food & Builds',
  career: 'BLS Career',
  edu: 'Education',
};

export const ALL_PILLAR_KEYS: readonly PillarKey[] = [
  'money',
  'home',
  'weather',
  'safety',
  'foodmpc',
  'career',
  'edu',
];

const SHORT_METRO_META: Record<number, { id: string; name: string; subLabel: string; isd: string }> = {
  13: { id: 'dfw', name: 'DFW Metro', subLabel: 'Dallas–Fort Worth–Arlington', isd: 'Frisco ISD' },
  6:  { id: 'aus', name: 'Austin Metro', subLabel: 'Austin–Round Rock', isd: 'Round Rock ISD' },
  32: { id: 'ral', name: 'Raleigh–Durham Metro', subLabel: 'Raleigh–Cary', isd: 'Wake County' },
  9:  { id: 'clt', name: 'Charlotte Metro', subLabel: 'Charlotte–Concord', isd: 'Union County' },
  37: { id: 'sat', name: 'San Antonio Metro', subLabel: 'San Antonio–New Braunfels', isd: 'Boerne ISD' },
  16: { id: 'hou', name: 'Houston Metro', subLabel: 'Houston–The Woodlands', isd: 'Katy ISD' },
  35: { id: 'sac', name: 'Sacramento Metro', subLabel: 'Sacramento–Roseville', isd: 'Folsom-Cordova' },
  38: { id: 'sd',  name: 'San Diego Metro', subLabel: 'San Diego–Carlsbad', isd: 'Poway USD' },
  21: { id: 'la',  name: 'LA / Orange County Metro', subLabel: 'Los Angeles–Anaheim', isd: 'Irvine USD' },
  39: { id: 'sf',  name: 'SF Bay Area Metro', subLabel: 'San Francisco–Oakland', isd: 'San Ramon Valley' },
  34: { id: 'riv', name: 'Inland Empire Metro', subLabel: 'Riverside–San Bernardino', isd: 'Temecula Valley' },
  40: { id: 'sj',  name: 'San Jose Metro', subLabel: 'Silicon Valley', isd: 'Cupertino / FUHSD' },
};

export const fmtUSD = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

export function fmtSignedUSD(v: number): string {
  return (v >= 0 ? '+' : '−') + fmtUSD.format(Math.abs(Math.round(v)));
}

/** 2026 IRS Rev. Proc. 2025-32 federal income tax brackets */
export function calcFedTax2026(taxableIncome: number, filing: FilingStatus): number {
  const x = Math.max(0, taxableIncome);
  if (filing === 'single') {
    return (
      0.10 * Math.min(x, 12400) +
      0.12 * Math.max(0, Math.min(x, 50400) - 12400) +
      0.22 * Math.max(0, Math.min(x, 105700) - 50400) +
      0.24 * Math.max(0, Math.min(x, 201775) - 105700) +
      0.32 * Math.max(0, Math.min(x, 256225) - 201775) +
      0.35 * Math.max(0, Math.min(x, 640600) - 256225) +
      0.37 * Math.max(0, x - 640600)
    );
  }
  return (
    0.10 * Math.min(x, 24800) +
    0.12 * Math.max(0, Math.min(x, 100800) - 24800) +
    0.22 * Math.max(0, Math.min(x, 211400) - 100800) +
    0.24 * Math.max(0, Math.min(x, 403550) - 211400) +
    0.32 * Math.max(0, Math.min(x, 512450) - 403550) +
    0.35 * Math.max(0, Math.min(x, 768700) - 512450) +
    0.37 * Math.max(0, x - 768700)
  );
}

/** Standard Excel PMT(rate, nper, pv) */
export function calcPmt(monthlyRate: number, nper: number, pv: number): number {
  if (monthlyRate === 0) return -pv / nper;
  const factor = Math.pow(1 + monthlyRate, nper);
  return (-pv * (monthlyRate * factor)) / (factor - 1);
}

export interface EngineScenarioOptions {
  mode: CareerMode;
  filing: FilingStatus;
  useNewBuyerTax: boolean;
  downPaymentPct?: number;
  mortgageRate?: number;
  includeFedFica?: boolean;
  includeLocalTax?: boolean;
  itemize?: boolean;
  includeAutoGas?: boolean;
  includeRegFee?: boolean;
  includeMaintReserve?: boolean;
  commuteDays?: number;
}

export interface BuyerScenarioResult {
  grossIncome: number;
  fedFicaTax: number;
  stateLocTax: number;
  takeHome: number;
  monthlyPiti: number;
  maintReserveAnnual: number;
  utilitiesAnnual: number;
  commuteCost: number;
  regFeeAnnual: number;
  realLeftover: number;
  nonHRPP: number;
}

/**
 * Exact TypeScript port of Model Engine (Auto-Calc) Tab 2 Homeownership formulas
 * operating directly on a record from `data/metros_40.json` + U.S. benchmark.
 */
export function computeBuyerScenario(
  metro: ModelEngineRecord,
  benchmark: ModelEngineRecord,
  opts: EngineScenarioOptions
): BuyerScenarioResult {
  const downPct = opts.downPaymentPct ?? 0.2;
  const mortRate = opts.mortgageRate ?? 0.0641;
  const includeFedFica = opts.includeFedFica ?? true;
  const includeLocalTax = opts.includeLocalTax ?? true;
  const itemize = opts.itemize ?? true;
  const includeAutoGas = opts.includeAutoGas ?? true;
  const includeRegFee = opts.includeRegFee ?? true;
  const includeMaintReserve = opts.includeMaintReserve ?? true;
  const commuteDays = opts.commuteDays ?? 5;

  const propTaxRate = opts.useNewBuyerTax ? metro.PropTax_NewBuyer : metro.PropTax_StateAvg;

  const inc =
    opts.mode === 'hh' ? metro.Inc_HH : opts.mode === 'swe' ? metro.Inc_SWE : metro.Inc_Dual;
  const ficaRate =
    opts.mode === 'hh' ? metro.FICA_HH : opts.mode === 'swe' ? metro.FICA_SWE : metro.FICA_Dual;

  const stateRate =
    opts.filing === 'single'
      ? opts.mode === 'hh'
        ? metro.StS_HH
        : opts.mode === 'swe'
          ? metro.StS_SWE
          : metro.StS_Dual
      : opts.mode === 'hh'
        ? metro.StM_HH
        : opts.mode === 'swe'
          ? metro.StM_SWE
          : metro.StM_Dual;

  const stateLocRate = stateRate + (includeLocalTax ? metro.LocalTax : 0);

  const stdDed = opts.filing === 'single' ? 16100 : 32200;
  let fedDed = stdDed;
  if (itemize) {
    const mortInt = Math.min(metro.HomePrice * (1 - downPct), 750000) * mortRate;
    const salt = Math.min(40400, inc * stateLocRate + metro.HomePrice * propTaxRate);
    fedDed = Math.max(stdDed, mortInt + salt);
  }

  const taxableInc = Math.max(0, inc - fedDed);
  const fedActTax = calcFedTax2026(taxableInc, opts.filing);
  const fedFicaRate = includeFedFica ? fedActTax / inc + ficaRate : 0;
  const fedFicaTax = inc * fedFicaRate;
  const stateLocTax = inc * stateLocRate;
  const takeHome = inc - fedFicaTax - stateLocTax;

  const annHomeIns = metro.HomePrice * metro.Structure_Share * metro.HomeInsRate;
  const monthlyPiti =
    calcPmt(mortRate / 12, 360, -metro.HomePrice * (1 - downPct)) +
    (metro.HomePrice * propTaxRate) / 12 +
    annHomeIns / 12;

  const maintReserveAnnual = includeMaintReserve
    ? metro.HomePrice * metro.Structure_Share * 0.01
    : 0;

  const cars = opts.mode === 'dual' ? 2 : 1;
  const regFeeAnnual = includeAutoGas && includeRegFee ? cars * metro.annualRegFee : 0;
  const commuteCost = includeAutoGas
    ? cars * (metro.AutoIns + (commuteDays / 5) * 291 * metro.GasPrice) + regFeeAnnual
    : 0;

  const utilitiesAnnual =
    ((0.05 * benchmark.Inc_HH) / (benchmark.RPP_U / 100)) * (metro.RPP_U / 100);
  const annPitiUtil = monthlyPiti * 12 + utilitiesAnnual;

  const nonHRatio =
    (0.5 * metro.RPP_G + 0.5 * metro.RPP_O) / (0.5 * benchmark.RPP_G + 0.5 * benchmark.RPP_O);
  const realLeftover = (takeHome - annPitiUtil - commuteCost - maintReserveAnnual) / nonHRatio;

  return {
    grossIncome: inc,
    fedFicaTax,
    stateLocTax,
    takeHome,
    monthlyPiti,
    maintReserveAnnual,
    utilitiesAnnual,
    commuteCost,
    regFeeAnnual,
    realLeftover,
    nonHRPP: nonHRatio * 100,
  };
}

// ============================================================================
// Exact v3.7 7-Pillar Scoring Curves (parity-verified vs legacy HTML & Excel)
// ============================================================================

export function calcMoneyScore(leftover: number): number {
  if (leftover < 0) {
    return Math.max(
      -100,
      -Math.round(50 * Math.pow(Math.abs(leftover) / 30000, 1.5) * 10) / 10
    );
  }
  const num = Math.log10(leftover + 25000) - Math.log10(25000);
  const den = Math.log10(175000) - Math.log10(25000);
  return Math.min(100, Math.round(((100 * num) / den) * 10) / 10);
}

export function calcHomeValueScore(pricePerSqFt: number): number {
  return Math.max(10, Math.min(98, Math.round(100 * (1 - (pricePerSqFt - 150) / 1050) * 10) / 10));
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function calcCitySafetyScore(
  msaViolentPer100k: number,
  msaHomicidePer100k: number,
  msaPropertyPer100k: number
): number {
  const sViolent = clamp(95 - (msaViolentPer100k - 180) * (85 / 320), 10, 95);
  const sHomicide = clamp(95 - (msaHomicidePer100k - 1.0) * (85 / 7.0), 10, 95);
  const sProperty = clamp(95 - (msaPropertyPer100k - 900) * (85 / 1700), 10, 95);
  return Math.round((0.25 * sViolent + 0.25 * sHomicide + 0.50 * sProperty) * 10) / 10;
}

export function calcSuburbSafetyScore(
  suburbViolentPer100k: number,
  suburbPropertyPer100k: number
): number {
  const sViolent = clamp(99 - (suburbViolentPer100k - 35) * (89 / 250), 10, 99);
  const sProperty = clamp(99 - (suburbPropertyPer100k - 350) * (89 / 2500), 10, 99);
  return Math.round((0.50 * sViolent + 0.50 * sProperty) * 10) / 10;
}

export function calcFoodMpcScore(foodie: number, permits1k: number): number {
  const fScore = Math.max(0, Math.min(100, (100 * (foodie - 40)) / (75 - 40)));
  const pScore = Math.max(0, Math.min(100, 100 * (permits1k / 28.8)));
  return Math.round((0.5 * fScore + 0.5 * pScore) * 10) / 10;
}

export function calcBlsCareerScore(jobs: number, lq: number): number {
  const empScore = Math.max(
    0,
    Math.min(
      100,
      (100 * (Math.log10(jobs) - Math.log10(3000))) / (Math.log10(100000) - Math.log10(3000))
    )
  );
  const lqScore = Math.max(
    0,
    Math.min(
      100,
      (100 * (Math.log10(lq) - Math.log10(0.2))) / (Math.log10(3.5) - Math.log10(0.2))
    )
  );
  return Math.round((0.6 * empScore + 0.4 * lqScore) * 10) / 10;
}

export function calcRawEduScore(
  nicheRank: number,
  gradRate: number,
  stateCode: string,
  aplusPrice: number,
  pctBach: number,
  inStatePublicR1?: number
): number {
  const nicheScore = Math.max(
    0,
    Math.min(
      100,
      100 - (80 * (Math.log10(nicheRank) - Math.log10(50))) / (Math.log10(2000) - Math.log10(50))
    )
  );
  const gradScore = Math.max(0, Math.min(100, (100 * (gradRate - 0.85)) / 0.15));
  const r1 = inStatePublicR1 ?? STATE_PUBLIC_R1[stateCode] ?? 3;
  const uniScore = Math.min(100, 50 + (50 * Math.log10(r1 + 1)) / Math.log10(11));
  const aplusScore = Math.max(
    0,
    Math.min(100, 100 * (Math.log10(3000000) - Math.log10(aplusPrice)))
  );
  const bachScore = Math.max(0, Math.min(100, (100 * (pctBach - 0.2)) / 0.4));
  return (
    Math.round(
      (0.3 * nicheScore +
        0.1 * gradScore +
        0.2 * uniScore +
        0.25 * aplusScore +
        0.15 * bachScore) *
        10
    ) / 10
  );
}

export function getMitFloor(filing: FilingStatus, kids: KidsCount): number {
  return MIT_FLOORS[filing][kids];
}

export function getWarningTier(trueFreeCash: number): WarningTier {
  if (trueFreeCash < -15000) return 'priced_out';
  if (trueFreeCash < 0) return 'cash_negative';
  if (trueFreeCash < 10000) return 'thin_buffer';
  return null;
}

export function getDaycareInfo(
  metro: Pick<DecisionMetroModel, 'daycare1' | 'daycare2' | 'daycare3' | 'nonHRPP'>,
  mode: CareerMode,
  filing: FilingStatus,
  kids: KidsCount
): DaycareInfo {
  if (kids === 0) return { nom: 0, real: 0, label: '$0 (0 kids)' };
  if (mode === 'swe' && filing === 'mfj') {
    return { nom: 0, real: 0, label: '$0 (Stay-at-home)' };
  }
  const nom = kids === 1 ? metro.daycare1 : kids === 2 ? metro.daycare2 : metro.daycare3;
  const real = Math.round(nom / (metro.nonHRPP / 100));
  const tag = kids === 1 ? '1 infant' : kids === 2 ? 'infant + pre-K' : 'inf + tod + pre-K';
  return { nom, real, label: `${fmtUSD.format(nom)}/yr (${tag})` };
}

/** Coupled weight slider redistribution (always keeps active pillar sum = 100%) */
export function setCoupledWeight(
  currentWeights: WeightMap,
  changedKey: PillarKey,
  targetVal: number,
  includeEdu: boolean
): WeightMap {
  const activeKeys: PillarKey[] = includeEdu
    ? ['money', 'home', 'weather', 'safety', 'foodmpc', 'career', 'edu']
    : ['money', 'home', 'weather', 'safety', 'foodmpc', 'career'];
  const next: WeightMap = { ...currentWeights };
  const v = Math.max(0, Math.min(100, Number.isFinite(targetVal) ? targetVal : 0));
  const others = activeKeys.filter((k) => k !== changedKey);
  const otherSum = others.reduce((acc, k) => acc + next[k], 0);
  const rem = 100 - v;
  next[changedKey] = v;
  if (otherSum > 0.0001) {
    for (const k of others) {
      next[k] = next[k] * (rem / otherSum);
    }
  } else if (others.length > 0) {
    for (const k of others) {
      next[k] = rem / others.length;
    }
  }
  return next;
}

export function normalizeWeights(weights: WeightMap, includeEdu: boolean): WeightMap {
  const activeKeys: PillarKey[] = includeEdu
    ? ['money', 'home', 'weather', 'safety', 'foodmpc', 'career', 'edu']
    : ['money', 'home', 'weather', 'safety', 'foodmpc', 'career'];
  const next: WeightMap = { ...weights };
  const sum = activeKeys.reduce((acc, k) => acc + next[k], 0);
  if (sum <= 0) {
    for (const k of activeKeys) next[k] = 100 / activeKeys.length;
  } else if (Math.abs(sum - 100) > 0.001) {
    for (const k of activeKeys) next[k] = (next[k] / sum) * 100;
  }
  if (!includeEdu) next.edu = 0;
  return next;
}

/** Build all 40 U.S. metros directly from `data/metros_40.json` + `data/decision_matrix_12.json` */
export function buildDecisionMetros(): DecisionMetroModel[] {
  const benchmark = METROS_40_DATA.benchmark;
  const engineByRow = new Map<number, ModelEngineRecord>();
  for (const m of METROS_40_DATA.metros) {
    engineByRow.set(m.engine_row, m);
  }

  const modes: CareerMode[] = ['dual', 'swe', 'hh'];
  const filings: FilingStatus[] = ['mfj', 'single'];

  return DECISION_MATRIX_12_DATA.metros.map((dm) => {
    const eng = engineByRow.get(dm.engine_row);
    if (!eng) {
      throw new Error(`Missing Model Engine row ${dm.engine_row} for ${dm.metro_area}`);
    }
    const meta = SHORT_METRO_META[dm.engine_row] ?? {
      id: `msa_${dm.geoFips}`,
      name: dm.displayName.replace(/,\s*[A-Z-]+$/, ''),
      subLabel: dm.subLabel,
      isd: dm.nicheDistrictName,
    };

    const leftNB = {} as Record<`${CareerMode}_${FilingStatus}`, number>;
    const leftSA = {} as Record<`${CareerMode}_${FilingStatus}`, number>;
    const fedFicaNBByKey = {} as Record<`${CareerMode}_${FilingStatus}`, number>;
    const stateLocNBByKey = {} as Record<`${CareerMode}_${FilingStatus}`, number>;
    const takeHomeNBByKey = {} as Record<`${CareerMode}_${FilingStatus}`, number>;
    const fedFicaSAByKey = {} as Record<`${CareerMode}_${FilingStatus}`, number>;
    const stateLocSAByKey = {} as Record<`${CareerMode}_${FilingStatus}`, number>;
    const takeHomeSAByKey = {} as Record<`${CareerMode}_${FilingStatus}`, number>;
    const grossByMode = {} as Record<CareerMode, number>;
    const autoGasAnnualByMode = {} as Record<CareerMode, number>;
    const autoGasRegAnnualByMode = {} as Record<CareerMode, number>;

    let pitiNB = 0;
    let pitiSA = 0;
    let nonHRPP = eng.T2_NonHRPP;
    let utilitiesAnnual = 0;
    const maintReserveAnnual = Math.round(eng.HomePrice * eng.Structure_Share * 0.01);

    for (const mode of modes) {
      const cars = mode === 'dual' ? 2 : 1;
      autoGasAnnualByMode[mode] = Math.round(cars * (eng.AutoIns + 291 * eng.GasPrice));
      autoGasRegAnnualByMode[mode] = Math.round(
        cars * (eng.AutoIns + eng.annualRegFee + 291 * eng.GasPrice)
      );
      grossByMode[mode] =
        mode === 'hh' ? eng.Inc_HH : mode === 'swe' ? eng.Inc_SWE : eng.Inc_Dual;

      for (const filing of filings) {
        const key: `${CareerMode}_${FilingStatus}` = `${mode}_${filing}`;
        // Legacy baseline (no reg fee, no maint reserve) for exact v3.7 parity checks
        const nb = computeBuyerScenario(eng, benchmark, {
          mode,
          filing,
          useNewBuyerTax: true,
          includeRegFee: false,
          includeMaintReserve: false,
        });
        const sa = computeBuyerScenario(eng, benchmark, {
          mode,
          filing,
          useNewBuyerTax: false,
          includeRegFee: false,
          includeMaintReserve: false,
        });
        leftNB[key] = Math.round(nb.realLeftover);
        leftSA[key] = Math.round(sa.realLeftover);
        fedFicaNBByKey[key] = Math.round(nb.fedFicaTax);
        stateLocNBByKey[key] = Math.round(nb.stateLocTax);
        takeHomeNBByKey[key] = Math.round(nb.takeHome);
        fedFicaSAByKey[key] = Math.round(sa.fedFicaTax);
        stateLocSAByKey[key] = Math.round(sa.stateLocTax);
        takeHomeSAByKey[key] = Math.round(sa.takeHome);
        if (mode === 'dual' && filing === 'mfj') {
          pitiNB = Math.round(nb.monthlyPiti);
          pitiSA = Math.round(sa.monthlyPiti);
          nonHRPP = Math.round(nb.nonHRPP * 100) / 100;
          utilitiesAnnual = Math.round(nb.utilitiesAnnual);
        }
      }
    }

    return {
      id: meta.id,
      engineRow: dm.engine_row,
      geoFips: dm.geoFips,
      isTarget12: dm.isTarget12,
      region: dm.region,
      pricePerSqFt: dm.median_price_per_sqft,
      name: meta.name,
      subLabel: meta.subLabel,
      fullName: dm.metro_area,
      st: dm.state,
      isd: meta.isd,
      suburbName: dm.flagship_suburb,
      cityCrime: dm.fbi_violent_crime_per_100k,
      cityHomicide: dm.fbi_homicide_per_100k,
      cityProperty: dm.fbi_property_crime_per_100k,
      suburbCrime: dm.suburb_fbi_crime_per_100k,
      suburbProperty: dm.suburb_fbi_property_crime_per_100k,
      clin: eng.Inc_Clin,
      homePrice: eng.HomePrice,
      pitiNB,
      pitiSA,
      propTaxNB: Math.round(eng.PropTax_NewBuyer * 10000) / 100,
      propTaxSA: Math.round(eng.PropTax_StateAvg * 10000) / 100,
      nonHRPP,
      structureShare: eng.Structure_Share,
      annualRegFee: eng.annualRegFee,
      maintReserveAnnual,
      autoIns: eng.AutoIns,
      gasPrice: eng.GasPrice,
      daycare1: eng.Daycare_1Kid,
      daycare2: eng.Daycare_2Kids,
      daycare3: eng.Daycare_3Kids,
      leftNB,
      leftSA,
      grossByMode,
      fedFicaByKey: fedFicaNBByKey,
      stateLocByKey: stateLocNBByKey,
      takeHomeByKey: takeHomeNBByKey,
      fedFicaNBByKey,
      stateLocNBByKey,
      takeHomeNBByKey,
      fedFicaSAByKey,
      stateLocSAByKey,
      takeHomeSAByKey,
      utilitiesAnnual,
      autoGasAnnualByMode,
      autoGasRegAnnualByMode,
      home: calcHomeValueScore(dm.median_price_per_sqft),
      weather: dm.camelot_climate_idx,
      safety: calcCitySafetyScore(
        dm.fbi_violent_crime_per_100k,
        dm.fbi_homicide_per_100k,
        dm.fbi_property_crime_per_100k
      ),
      safetySuburb: calcSuburbSafetyScore(
        dm.suburb_fbi_crime_per_100k,
        dm.suburb_fbi_property_crime_per_100k
      ),
      foodie: dm.wallethub_foodie_score,
      permits: dm.census_new_permits_per_1k,
      jobs: dm.bls_swe_jobs,
      lq: dm.bls_swe_location_quotient,
      nicheRk: dm.niche_district_rank,
      gradRt: dm.district_hs_grad_rate,
      inStatePublicR1: dm.in_state_public_r1_unis,
      aplusPrice: dm.a_plus_suburb_median_home,
      pctBach: dm.acs_pct_bachelors_plus,
      foodmpc: calcFoodMpcScore(dm.wallethub_foodie_score, dm.census_new_permits_per_1k),
      career: calcBlsCareerScore(dm.bls_swe_jobs, dm.bls_swe_location_quotient),
      rawEdu: calcRawEduScore(
        dm.niche_district_rank,
        dm.district_hs_grad_rate,
        dm.state,
        dm.a_plus_suburb_median_home,
        dm.acs_pct_bachelors_plus,
        dm.in_state_public_r1_unis
      ),
      tradeOffNote: dm.trade_off_note,
    };
  });
}

export const ALL_DECISION_METROS: DecisionMetroModel[] = buildDecisionMetros();
export const TARGET_12_DECISION_METROS: DecisionMetroModel[] = ALL_DECISION_METROS.filter(
  (m) => m.isTarget12
);

export interface ScoreMatrixParams {
  metros?: DecisionMetroModel[];
  mode: CareerMode;
  filing: FilingStatus;
  kids: KidsCount;
  useNewBuyerTax: boolean;
  useSuburbSafety: boolean;
  includeNC: boolean;
  includeEdu: boolean;
  includeAutoGasReg?: boolean;
  includeMaintReserve?: boolean;
  cashDisplayMode?: CashDisplayMode;
  weights: WeightMap;
}

export function scoreDecisionMetros(params: ScoreMatrixParams): ScoredMetro[] {
  const source = params.metros ?? ALL_DECISION_METROS;
  const norm = normalizeWeights(params.weights, params.includeEdu);
  const leftKey: `${CareerMode}_${FilingStatus}` = `${params.mode}_${params.filing}`;
  const mitFloor = getMitFloor(params.filing, params.kids);
  const includeAutoGasReg = params.includeAutoGasReg ?? true;
  const includeMaintReserve = params.includeMaintReserve ?? true;
  const cashDisplayMode: CashDisplayMode = params.cashDisplayMode ?? 'true_free';

  const pool = params.includeNC ? source : source.filter((m) => m.st !== 'NC');

  return pool
    .map((m) => {
      const dc = getDaycareInfo(m, params.mode, params.filing, params.kids);
      const piti = params.useNewBuyerTax ? m.pitiNB : m.pitiSA;
      const propTax = params.useNewBuyerTax ? m.propTaxNB : m.propTaxSA;

      const grossIncome = m.grossByMode[params.mode];
      const fedFicaTax = (params.useNewBuyerTax ? m.fedFicaNBByKey : m.fedFicaSAByKey)[leftKey];
      const stateLocTax = (params.useNewBuyerTax ? m.stateLocNBByKey : m.stateLocSAByKey)[leftKey];
      const takeHome = (params.useNewBuyerTax ? m.takeHomeNBByKey : m.takeHomeSAByKey)[leftKey];

      const pitiAnnual = piti * 12;
      const maintAnnual = includeMaintReserve ? m.maintReserveAnnual : 0;
      const housingAnnual = pitiAnnual + maintAnnual;
      const utilitiesAnnual = m.utilitiesAnnual;
      const autoGasRegAnnual = includeAutoGasReg ? m.autoGasRegAnnualByMode[params.mode] : 0;
      const daycareAnnual = dc.nom;

      const nominalPostFixed =
        takeHome - housingAnnual - utilitiesAnnual - autoGasRegAnnual - daycareAnnual;
      const rppRatio = m.nonHRPP / 100;
      const postFixedRealCash = Math.round(nominalPostFixed / rppRatio);
      const rppAdj = postFixedRealCash - nominalPostFixed;
      const trueFreeCash = postFixedRealCash - mitFloor;
      const displayCash = cashDisplayMode === 'true_free' ? trueFreeCash : postFixedRealCash;

      // Keep the 0–100 Money Pillar log/deficit scoring curve anchored on Post-Fixed Cash
      // so pillar scores stay calibrated and don't double-penalize the MIT floor.
      const moneyScore = calcMoneyScore(postFixedRealCash);
      const eduNorm = m.rawEdu;
      const safetyUsed = params.useSuburbSafety ? m.safetySuburb : m.safety;

      const parts: WeightMap = {
        money: moneyScore * (norm.money / 100),
        home: m.home * (norm.home / 100),
        weather: m.weather * (norm.weather / 100),
        safety: safetyUsed * (norm.safety / 100),
        foodmpc: m.foodmpc * (norm.foodmpc / 100),
        career: m.career * (norm.career / 100),
        edu: params.includeEdu ? eduNorm * (norm.edu / 100) : 0,
      };

      const total = Math.max(
        0,
        parts.money +
          parts.home +
          parts.weather +
          parts.safety +
          parts.foodmpc +
          parts.career +
          parts.edu
      );

      const waterfall = {
        grossIncome,
        fedFicaTax,
        stateLocTax,
        takeHome,
        pitiAnnual,
        maintAnnual,
        housingAnnual,
        utilitiesAnnual,
        autoGasRegAnnual,
        daycareAnnual,
        nominalPostFixed,
        rppAdj,
        postFixedRealCash,
        mitEssentials: mitFloor,
        trueFreeCash,
        finalCash: displayCash,
      };

      return {
        ...m,
        dc,
        piti,
        propTax,
        leftVal: postFixedRealCash,
        postFixedRealCash,
        trueFreeCash,
        displayCash,
        moneyScore,
        eduNorm,
        safetyUsed,
        warningTier: getWarningTier(trueFreeCash),
        mitFloor,
        waterfall,
        parts,
        total,
      };
    })
    .sort((a, b) => b.total - a.total);
}

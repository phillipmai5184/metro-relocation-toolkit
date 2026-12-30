import { useEffect, useMemo, useState } from 'react';
import { METROS_40_DATA, fmtSignedUSD, fmtUSD } from '../lib/calculator';
import { type StressShareState, parseStressFromUrl } from '../lib/urlState';
import {
  getMetroByEngineRow,
  runStressTest,
  type EarnerMode,
} from '../lib/stressTest';
import type { FilingStatus, KidsCount, WarningTier } from '../lib/types';

const SORTED_METROS = [...METROS_40_DATA.metros].sort((a, b) => a.MSA.localeCompare(b.MSA));
const DEFAULT_DFW_ROW = 13;

const PRICE_TIERS = [
  { label: 'Starter', mult: 0.75 },
  { label: 'Median', mult: 1.0 },
  { label: 'Move-Up', mult: 1.25 },
  { label: 'Premium', mult: 1.5 },
] as const;

const SURCHARGE_PRESETS = [
  { label: 'Standard Resale', hoa: 0, mud: 0 },
  { label: 'Typical HOA Suburb', hoa: 125, mud: 0 },
  { label: 'New-Build Special District', hoa: 125, mud: 0.6 },
] as const;

const RELATIVE_RATE_OFFSETS = [
  { offset: -0.015, label: 'Builder Buydown / Refi', tag: '-1.50%' },
  { offset: -0.01, label: 'Lower Rate', tag: '-1.00%' },
  { offset: 0, label: 'Selected Rate', tag: 'Base Rate' },
  { offset: 0.005, label: 'Rate Bump', tag: '+0.50%' },
  { offset: 0.01, label: 'High-Rate Stress', tag: '+1.00%' },
] as const;

const roundTo5k = (price: number): number => Math.round(price / 5000) * 5000;
const fmtDeduction = (v: number): string =>
  Math.round(v) === 0 ? '$0' : `−${fmtUSD.format(Math.abs(v))}`;

function StatusBadge({
  tier,
  compact = false,
}: {
  tier: WarningTier;
  mitFloor?: number;
  compact?: boolean;
}) {
  if (tier === 'priced_out') {
    return (
      <span
        title="True Free Cash (post-MIT floor) is below -$15,000/yr"
        className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700 border border-red-300"
      >
        {compact ? 'Priced Out' : 'Priced Out (< -$15k)'}
      </span>
    );
  }
  if (tier === 'cash_negative') {
    return (
      <span
        title="True Free Cash (post-MIT floor) is between -$15,000 and $0/yr"
        className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-bold bg-orange-100 text-orange-700 border border-orange-300"
      >
        {compact ? 'Cash-Negative' : 'Cash-Negative (-$15k to < $0)'}
      </span>
    );
  }
  if (tier === 'thin_buffer') {
    return (
      <span
        title="True Free Cash (post-MIT floor) is between $0 and $10,000/yr"
        className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-bold bg-yellow-100 text-yellow-800 border border-yellow-300"
      >
        {compact ? 'Thin Buffer' : 'Thin Buffer ($0 to < $10k)'}
      </span>
    );
  }
  return (
    <span
      title="True Free Cash (post-MIT floor) is $10,000/yr or higher"
      className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300"
    >
      {compact ? 'Healthy Margin' : 'Healthy Margin (≥ $10k)'}
    </span>
  );
}

export default function CashFlowStressTest({
  onShareStateChange,
}: {
  onShareStateChange?: (state: StressShareState) => void;
} = {}) {
  const [urlPatch] = useState(() => parseStressFromUrl(window.location.search));
  const initialMetro = useMemo(() => {
    if (urlPatch.metroFips) {
      const found = METROS_40_DATA.metros.find((m) => m.GeoFIPS === urlPatch.metroFips);
      if (found) return found;
    }
    return getMetroByEngineRow(DEFAULT_DFW_ROW);
  }, [urlPatch.metroFips]);

  const [engineRow, setEngineRow] = useState<number>(initialMetro.engine_row);
  const [earnerMode, setEarnerMode] = useState<EarnerMode>('dual');
  const [salary1, setSalary1] = useState<number>(initialMetro.Inc_SWE);
  const [salary2, setSalary2] = useState<number>(initialMetro.Inc_Clin);
  const [filing, setFiling] = useState<FilingStatus>('mfj');
  const [kids, setKids] = useState<KidsCount>(0);
  const [sahmZeroDaycare, setSahmZeroDaycare] = useState<boolean>(true);
  const [homePrice, setHomePrice] = useState<number>(urlPatch.homePrice ?? initialMetro.HomePrice);
  const [downPaymentPct, setDownPaymentPct] = useState<number>(urlPatch.downPaymentPct ?? 0.2);
  const [mortgageRate, setMortgageRate] = useState<number>(urlPatch.mortgageRate ?? 0.0641);
  const [useNewBuyerTax, setUseNewBuyerTax] = useState<boolean>(true);
  const [monthlyHoa, setMonthlyHoa] = useState<number>(urlPatch.monthlyHoa ?? 0);
  const [mudPidRatePct, setMudPidRatePct] = useState<number>(urlPatch.mudPidRatePct ?? 0);
  const [commuteDays, setCommuteDays] = useState<number>(5);
  const [includeAutoGas, setIncludeAutoGas] = useState<boolean>(true);
  const [includeMaintReserve, setIncludeMaintReserve] = useState<boolean>(true);
  const [showDistrictInfo, setShowDistrictInfo] = useState<boolean>(false);

  const selectedMetro = useMemo(() => getMetroByEngineRow(engineRow), [engineRow]);

  useEffect(() => {
    onShareStateChange?.({
      metroFips: selectedMetro.GeoFIPS,
      homePrice,
      downPaymentPct,
      mortgageRate,
      monthlyHoa,
      mudPidRatePct,
    });
  }, [
    selectedMetro.GeoFIPS,
    homePrice,
    downPaymentPct,
    mortgageRate,
    monthlyHoa,
    mudPidRatePct,
    onShareStateChange,
  ]);

  const handleMetroChange = (newRow: number) => {
    const m = getMetroByEngineRow(newRow);
    setEngineRow(newRow);
    setHomePrice(m.HomePrice);
    setSalary1(m.Inc_SWE);
    setSalary2(m.Inc_Clin);
  };

  const result = useMemo(
    () =>
      runStressTest({
        engineRow,
        earnerMode,
        salary1,
        salary2,
        filing,
        kids,
        sahmZeroDaycare,
        homePrice,
        downPaymentPct,
        mortgageRate,
        useNewBuyerTax,
        monthlyHoa,
        mudPidRatePct,
        commuteDays,
        includeAutoGas,
        includeMaintReserve,
      }),
    [
      engineRow,
      earnerMode,
      salary1,
      salary2,
      filing,
      kids,
      sahmZeroDaycare,
      homePrice,
      downPaymentPct,
      mortgageRate,
      useNewBuyerTax,
      monthlyHoa,
      mudPidRatePct,
      commuteDays,
      includeAutoGas,
      includeMaintReserve,
    ]
  );

  const sensitivityRows = useMemo(() => {
    const baseRate = mortgageRate;
    return RELATIVE_RATE_OFFSETS.map((sc) => {
      const clampedRate = Math.max(0.02, Math.round((baseRate + sc.offset) * 10000) / 10000);
      const isBase = sc.offset === 0;
      const res = runStressTest({
        engineRow,
        earnerMode,
        salary1,
        salary2,
        filing,
        kids,
        sahmZeroDaycare,
        homePrice,
        downPaymentPct,
        mortgageRate: clampedRate,
        useNewBuyerTax,
        monthlyHoa,
        mudPidRatePct,
        commuteDays,
        includeAutoGas,
        includeMaintReserve,
      });
      return {
        ...sc,
        rate: clampedRate,
        isBase,
        res,
        monthlyDeltaVsBase: res.monthlyTotalHousing - result.monthlyTotalHousing,
      };
    });
  }, [
    engineRow,
    earnerMode,
    salary1,
    salary2,
    filing,
    kids,
    sahmZeroDaycare,
    homePrice,
    downPaymentPct,
    mortgageRate,
    useNewBuyerTax,
    monthlyHoa,
    mudPidRatePct,
    commuteDays,
    includeAutoGas,
    includeMaintReserve,
    result.monthlyTotalHousing,
  ]);

  const surchargeMonthly = result.monthlyHoa + result.monthlyMudPid;

  return (
    <div className="max-w-[1280px] mx-auto space-y-4">
      {/* Top Metro & Header Bar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
                Custom Cash-Flow &amp; Builder Buydown Stress-Tester
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                All 40 U.S. Metros
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Stress-test custom solo or dual salaries, builder mortgage rate buydowns (4.99% vs.
              6.41% vs. 7.21%), and new-build HOA / MUD / PID / Mello-Roos surcharges.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full lg:w-auto">
            <label htmlFor="stress-metro" className="text-xs font-semibold text-slate-600">
              Metro:
            </label>
            <select
              id="stress-metro"
              value={engineRow}
              onChange={(e) => handleMetroChange(Number(e.target.value))}
              className="w-full sm:w-auto px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            >
              {SORTED_METROS.map((m) => (
                <option key={m.GeoFIPS} value={m.engine_row}>
                  {m.MSA} ({m.State})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4 Live KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100">
          <div className="p-3.5 rounded-xl bg-slate-900 text-white">
            <div className="text-[11px] font-medium text-slate-300">All-In Monthly Housing</div>
            <div className="text-2xl font-extrabold tabular-nums mt-0.5">
              {fmtUSD.format(result.monthlyTotalHousing)}/mo
            </div>
            <div className="text-[11px] text-slate-300 tabular-nums mt-0.5">
              Base PITI {fmtUSD.format(result.monthlyBasePiti)}
              {surchargeMonthly > 0 ? ` + ${fmtUSD.format(surchargeMonthly)} surcharges` : ''}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200/80">
            <div className="text-[11px] font-medium text-blue-800">
              True Free Cash (after MIT Floor)
            </div>
            <div className="text-2xl font-extrabold text-blue-950 tabular-nums mt-0.5">
              {fmtUSD.format(result.trueFreeCash)}/yr
            </div>
            <div className="text-[10.5px] text-blue-800 tabular-nums mt-0.5">
              Post-Fixed Cash: {fmtUSD.format(result.realLeftover)}/yr (RPP{' '}
              {result.nonHRPP.toFixed(1)})
            </div>
            <div className="mt-1">
              <StatusBadge tier={result.warningTier} mitFloor={result.mitFloor} />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-medium text-slate-600">Nominal Free Cash Flow</div>
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
              {fmtUSD.format(result.nominalLeftover / 12)}/mo
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
              {fmtUSD.format(result.nominalLeftover)}/yr after taxes, PITI, auto &amp; daycare
            </div>
          </div>

          <div
            className={`p-3.5 rounded-xl border ${
              result.housingToGrossPct <= 28
                ? 'bg-emerald-50 border-emerald-200/80'
                : result.housingToGrossPct <= 35
                  ? 'bg-amber-50 border-amber-200/80'
                  : 'bg-rose-50 border-rose-200/80'
            }`}
          >
            <div className="text-[11px] font-medium text-slate-700">Housing / Gross (28% Rule)</div>
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
              {result.housingToGrossPct.toFixed(1)}%
            </div>
            <div className="text-[11px] text-slate-600 tabular-nums mt-0.5">
              {result.housingToGrossPct <= 28
                ? 'Within 28% front-end guideline'
                : result.housingToGrossPct <= 35
                  ? 'Stretched above 28% guideline'
                  : 'House-poor (>35% of gross)'}
            </div>
          </div>
        </div>
      </section>

      {/* Main 3-Column Input Controls */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Income & Household */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">1. Custom Income &amp; Household</h3>
            <button
              type="button"
              onClick={() => {
                setSalary1(selectedMetro.Inc_SWE);
                setSalary2(selectedMetro.Inc_Clin);
              }}
              className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              Reset to BLS Wages
            </button>
          </div>

          {/* Solo vs Dual */}
          <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
            {(
              [
                ['dual', 'Dual Income'],
                ['solo', 'Solo Income (SAHM Test)'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setEarnerMode(m)}
                className={`px-2.5 py-1.5 text-xs rounded-lg transition cursor-pointer ${
                  earnerMode === m
                    ? 'font-bold bg-white text-slate-900 shadow-sm'
                    : 'font-semibold text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="sal-1" className="font-semibold text-slate-700">
                  Earner 1 Salary
                </label>
                <span className="font-bold text-slate-900 tabular-nums">
                  {fmtUSD.format(salary1)}
                </span>
              </div>
              <input
                id="sal-1"
                type="number"
                min={0}
                max={1000000}
                step={5000}
                value={salary1}
                onChange={(e) => setSalary1(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-1.5 text-sm font-semibold rounded-lg border border-slate-300 tabular-nums"
              />
            </div>

            {earnerMode === 'dual' && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="sal-2" className="font-semibold text-slate-700">
                    Earner 2 Salary
                  </label>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {fmtUSD.format(salary2)}
                  </span>
                </div>
                <input
                  id="sal-2"
                  type="number"
                  min={0}
                  max={1000000}
                  step={5000}
                  value={salary2}
                  onChange={(e) => setSalary2(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-1.5 text-sm font-semibold rounded-lg border border-slate-300 tabular-nums"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <div className="text-[11px] font-semibold text-slate-600 mb-1">Filing Status</div>
              <div className="grid grid-cols-2 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                {(['mfj', 'single'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFiling(f)}
                    className={`py-1 text-xs rounded-md transition cursor-pointer ${
                      filing === f ? 'bg-white font-bold text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {f.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-slate-600 mb-1">Kids (Daycare)</div>
              <div className="grid grid-cols-4 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                {([0, 1, 2, 3] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKids(k)}
                    className={`py-1 text-xs rounded-md transition cursor-pointer ${
                      kids === k ? 'bg-white font-bold text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {earnerMode === 'solo' && filing === 'mfj' && kids > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={sahmZeroDaycare}
                onChange={(e) => setSahmZeroDaycare(e.target.checked)}
                className="rounded accent-slate-900"
              />
              <span>Stay-at-home partner ($0 daycare)</span>
            </label>
          )}
        </div>

        {/* Card 2: Home Price & Builder Buydown Rate */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">2. Mortgage &amp; Builder Buydown</h3>
            <button
              type="button"
              onClick={() => setHomePrice(selectedMetro.HomePrice)}
              className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              Metro Median ({fmtUSD.format(selectedMetro.HomePrice)})
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 text-xs mb-1">
              <label htmlFor="stress-price" className="font-semibold text-slate-700">
                Purchase Price
              </label>
              <input
                aria-label="Purchase price dollars"
                type="number"
                min={50000}
                max={5000000}
                step={5000}
                value={homePrice}
                onChange={(e) => setHomePrice(Math.max(0, Number(e.target.value) || 0))}
                className="w-32 px-2 py-0.5 text-right text-xs font-bold text-slate-900 rounded-md border border-slate-300 tabular-nums"
              />
            </div>
            <input
              id="stress-price"
              type="range"
              min={200000}
              max={2500000}
              step={5000}
              value={Math.min(2500000, Math.max(200000, homePrice))}
              onChange={(e) => setHomePrice(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg cursor-pointer accent-slate-900"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mt-2">
              {PRICE_TIERS.map((tier) => {
                const tierPrice = roundTo5k(selectedMetro.HomePrice * tier.mult);
                const isActive = Math.abs(homePrice - tierPrice) < 2500;
                return (
                  <button
                    key={tier.label}
                    type="button"
                    onClick={() => setHomePrice(tierPrice)}
                    className={`px-1.5 py-1 text-[10.5px] font-semibold rounded-md border text-center transition cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div>
                      {tier.label} ({tier.mult}×)
                    </div>
                    <div className={`text-[10px] tabular-nums ${isActive ? 'text-blue-100' : 'text-slate-500'}`}>
                      {fmtUSD.format(tierPrice)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="stress-down" className="font-semibold text-slate-700">
                Down Payment ({Math.round(downPaymentPct * 100)}%)
              </label>
              <span className="font-bold text-slate-900 tabular-nums">
                {fmtUSD.format(result.downPaymentDollars)} · Loan {fmtUSD.format(result.loanAmount)}
              </span>
            </div>
            <input
              id="stress-down"
              type="range"
              min={5}
              max={50}
              step={5}
              value={Math.round(downPaymentPct * 100)}
              onChange={(e) => setDownPaymentPct(Number(e.target.value) / 100)}
              className="w-full h-2 bg-slate-200 rounded-lg cursor-pointer accent-slate-900"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="stress-rate" className="font-semibold text-slate-700">
                30-Yr Mortgage Rate
              </label>
              <span className="font-extrabold text-blue-700 tabular-nums">
                {(mortgageRate * 100).toFixed(2)}%
              </span>
            </div>
            <input
              id="stress-rate"
              type="range"
              min={2.0}
              max={9.5}
              step={0.01}
              value={Number((mortgageRate * 100).toFixed(2))}
              onChange={(e) => setMortgageRate(Number(e.target.value) / 100)}
              className="w-full h-2 bg-slate-200 rounded-lg cursor-pointer accent-blue-600"
            />
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 mt-2">
              {RELATIVE_RATE_OFFSETS.map((sc) => {
                const targetRate = Math.max(
                  0.02,
                  Math.round((mortgageRate + sc.offset) * 10000) / 10000
                );
                const isBase = sc.offset === 0;
                return (
                  <button
                    key={sc.tag}
                    type="button"
                    onClick={() => setMortgageRate(targetRate)}
                    className={`px-1.5 py-1.5 sm:py-1 text-[10.5px] font-semibold rounded-md border text-center transition cursor-pointer ${
                      isBase
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="tabular-nums">{(targetRate * 100).toFixed(2)}%</div>
                    <div className={`text-[9.5px] ${isBase ? 'text-blue-100' : 'text-slate-500'}`}>
                      {sc.tag}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={useNewBuyerTax}
              onChange={(e) => setUseNewBuyerTax(e.target.checked)}
              className="rounded accent-slate-900"
            />
            <span>
              Use New-Buyer Prop Tax ({(selectedMetro.PropTax_NewBuyer * 100).toFixed(2)}% vs.{' '}
              {(selectedMetro.PropTax_StateAvg * 100).toFixed(2)}% state avg)
            </span>
          </label>
        </div>

        {/* Card 3: HOA & Local Assessment Surcharge */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <span>3. HOA &amp; Local Assessment Surcharge</span>
              <button
                type="button"
                onClick={() => setShowDistrictInfo((v) => !v)}
                aria-expanded={showDistrictInfo}
                aria-label="About local special district assessments"
                title="Click for state special district examples"
                className={`inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold transition cursor-pointer shrink-0 ${
                  showDistrictInfo
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                }`}
              >
                i
              </button>
            </h3>
            <button
              type="button"
              onClick={() => {
                setMonthlyHoa(0);
                setMudPidRatePct(0);
              }}
              className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer shrink-0"
            >
              Reset
            </button>
          </div>

          {showDistrictInfo && (
            <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200/80 text-[11px] text-blue-950 leading-snug">
              <strong className="font-semibold">Special districts vary by state:</strong> e.g., TX
              MUD/PID, CO Metro District, CA Mello-Roos (CFD), and FL CDD. These add recurring
              annual assessments on top of base city/county/school property taxes in many newer
              master-planned communities.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {SURCHARGE_PRESETS.map((p) => {
              const active = monthlyHoa === p.hoa && Math.abs(mudPidRatePct - p.mud) < 0.001;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setMonthlyHoa(p.hoa);
                    setMudPidRatePct(p.mud);
                  }}
                  className={`px-2 py-1.5 text-[10.5px] font-semibold rounded-lg border text-center transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div>{p.label}</div>
                  <div className={`text-[9.5px] tabular-nums ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                    ${p.hoa}/mo · +{p.mud.toFixed(2)}%
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="stress-hoa" className="font-semibold text-slate-700">
                Monthly HOA Dues
              </label>
              <span className="font-bold text-slate-900 tabular-nums">
                {fmtUSD.format(monthlyHoa)}/mo
              </span>
            </div>
            <input
              id="stress-hoa"
              type="range"
              min={0}
              max={600}
              step={25}
              value={monthlyHoa}
              onChange={(e) => setMonthlyHoa(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg cursor-pointer accent-slate-900"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="stress-mud" className="font-semibold text-slate-700">
                Extra Local Assessment Tax
              </label>
              <span className="font-bold text-slate-900 tabular-nums">
                +{mudPidRatePct.toFixed(2)}% ({fmtUSD.format(result.monthlyMudPid)}/mo)
              </span>
            </div>
            <input
              id="stress-mud"
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={mudPidRatePct}
              onChange={(e) => setMudPidRatePct(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg cursor-pointer accent-slate-900"
            />
            <p className="text-[10.5px] text-slate-500 mt-1">
              Special districts vary by state (e.g., TX MUD/PID, CO Metro District, CA Mello-Roos,
              FL CDD).
            </p>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={includeMaintReserve}
              onChange={(e) => setIncludeMaintReserve(e.target.checked)}
              className="rounded accent-slate-900"
            />
            <span>
              1% Maint Reserve on structure ({Math.round(selectedMetro.Structure_Share * 100)}% ={' '}
              {fmtUSD.format(result.monthlyMaintReserve)}/mo)
            </span>
          </label>

          <div className="pt-1 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAutoGas}
                  onChange={(e) => setIncludeAutoGas(e.target.checked)}
                  className="rounded accent-slate-900"
                />
                <span>
                  Auto, Gas &amp; Reg ({earnerMode === 'dual' ? '2 cars' : '1 car'} ·{' '}
                  {fmtUSD.format(selectedMetro.annualRegFee)} reg/yr)
                </span>
              </label>
              <span className="font-bold text-slate-900 tabular-nums">
                {fmtUSD.format(result.annualAutoGas)}/yr
              </span>
            </div>
            {includeAutoGas && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600">Commute Days / Wk:</span>
                <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {[0, 1, 2, 3, 4, 5].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setCommuteDays(d)}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${
                        commuteDays === d
                          ? 'bg-white font-bold text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Outputs: Builder Buydown Matrix + Cash-Flow Waterfall */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Relative Mortgage Rate Sensitivity Matrix */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Mortgage Rate Sensitivity
            </h3>
            <p className="text-xs text-slate-500">
              Computed dynamically relative to your selected base rate ({(mortgageRate * 100).toFixed(2)}%, clamped at 2.00% min). Click any row to apply that rate.
            </p>
          </div>
          <div className="overflow-x-auto lg:overflow-visible">
            <table className="w-full text-xs sm:text-sm tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5">Scenario</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">Rate</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">All-In / mo</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">Δ / mo</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">True Free Cash</th>
                  <th className="px-3.5 py-2.5 text-right whitespace-nowrap">MIT Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sensitivityRows.map((row) => (
                  <tr
                    key={row.tag}
                    onClick={() => setMortgageRate(row.rate)}
                    className={`cursor-pointer transition ${
                      row.isBase ? 'bg-blue-50/90 font-semibold' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-3.5 py-2.5 text-slate-900 font-bold leading-snug">
                      <span>{row.label}</span>
                      <span className="ml-1.5 text-[11px] font-medium text-slate-500 whitespace-nowrap">
                        ({row.tag})
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-slate-800 font-semibold whitespace-nowrap">
                      {(row.rate * 100).toFixed(2)}%
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-bold text-slate-900 whitespace-nowrap">
                      {fmtUSD.format(row.res.monthlyTotalHousing)}
                    </td>
                    <td
                      className={`px-2.5 py-2.5 text-right font-semibold whitespace-nowrap ${
                        row.isBase || Math.abs(row.monthlyDeltaVsBase) < 1
                          ? 'text-slate-400'
                          : row.monthlyDeltaVsBase < 0
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {row.isBase
                        ? '$0/mo'
                        : `${fmtSignedUSD(row.monthlyDeltaVsBase)}/mo`}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-bold text-slate-900 whitespace-nowrap">
                      {fmtUSD.format(row.res.trueFreeCash)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <StatusBadge tier={row.res.warningTier} mitFloor={row.res.mitFloor} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Annual Cash-Flow Waterfall */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Annual Cash-Flow Breakdown
            </h3>
            <span className="text-[11px] font-semibold text-slate-500">
              {result.isItemizing
                ? `Itemizing (${fmtUSD.format(result.itemizedDeduction)})`
                : `Std Ded (${fmtUSD.format(result.standardDeduction)})`}
            </span>
          </div>

          <table className="w-full text-xs tabular-nums">
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-1.5 font-semibold text-slate-900">Gross Household Income</td>
                <td className="py-1.5 text-right font-bold text-slate-900">
                  {fmtUSD.format(result.grossIncome)}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">Federal Income Tax (2026 IRS)</td>
                <td className="py-1.5 text-right text-rose-700">
                  {fmtDeduction(result.fedTaxDollars)}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">FICA ($184.5k OASDI cap/earner)</td>
                <td className="py-1.5 text-right text-rose-700">
                  {fmtDeduction(result.ficaDollars)}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">State + Local Income Tax</td>
                <td className="py-1.5 text-right text-rose-700">
                  {fmtDeduction(result.stateLocDollars)}
                </td>
              </tr>
              <tr className="bg-slate-50 font-bold">
                <td className="py-2 text-slate-900">True Take-Home Pay</td>
                <td className="py-2 text-right text-slate-900">
                  {fmtUSD.format(result.takeHome)}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">
                  Base PITI ({fmtUSD.format(result.monthlyBasePiti)}/mo)
                </td>
                <td className="py-1.5 text-right text-slate-800">
                  −{fmtUSD.format(result.monthlyBasePiti * 12)}
                </td>
              </tr>
              {result.annualMaintReserve > 0 && (
                <tr>
                  <td className="py-1.5 text-slate-600">
                    1% Maint Reserve ({Math.round(selectedMetro.Structure_Share * 100)}% structure)
                  </td>
                  <td className="py-1.5 text-right text-slate-800">
                    −{fmtUSD.format(result.annualMaintReserve)}
                  </td>
                </tr>
              )}
              {surchargeMonthly > 0 && (
                <tr>
                  <td className="py-1.5 text-amber-800 font-medium">
                    HOA + MUD/PID Surcharges ({fmtUSD.format(surchargeMonthly)}/mo)
                  </td>
                  <td className="py-1.5 text-right text-amber-800 font-semibold">
                    −{fmtUSD.format(surchargeMonthly * 12)}
                  </td>
                </tr>
              )}
              <tr>
                <td className="py-1.5 text-slate-600">Annual Utilities (BEA RPP_U)</td>
                <td className="py-1.5 text-right text-slate-800">
                  −{fmtUSD.format(result.annualUtilities)}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">
                  Auto, Gas &amp; Reg (reg {fmtUSD.format(result.annualRegFee)}/yr)
                </td>
                <td className="py-1.5 text-right text-slate-800">
                  −{fmtUSD.format(result.annualAutoGas)}
                </td>
              </tr>
              {result.annualDaycare > 0 && (
                <tr>
                  <td className="py-1.5 text-slate-600">Daycare ({kids} {kids === 1 ? 'kid' : 'kids'})</td>
                  <td className="py-1.5 text-right text-slate-800">
                    −{fmtUSD.format(result.annualDaycare)}
                  </td>
                </tr>
              )}
              <tr className="bg-slate-50 font-semibold">
                <td className="py-1.5 text-slate-900">
                  Post-Fixed Cash (÷ {(result.nonHRPP / 100).toFixed(3)} RPP)
                </td>
                <td className="py-1.5 text-right text-slate-900">
                  {fmtUSD.format(result.realLeftover)}/yr
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-amber-800">MIT Essentials Floor (Feb 2026)</td>
                <td className="py-1.5 text-right text-amber-800">
                  −{fmtUSD.format(result.mitFloor)}
                </td>
              </tr>
              <tr className="bg-blue-50/70 font-extrabold">
                <td className="py-2 text-blue-950">True Free Cash</td>
                <td className="py-2 text-right text-blue-950">
                  {fmtUSD.format(result.trueFreeCash)}/yr
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  ALL_PILLAR_KEYS,
  PILLAR_LABELS,
  PRESETS,
  fmtSignedUSD,
  fmtUSD,
  normalizeWeights,
  scoreDecisionMetros,
  setCoupledWeight,
} from '../lib/calculator';
import type {
  CareerMode,
  FilingStatus,
  KidsCount,
  PillarKey,
  PresetKey,
  WeightMap,
} from '../lib/types';

const PILLAR_COLORS: Record<PillarKey, string> = {
  money: 'var(--chart-1)',
  home: 'var(--chart-3)',
  weather: 'var(--chart-8)',
  safety: 'var(--chart-7)',
  foodmpc: 'var(--chart-4)',
  career: 'var(--chart-2)',
  edu: 'var(--chart-6)',
};

const SLIDER_META: Array<{ key: PillarKey; label: string }> = [
  { key: 'money', label: 'Leftover Money' },
  { key: 'home', label: 'Home Value ($/SqFt)' },
  { key: 'weather', label: 'Weather & Climate' },
  { key: 'safety', label: 'Safety (FBI Crime)' },
  { key: 'foodmpc', label: 'Food & New Builds' },
  { key: 'career', label: 'BLS Career Depth' },
  { key: 'edu', label: 'Education (Abs 0–100)' },
];

export default function DecisionMatrix() {
  const [activeMode, setActiveMode] = useState<CareerMode>('dual');
  const [activeFiling, setActiveFiling] = useState<FilingStatus>('mfj');
  const [activeKids, setActiveKids] = useState<KidsCount>(0);
  const [showLimit, setShowLimit] = useState<5 | 12>(5);
  const [activePreset, setActivePreset] = useState<PresetKey | null>('balanced');
  const [useNewBuyerTax, setUseNewBuyerTax] = useState<boolean>(true);
  const [useSuburbSafety, setUseSuburbSafety] = useState<boolean>(false);
  const [includeNC, setIncludeNC] = useState<boolean>(true);
  const [includeEdu, setIncludeEdu] = useState<boolean>(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [weights, setWeights] = useState<WeightMap>({ ...PRESETS.balanced });
  const [savedEduWeight, setSavedEduWeight] = useState<number>(10);

  const activeKeys = useMemo<PillarKey[]>(
    () =>
      includeEdu
        ? [...ALL_PILLAR_KEYS]
        : ['money', 'home', 'weather', 'safety', 'foodmpc', 'career'],
    [includeEdu]
  );

  const normWeights = useMemo(
    () => normalizeWeights(weights, includeEdu),
    [weights, includeEdu]
  );

  const scored = useMemo(
    () =>
      scoreDecisionMetros({
        mode: activeMode,
        filing: activeFiling,
        kids: activeKids,
        useNewBuyerTax,
        useSuburbSafety,
        includeNC,
        includeEdu,
        weights: normWeights,
      }),
    [
      activeMode,
      activeFiling,
      activeKids,
      useNewBuyerTax,
      useSuburbSafety,
      includeNC,
      includeEdu,
      normWeights,
    ]
  );

  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => scored.some((m) => m.id === id)),
    [selectedIds, scored]
  );

  const winner = scored[0];
  const dfwIdx = scored.findIndex((m) => m.id === 'dfw');
  const dfw = scored[dfwIdx];
  const topNc = scored.find((m) => m.st === 'NC');
  const topCa = scored.find((m) => m.st === 'CA');
  const sd = scored.find((m) => m.id === 'sd');
  const sahmTag =
    activeKids > 0 && activeMode === 'swe' && activeFiling === 'mfj' ? ' · SAHM $0' : '';

  const visible = scored.slice(0, showLimit);

  const handlePresetClick = (preset: PresetKey) => {
    setActivePreset(preset);
    setWeights({ ...PRESETS[preset] });
    if (preset === 'family' && !includeEdu) {
      setIncludeEdu(true);
    }
  };

  const handleToggleEdu = () => {
    if (includeEdu) {
      setSavedEduWeight(normWeights.edu > 0 ? normWeights.edu : 10);
      setIncludeEdu(false);
    } else {
      setIncludeEdu(true);
      const others: PillarKey[] = ['money', 'home', 'weather', 'safety', 'foodmpc', 'career'];
      const rem = Math.max(0, 100 - savedEduWeight);
      const oSum = others.reduce((acc, k) => acc + normWeights[k], 0);
      const next: WeightMap = { ...normWeights, edu: savedEduWeight };
      if (oSum > 0) {
        for (const k of others) {
          next[k] = normWeights[k] * (rem / oSum);
        }
      }
      setWeights(next);
    }
  };

  const handleSliderChange = (key: PillarKey, val: number) => {
    setActivePreset(null);
    setWeights((prev) => setCoupledWeight(normalizeWeights(prev, includeEdu), key, val, includeEdu));
  };

  const handleSelectMetro = (id: string) => {
    setSelectedIds((prev) => {
      const clean = prev.filter((x) => scored.some((m) => m.id === x));
      const idx = clean.indexOf(id);
      if (idx !== -1) {
        return clean.filter((x) => x !== id);
      }
      if (clean.length < 2) {
        return [...clean, id];
      }
      return [clean[0], id];
    });
  };

  const cmpA =
    validSelectedIds.length === 2
      ? scored.find((m) => m.id === validSelectedIds[0]) ?? null
      : null;
  const cmpB =
    validSelectedIds.length === 2
      ? scored.find((m) => m.id === validSelectedIds[1]) ?? null
      : null;

  const deltaClass = (v: number, higherBetter = true) => {
    if (Math.abs(v) < 0.05) return 'text-slate-500';
    return (higherBetter ? v > 0 : v < 0)
      ? 'text-emerald-700 font-semibold'
      : 'text-rose-700 font-semibold';
  };

  return (
    <div className="max-w-[1080px] mx-auto space-y-3.5">
      {/* Top Scenario Toolbar */}
      <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center sm:justify-between gap-2">
        <div
          className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex bg-slate-200/80 p-0.5 rounded-full border border-slate-300/90 gap-0.5"
          role="group"
          aria-label="Career income mode"
        >
          {(
            [
              ['dual', 'SWE + Clinician'],
              ['swe', 'SWE (Solo)'],
              ['hh', 'All Households'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setActiveMode(val)}
              className={`px-2 sm:px-3 py-2 sm:py-1.5 rounded-full text-[11px] sm:text-xs text-center transition cursor-pointer ${
                activeMode === val
                  ? 'bg-white text-blue-600 font-semibold shadow-sm'
                  : 'text-slate-600 font-medium hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:contents gap-2">
          <div
            className="grid grid-cols-2 w-full sm:w-auto sm:inline-flex bg-slate-200/80 p-0.5 rounded-full border border-slate-300/90 gap-0.5"
            role="group"
            aria-label="Tax filing status"
          >
            {(
              [
                ['mfj', 'MFJ'],
                ['single', 'Single'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setActiveFiling(val)}
                className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-full text-xs text-center transition cursor-pointer ${
                  activeFiling === val
                    ? 'bg-white text-blue-600 font-semibold shadow-sm'
                    : 'text-slate-600 font-medium hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            className="grid grid-cols-2 w-full sm:w-auto sm:inline-flex bg-slate-200/80 p-0.5 rounded-full border border-slate-300/90 gap-0.5"
            role="group"
            aria-label="Metros shown"
          >
            {([5, 12] as const).map((lim) => (
              <button
                key={lim}
                type="button"
                onClick={() => setShowLimit(lim)}
                className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-full text-xs text-center transition cursor-pointer ${
                  showLimit === lim
                    ? 'bg-white text-blue-600 font-semibold shadow-sm'
                    : 'text-slate-600 font-medium hover:text-slate-900'
                }`}
              >
                {lim === 5 ? 'Top 5' : 'All 12'}
              </button>
            ))}
          </div>
        </div>

        <div
          className="grid grid-cols-4 w-full sm:w-auto sm:inline-flex bg-slate-200/80 p-0.5 rounded-full border border-slate-300/90 gap-0.5"
          role="group"
          aria-label="Kids and childcare"
        >
          {([0, 1, 2, 3] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setActiveKids(k)}
              className={`px-2 sm:px-3 py-2 sm:py-1.5 rounded-full text-xs text-center transition cursor-pointer ${
                activeKids === k
                  ? 'bg-white text-blue-600 font-semibold shadow-sm'
                  : 'text-slate-600 font-medium hover:text-slate-900'
              }`}
            >
              {k} {k === 1 ? 'Kid' : 'Kids'}
            </button>
          ))}
        </div>
      </div>

      {/* Presets & Modifier Chips */}
      <div className="flex flex-wrap justify-center sm:justify-start gap-1.5 sm:gap-2" aria-label="Weight presets and filters">
        {(
          [
            ['balanced', 'Balanced (Default)'],
            ['family', 'Family & Schools'],
            ['money', 'Max Purchasing Power'],
            ['foodmpc', 'Food & New Builds'],
            ['career', 'Tech & Defense Career'],
          ] as const
        ).map(([preset, label]) => (
          <button
            key={preset}
            type="button"
            onClick={() => handlePresetClick(preset)}
            className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${
              activePreset === preset
                ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
                : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setUseNewBuyerTax((v) => !v)}
          className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${
            useNewBuyerTax
              ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
              : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
          }`}
        >
          New-Buyer Prop Tax (2026)
        </button>

        <button
          type="button"
          onClick={() => setUseSuburbSafety((v) => !v)}
          className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${
            useSuburbSafety
              ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
              : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
          }`}
        >
          Flagship Suburbs Safety (All 12)
        </button>

        <button
          type="button"
          onClick={() => setIncludeNC((v) => !v)}
          className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${
            includeNC
              ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
              : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
          }`}
        >
          Include NC (Raleigh &amp; Charlotte)
        </button>

        <button
          type="button"
          onClick={handleToggleEdu}
          className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${
            includeEdu
              ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
              : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
          }`}
        >
          Include Education (Abs 0–100)
        </button>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <div className="bg-white border border-slate-300/90 rounded-2xl px-3.5 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            #1 Overall Winner
          </div>
          <div className="text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {winner ? `${winner.name}, ${winner.st}` : '—'}
          </div>
          <div className="text-xs text-slate-500 tabular-nums mt-0.5">
            {winner ? `Score ${winner.total.toFixed(1)} / 100${sahmTag}` : '—'}
          </div>
        </div>

        <div className="bg-white border border-slate-300/90 rounded-2xl px-3.5 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Dallas-Fort Worth
          </div>
          <div className="text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {dfw ? `#${dfwIdx + 1} (${dfw.total.toFixed(1)})` : '—'}
          </div>
          <div className="text-xs text-slate-500 tabular-nums mt-0.5">
            {dfw
              ? includeEdu
                ? `${fmtUSD.format(dfw.leftVal)} · Ed ${dfw.eduNorm.toFixed(0)}`
                : `${fmtUSD.format(dfw.leftVal)} · ${(dfw.jobs / 1000).toFixed(1)}k SWE`
              : '—'}
          </div>
        </div>

        <div className="bg-white border border-slate-300/90 rounded-2xl px-3.5 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Top North Carolina
          </div>
          <div className="text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {topNc ? topNc.name : 'Hidden'}
          </div>
          <div className="text-xs text-slate-500 tabular-nums mt-0.5">
            {topNc
              ? includeEdu
                ? `${topNc.total.toFixed(1)} · Ed ${topNc.eduNorm.toFixed(0)}`
                : `${topNc.total.toFixed(1)} · ${fmtUSD.format(topNc.leftVal)}`
              : 'Toggle NC chip on'}
          </div>
        </div>

        <div className="bg-white border border-slate-300/90 rounded-2xl px-3.5 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Top California
          </div>
          <div className="text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {topCa ? topCa.name : '—'}
          </div>
          <div className="text-xs text-slate-500 tabular-nums mt-0.5">
            {topCa && sd ? `${topCa.total.toFixed(1)} · SD ${sd.total.toFixed(1)}` : '—'}
          </div>
        </div>
      </div>

      {/* Leaderboard Board Stage */}
      <div className="bg-white border border-slate-300/90 rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-slate-600">
            {activeKeys.map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: PILLAR_COLORS[k] }}
                />
                {k === 'edu' ? 'Education (0–100)' : PILLAR_LABELS[k]}
              </span>
            ))}
          </div>
          <div className="text-xs font-medium text-blue-600">
            {cmpA && cmpB
              ? `Comparing ${cmpA.name} vs. ${cmpB.name}`
              : validSelectedIds.length === 1
                ? 'Click 1 more metro to compare'
                : 'Click any 2 metros to compare'}
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:gap-1.5">
          {visible.map((m, idx) => {
            const selPos = validSelectedIds.indexOf(m.id);
            const isSel = selPos !== -1;
            return (
              <div
                key={m.id}
                onClick={() => handleSelectMetro(m.id)}
                className={`flex flex-col gap-1.5 sm:grid sm:grid-cols-[28px_185px_1fr_50px] sm:gap-2.5 sm:items-center px-2.5 py-2 sm:px-2 sm:py-1.5 sm:-mx-2 rounded-xl sm:rounded-lg cursor-pointer border transition ${
                  isSel
                    ? 'bg-blue-50/80 border-blue-400/70'
                    : 'border-slate-100 sm:border-transparent hover:bg-slate-100/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2 sm:contents">
                  <div className="flex items-center gap-2 sm:contents">
                    <div
                      className={`text-xs text-center tabular-nums min-w-[24px] ${
                        idx === 0 ? 'text-blue-600 font-bold' : 'text-slate-500 font-medium'
                      }`}
                    >
                      #{idx + 1}
                    </div>

                    <div>
                      <div className="text-[13px] font-semibold text-slate-900 leading-tight flex flex-wrap items-center gap-1">
                        <span>
                          {m.name}, {m.st}
                        </span>
                        {m.warningTier === 'priced_out' && (
                          <span
                            title="Structural real deficit exceeds -$10,000/yr"
                            className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-300"
                          >
                            Priced Out
                          </span>
                        )}
                        {m.warningTier === 'small_deficit' && (
                          <span
                            title="Small annual real deficit ($0 to -$10,000/yr)"
                            className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-700 border border-orange-300"
                          >
                            Small Deficit
                          </span>
                        )}
                        {m.warningTier === 'tight_budget' && (
                          <span
                            title={`Below MIT 2026 non-housing essentials floor ($${m.mitFloor.toLocaleString()}/yr for ${activeFiling.toUpperCase()}, ${activeKids} kid${activeKids === 1 ? '' : 's'})`}
                            className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-yellow-100 text-yellow-800 border border-yellow-300"
                          >
                            Tight Budget
                          </span>
                        )}
                        {isSel && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-600 text-white">
                            {selPos === 0 ? 'A' : 'B'}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {includeEdu
                          ? `${fmtUSD.format(m.leftVal)} · Ed ${m.eduNorm.toFixed(0)}`
                          : `${fmtUSD.format(m.leftVal)} · ${(m.jobs / 1000).toFixed(1)}k SWE`}
                      </div>
                    </div>
                  </div>

                  <div className="text-sm font-bold text-right tabular-nums text-slate-900 sm:order-last">
                    {m.total.toFixed(1)}
                  </div>
                </div>

                <div className="w-full h-[20px] sm:h-[22px] bg-slate-200/80 rounded-lg overflow-hidden flex">
                  {activeKeys.map((k) => {
                    const width = Math.max(0, m.parts[k]);
                    return (
                      <div
                        key={k}
                        className="h-full transition-all duration-150"
                        style={{
                          width: `${width.toFixed(2)}%`,
                          backgroundColor: PILLAR_COLORS[k],
                        }}
                        title={`${PILLAR_LABELS[k]}: +${m.parts[k].toFixed(1)} pts`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Head-to-Head Comparison Card (A vs. B) */}
      {cmpA && cmpB && (
        <div className="bg-white border border-blue-300 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="text-sm font-bold text-slate-900">
              A: {cmpA.name}, {cmpA.st} (#{scored.indexOf(cmpA) + 1}) vs. B: {cmpB.name},{' '}
              {cmpB.st} (#{scored.indexOf(cmpB) + 1})
            </div>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs px-2.5 py-1 rounded-full border border-slate-300 text-slate-600 hover:text-slate-900 hover:border-slate-400 cursor-pointer"
            >
              Clear
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                  <th className="py-1.5 px-2 text-left font-semibold">Metric</th>
                  <th className="py-1.5 px-2 text-right font-semibold">A: {cmpA.name}</th>
                  <th className="py-1.5 px-2 text-right font-semibold">B: {cmpB.name}</th>
                  <th className="py-1.5 px-2 text-right font-semibold">A vs. B</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(
                  [
                    [
                      'Overall Score',
                      cmpA.total.toFixed(1),
                      cmpB.total.toFixed(1),
                      `${cmpA.total - cmpB.total >= 0 ? '+' : '−'}${Math.abs(
                        cmpA.total - cmpB.total
                      ).toFixed(1)} pts`,
                      deltaClass(cmpA.total - cmpB.total, true),
                    ],
                    [
                      'Net Real Leftover / yr',
                      fmtUSD.format(cmpA.leftVal),
                      fmtUSD.format(cmpB.leftVal),
                      fmtSignedUSD(cmpA.leftVal - cmpB.leftVal),
                      deltaClass(cmpA.leftVal - cmpB.leftVal, true),
                    ],
                    [
                      'Median Home · Monthly PITI',
                      `${fmtUSD.format(cmpA.homePrice)} · ${fmtUSD.format(cmpA.piti)}/mo`,
                      `${fmtUSD.format(cmpB.homePrice)} · ${fmtUSD.format(cmpB.piti)}/mo`,
                      `${fmtSignedUSD(cmpA.piti - cmpB.piti)}/mo`,
                      deltaClass(cmpA.piti - cmpB.piti, false),
                    ],
                    [
                      useNewBuyerTax ? 'Eff. Prop Tax (New Buyer)' : 'Eff. Prop Tax (State Avg)',
                      `${cmpA.propTax.toFixed(2)}%`,
                      `${cmpB.propTax.toFixed(2)}%`,
                      `${cmpA.propTax - cmpB.propTax >= 0 ? '+' : '−'}${Math.abs(
                        cmpA.propTax - cmpB.propTax
                      ).toFixed(2)}%`,
                      deltaClass(cmpA.propTax - cmpB.propTax, false),
                    ],
                    [
                      'BLS 21-1018 Clinician (75th)',
                      fmtUSD.format(cmpA.clin),
                      fmtUSD.format(cmpB.clin),
                      fmtSignedUSD(cmpA.clin - cmpB.clin),
                      deltaClass(cmpA.clin - cmpB.clin, true),
                    ],
                    [
                      useSuburbSafety
                        ? 'Flagship Suburb Crime/100k'
                        : 'Principal City Crime/100k',
                      useSuburbSafety
                        ? `${cmpA.suburbName} (${cmpA.suburbCrime})`
                        : `${cmpA.cityCrime}`,
                      useSuburbSafety
                        ? `${cmpB.suburbName} (${cmpB.suburbCrime})`
                        : `${cmpB.cityCrime}`,
                      (() => {
                        const diff = useSuburbSafety
                          ? cmpA.suburbCrime - cmpB.suburbCrime
                          : cmpA.cityCrime - cmpB.cityCrime;
                        return `${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)}`;
                      })(),
                      deltaClass(
                        useSuburbSafety
                          ? cmpA.suburbCrime - cmpB.suburbCrime
                          : cmpA.cityCrime - cmpB.cityCrime,
                        false
                      ),
                    ],
                    [
                      'Annual Daycare (2026)',
                      cmpA.dc.label,
                      cmpB.dc.label,
                      cmpA.dc.nom - cmpB.dc.nom === 0
                        ? 'Even'
                        : `${fmtSignedUSD(cmpA.dc.nom - cmpB.dc.nom)}/yr`,
                      deltaClass(cmpA.dc.nom - cmpB.dc.nom, false),
                    ],
                    [
                      'Flagship ISD (2027 Niche)',
                      `${cmpA.isd} (#${cmpA.nicheRk}) · ${fmtUSD.format(cmpA.aplusPrice)}`,
                      `${cmpB.isd} (#${cmpB.nicheRk}) · ${fmtUSD.format(cmpB.aplusPrice)}`,
                      fmtSignedUSD(cmpA.aplusPrice - cmpB.aplusPrice),
                      deltaClass(cmpA.aplusPrice - cmpB.aplusPrice, false),
                    ],
                    [
                      'BLS SWE Jobs · LQ',
                      `${(cmpA.jobs / 1000).toFixed(1)}k · ${cmpA.lq.toFixed(2)}x`,
                      `${(cmpB.jobs / 1000).toFixed(1)}k · ${cmpB.lq.toFixed(2)}x`,
                      `${cmpA.jobs >= cmpB.jobs ? '+' : '−'}${(
                        Math.abs(cmpA.jobs - cmpB.jobs) / 1000
                      ).toFixed(1)}k`,
                      deltaClass(cmpA.jobs - cmpB.jobs, true),
                    ],
                  ] as const
                ).map(([label, va, vb, diff, cls]) => (
                  <tr key={label}>
                    <td className="py-1.5 px-2 text-slate-700">{label}</td>
                    <td className="py-1.5 px-2 text-right text-slate-900">{va}</td>
                    <td className="py-1.5 px-2 text-right text-slate-900">{vb}</td>
                    <td className={`py-1.5 px-2 text-right ${cls}`}>{diff}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-1.5 mt-3">
            {activeKeys.map((k) => {
              const d = cmpA.parts[k] - cmpB.parts[k];
              const sign = d >= 0 ? '+' : '−';
              return (
                <span
                  key={k}
                  className="text-[11.5px] px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 tabular-nums"
                >
                  {PILLAR_LABELS[k]}:{' '}
                  <span className={deltaClass(d, true)}>
                    {sign}
                    {Math.abs(d).toFixed(1)}
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Coupled Weight Slider Control Deck */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-3 p-4 sm:p-5 bg-white border border-slate-300/90 rounded-2xl">
        {SLIDER_META.filter((s) => includeEdu || s.key !== 'edu').map(({ key, label }) => {
          const val = normWeights[key];
          return (
            <div key={key} className="flex flex-col gap-1">
              <label
                htmlFor={`w-${key}`}
                className="text-xs font-semibold text-slate-800 select-none"
              >
                {label}
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  id={`w-${key}`}
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Number(val.toFixed(1))}
                  onChange={(e) => handleSliderChange(key, parseFloat(e.target.value))}
                  className="lumi-slider"
                  style={{ '--progress': `${val}%` } as React.CSSProperties}
                />
                <div className="min-w-[38px] text-right text-xs font-bold tabular-nums text-blue-600 select-none">
                  {Math.round(val)}%
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

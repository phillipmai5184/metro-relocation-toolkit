import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_DECISION_METROS,
  ALL_PILLAR_KEYS,
  PILLAR_LABELS,
  PRESETS,
  TARGET_12_DECISION_METROS,
  fmtSignedUSD,
  fmtUSD,
  normalizeWeights,
  scoreDecisionMetros,
  setCoupledWeight,
} from '../lib/calculator';
import {
  BUILTIN_SLIDER_PRESETS,
  DEFAULT_MATRIX_STATE,
  type MatrixPersistState,
  type SavedWeightPreset,
  hasMatrixUrlParams,
  hydrateMatrixState,
  loadSavedPresets,
  saveCustomPresets,
  saveMatrixToStorage,
  weightsMatch,
} from '../lib/urlState';
import type {
  CareerMode,
  CashDisplayMode,
  FilingStatus,
  KidsCount,
  MetroScope,
  PillarKey,
  PresetKey,
  RegionFilter,
  WeightMap,
} from '../lib/types';

const REGION_FILTERS: readonly RegionFilter[] = ['All', 'West', 'South', 'Midwest', 'Northeast'];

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
  { key: 'money', label: 'Post-Fixed Cash (Money)' },
  { key: 'home', label: 'Home Value ($/SqFt)' },
  { key: 'weather', label: 'Weather & Climate' },
  { key: 'safety', label: 'Safety (FBI Crime)' },
  { key: 'foodmpc', label: 'Food & New Builds' },
  { key: 'career', label: 'BLS Career Depth' },
  { key: 'edu', label: 'Education (Abs 0–100)' },
];

export default function DecisionMatrix({
  onShareStateChange,
}: {
  onShareStateChange?: (state: MatrixPersistState) => void;
} = {}) {
  const [initial] = useState<MatrixPersistState>(() =>
    hydrateMatrixState(window.location.search)
  );
  const hadUrlParamsRef = useRef<boolean>(hasMatrixUrlParams(window.location.search));
  const isFirstPersistRef = useRef<boolean>(true);

  const [metroScope, setMetroScope] = useState<MetroScope>(initial.metroScope);
  const [regionFilter, setRegionFilter] = useState<RegionFilter>(initial.regionFilter);
  const [activeMode, setActiveMode] = useState<CareerMode>(initial.activeMode);
  const [activeFiling, setActiveFiling] = useState<FilingStatus>(initial.activeFiling);
  const [activeKids, setActiveKids] = useState<KidsCount>(initial.activeKids);
  const [showAll, setShowAll] = useState<boolean>(false);
  const [activePreset, setActivePreset] = useState<PresetKey | null>(null);
  const [useNewBuyerTax, setUseNewBuyerTax] = useState<boolean>(initial.useNewBuyerTax);
  const [useSuburbSafety, setUseSuburbSafety] = useState<boolean>(initial.useSuburbSafety);
  const [includeNC, setIncludeNC] = useState<boolean>(initial.includeNC);
  const [includeEdu, setIncludeEdu] = useState<boolean>(initial.includeEdu);
  const [includeAutoGasReg, setIncludeAutoGasReg] = useState<boolean>(initial.includeAutoGasReg);
  const [includeMaintReserve, setIncludeMaintReserve] = useState<boolean>(
    initial.includeMaintReserve
  );
  const [cashDisplayMode, setCashDisplayMode] = useState<CashDisplayMode>(initial.cashDisplayMode);
  const [expandedDrawer, setExpandedDrawer] = useState<{
    id: string;
    tab: 'cash' | 'score';
  } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initial.selectedFips
      .map((fips) => ALL_DECISION_METROS.find((m) => m.geoFips === fips)?.id)
      .filter((id): id is string => Boolean(id))
  );
  const [weights, setWeights] = useState<WeightMap>(() => ({ ...initial.weights }));
  const [savedEduWeight, setSavedEduWeight] = useState<number>(
    initial.weights.edu > 0 ? initial.weights.edu : 10
  );
  const [customPresets, setCustomPresets] = useState<SavedWeightPreset[]>(() => loadSavedPresets());

  const cashModeLabel = cashDisplayMode === 'true_free' ? 'True Free Cash' : 'Post-Fixed Cash';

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

  const activePool = useMemo(() => {
    if (metroScope === 'target12') return TARGET_12_DECISION_METROS;
    if (regionFilter === 'All') return ALL_DECISION_METROS;
    return ALL_DECISION_METROS.filter((m) => m.region === regionFilter);
  }, [metroScope, regionFilter]);

  const scored = useMemo(
    () =>
      scoreDecisionMetros({
        metros: activePool,
        mode: activeMode,
        filing: activeFiling,
        kids: activeKids,
        useNewBuyerTax,
        useSuburbSafety,
        includeNC: metroScope === 'target12' ? includeNC : true,
        includeEdu,
        includeAutoGasReg,
        includeMaintReserve,
        cashDisplayMode,
        weights: normWeights,
      }),
    [
      activePool,
      metroScope,
      activeMode,
      activeFiling,
      activeKids,
      useNewBuyerTax,
      useSuburbSafety,
      includeNC,
      includeEdu,
      includeAutoGasReg,
      includeMaintReserve,
      cashDisplayMode,
      normWeights,
    ]
  );

  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => scored.some((m) => m.id === id)),
    [selectedIds, scored]
  );

  const selectedFips = useMemo(
    () =>
      validSelectedIds
        .map((id) => ALL_DECISION_METROS.find((m) => m.id === id)?.geoFips)
        .filter((f): f is string => Boolean(f)),
    [validSelectedIds]
  );

  // Sync live state to parent for Copy Share Link & auto-save to localStorage
  useEffect(() => {
    const snapshot: MatrixPersistState = {
      metroScope,
      regionFilter,
      activeMode,
      activeFiling,
      activeKids,
      useNewBuyerTax,
      useSuburbSafety,
      includeNC,
      includeEdu,
      includeAutoGasReg,
      includeMaintReserve,
      cashDisplayMode,
      weights: normWeights,
      selectedFips,
    };
    onShareStateChange?.(snapshot);
    if (isFirstPersistRef.current) {
      isFirstPersistRef.current = false;
      if (hadUrlParamsRef.current) return;
    }
    saveMatrixToStorage(snapshot);
  }, [
    metroScope,
    regionFilter,
    activeMode,
    activeFiling,
    activeKids,
    useNewBuyerTax,
    useSuburbSafety,
    includeNC,
    includeEdu,
    includeAutoGasReg,
    includeMaintReserve,
    cashDisplayMode,
    normWeights,
    selectedFips,
    onShareStateChange,
  ]);

  const handleSaveCurrentPreset = () => {
    const name = window.prompt('Save current weights as preset (short name):');
    const trimmed = name?.trim();
    if (!trimmed) return;
    const preset: SavedWeightPreset = {
      id: `custom_${Date.now()}`,
      name: trimmed.slice(0, 28),
      weights: { ...normWeights },
    };
    const next = [...customPresets, preset];
    setCustomPresets(next);
    saveCustomPresets(next);
  };

  const handleDeleteCustomPreset = (id: string) => {
    const next = customPresets.filter((p) => p.id !== id);
    setCustomPresets(next);
    saveCustomPresets(next);
  };

  const handleResetDefaults = () => {
    setMetroScope(DEFAULT_MATRIX_STATE.metroScope);
    setRegionFilter(DEFAULT_MATRIX_STATE.regionFilter);
    setActiveMode(DEFAULT_MATRIX_STATE.activeMode);
    setActiveFiling(DEFAULT_MATRIX_STATE.activeFiling);
    setActiveKids(DEFAULT_MATRIX_STATE.activeKids);
    setUseNewBuyerTax(DEFAULT_MATRIX_STATE.useNewBuyerTax);
    setUseSuburbSafety(DEFAULT_MATRIX_STATE.useSuburbSafety);
    setIncludeNC(DEFAULT_MATRIX_STATE.includeNC);
    setIncludeEdu(DEFAULT_MATRIX_STATE.includeEdu);
    setIncludeAutoGasReg(DEFAULT_MATRIX_STATE.includeAutoGasReg);
    setIncludeMaintReserve(DEFAULT_MATRIX_STATE.includeMaintReserve);
    setCashDisplayMode(DEFAULT_MATRIX_STATE.cashDisplayMode);
    setWeights({ ...DEFAULT_MATRIX_STATE.weights });
    setActivePreset('balanced');
    setSelectedIds([]);
  };

  const winner = scored[0];
  const dfwIdx = scored.findIndex((m) => m.id === 'dfw');
  const dfw = dfwIdx !== -1 ? scored[dfwIdx] : undefined;
  const topNc = scored.find((m) => m.st === 'NC');
  const topCa = scored.find((m) => m.st === 'CA');
  const sd = scored.find((m) => m.id === 'sd');
  const sahmTag =
    activeKids > 0 && activeMode === 'swe' && activeFiling === 'mfj' ? ' · SAHM $0' : '';

  const visible = showAll ? scored : scored.slice(0, 5);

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
      {/* Decision Matrix Header Subtitle + Target 12 / All 40 Segmented Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div
          className="inline-flex w-full sm:w-auto bg-slate-200/80 p-0.5 rounded-full border border-slate-300/90 gap-0.5"
          role="group"
          aria-label="Metro scope"
        >
          {(
            [
              ['target12', 'Target 12 (CA / TX / NC)'],
              ['all40', 'All 40 U.S. Metros'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                setMetroScope(val);
                if (val === 'target12') {
                  setRegionFilter('All');
                }
              }}
              className={`flex-1 sm:flex-none px-3 py-1.5 rounded-full text-xs text-center transition cursor-pointer ${metroScope === val
                  ? 'bg-white text-blue-600 font-semibold shadow-sm'
                  : 'text-slate-600 font-medium hover:text-slate-900'
                }`}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500 text-center sm:text-right">
          {metroScope === 'target12' ? '12' : '40'} U.S. Census MSAs · Oct 2026 Realtor.com $/SqFt · Fixed 7-pillar anchors
        </p>
      </div>

      {/* Region Filter Pills (All 40 mode only) */}
      {metroScope === 'all40' && (
        <div
          className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5"
          role="group"
          aria-label="Region filter"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
            Region:
          </span>
          {REGION_FILTERS.map((reg) => {
            const count =
              reg === 'All'
                ? ALL_DECISION_METROS.length
                : ALL_DECISION_METROS.filter((m) => m.region === reg).length;
            return (
              <button
                key={reg}
                type="button"
                onClick={() => setRegionFilter(reg)}
                className={`px-2.5 py-1 rounded-full text-xs border transition cursor-pointer ${regionFilter === reg
                    ? 'bg-blue-600 border-blue-600 text-white font-semibold shadow-sm'
                    : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
                  }`}
              >
                {reg} ({count})
              </button>
            );
          })}
        </div>
      )}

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
              className={`px-2 sm:px-3 py-2 sm:py-1.5 rounded-full text-[11px] sm:text-xs text-center transition cursor-pointer ${activeMode === val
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
                className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-full text-xs text-center transition cursor-pointer ${activeFiling === val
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
            {([false, true] as const).map((isAll) => (
              <button
                key={isAll ? 'all' : 'top5'}
                type="button"
                onClick={() => setShowAll(isAll)}
                className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-full text-xs text-center transition cursor-pointer ${showAll === isAll
                    ? 'bg-white text-blue-600 font-semibold shadow-sm'
                    : 'text-slate-600 font-medium hover:text-slate-900'
                  }`}
              >
                {isAll ? `All ${scored.length}` : 'Top 5'}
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
              className={`px-2 sm:px-3 py-2 sm:py-1.5 rounded-full text-xs text-center transition cursor-pointer ${activeKids === k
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
            className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${activePreset === preset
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
          className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${useNewBuyerTax
              ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
              : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
            }`}
        >
          New-Buyer Prop Tax (2026)
        </button>

        <button
          type="button"
          onClick={() => setUseSuburbSafety((v) => !v)}
          className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${useSuburbSafety
              ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
              : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
            }`}
        >
          Flagship Suburbs Safety ({metroScope === 'target12' ? 'All 12' : 'All 40'})
        </button>

        {metroScope === 'target12' && (
          <button
            type="button"
            onClick={() => setIncludeNC((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${includeNC
                ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
                : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
              }`}
          >
            Include NC (Raleigh &amp; Charlotte)
          </button>
        )}

        <button
          type="button"
          onClick={handleToggleEdu}
          className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${includeEdu
              ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
              : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
            }`}
        >
          Include Education (Abs 0–100)
        </button>

        <button
          type="button"
          onClick={() => setIncludeAutoGasReg((v) => !v)}
          className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${includeAutoGasReg
              ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
              : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
            }`}
        >
          Auto, Gas &amp; Reg ({activeMode === 'dual' ? '2 cars' : '1 car'})
        </button>

        <button
          type="button"
          onClick={() => setIncludeMaintReserve((v) => !v)}
          className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${includeMaintReserve
              ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
              : 'bg-white border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
            }`}
        >
          1% Maint Reserve (Structure)
        </button>
      </div>

      {/* Cash Display Mode Toggle + MIT Essentials Helper Note */}
      <div className="bg-white border border-slate-200 rounded-2xl px-3.5 py-2.5 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
        <div
          className="grid grid-cols-2 w-full md:w-auto md:inline-flex bg-slate-100 p-0.5 rounded-full border border-slate-300/80 gap-0.5 shrink-0"
          role="group"
          aria-label="Cash display mode"
        >
          {(
            [
              ['true_free', 'True Free Cash'],
              ['post_fixed', 'Post-Fixed Cash'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setCashDisplayMode(mode)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${cashDisplayMode === mode
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-[11.5px] text-slate-600 leading-snug text-center md:text-right">
          {cashDisplayMode === 'true_free' ? (
            <>
              <span className="font-semibold text-slate-800">True Free Cash</span> deducts the Feb
              2026 MIT Essentials Floor <em>after</em> RPP deflation (groceries, healthcare,
              internet/phone &amp; misc essentials are already included — do not subtract health
              insurance separately). Status badges evaluate True Free Cash (Priced Out &lt; −$15k,
              Cash-Negative −$15k to &lt; $0, Thin Buffer $0 to &lt; $10k, Healthy Margin ≥ $10k).
            </>
          ) : (
            <>
              <span className="font-semibold text-slate-800">Post-Fixed Cash</span> shows real cash
              after Taxes, Housing (PITI + 1% Maint), Utilities, Auto/Gas/Reg &amp; Daycare, before
              MIT essentials. Status badges still evaluate{' '}
              <span className="font-semibold text-slate-800">True Free Cash</span> (post-MIT
              floor).
            </>
          )}
        </p>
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
                ? `${fmtUSD.format(dfw.displayCash)} · Ed ${dfw.eduNorm.toFixed(0)}`
                : `${fmtUSD.format(dfw.displayCash)} · ${(dfw.jobs / 1000).toFixed(1)}k SWE`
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
                : `${topNc.total.toFixed(1)} · ${fmtUSD.format(topNc.displayCash)}`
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

      {/* Coupled Weight Slider Control Deck */}
      <div className="p-3.5 sm:p-4 bg-white border border-slate-300/90 rounded-2xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Weight presets">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-0.5">
              Presets:
            </span>
            {BUILTIN_SLIDER_PRESETS.map((p) => {
              const isActive = weightsMatch(normWeights, normalizeWeights(p.weights, includeEdu));
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActivePreset(null);
                    if (p.id === 'family' && !includeEdu) setIncludeEdu(true);
                    setWeights({ ...p.weights });
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11.5px] border transition cursor-pointer ${
                    isActive
                      ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
                      : 'bg-slate-50 border-slate-300 text-slate-600 font-medium hover:border-blue-500 hover:text-slate-900'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}

            {customPresets.map((p) => {
              const isActive = weightsMatch(normWeights, normalizeWeights(p.weights, includeEdu));
              return (
                <span
                  key={p.id}
                  className={`inline-flex items-center rounded-full text-[11.5px] border transition ${
                    isActive
                      ? 'bg-violet-50 border-violet-500 text-violet-700 font-semibold'
                      : 'bg-slate-50 border-slate-300 text-slate-700 font-medium'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActivePreset(null);
                      setWeights({ ...p.weights });
                    }}
                    className="pl-2.5 pr-1 py-1 cursor-pointer hover:text-violet-800"
                  >
                    {p.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomPreset(p.id)}
                    aria-label={`Delete preset ${p.name}`}
                    className="pr-2 pl-0.5 py-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSaveCurrentPreset}
              className="px-2.5 py-1 rounded-full text-[11.5px] font-semibold border border-blue-300 bg-blue-50/70 text-blue-700 hover:bg-blue-100 transition cursor-pointer whitespace-nowrap"
            >
              + Save Current Weights
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-2.5 py-1 rounded-full text-[11.5px] font-medium border border-slate-300 bg-white text-slate-600 hover:text-slate-900 hover:border-slate-400 transition cursor-pointer whitespace-nowrap"
            >
              Reset Defaults
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-2.5">
          {SLIDER_META.filter((s) => includeEdu || s.key !== 'edu').map(({ key, label }) => {
            const val = normWeights[key];
            return (
              <div key={key} className="flex flex-col gap-0.5">
                <label
                  htmlFor={`w-${key}`}
                  className="text-[11.5px] font-semibold text-slate-800 select-none"
                >
                  {label}
                </label>
                <div className="flex items-center gap-2">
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
                  <div className="min-w-[34px] text-right text-xs font-bold tabular-nums text-blue-600 select-none">
                    {Math.round(val)}%
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Leaderboard Board Stage */}
      <div
        className="bg-white border border-slate-300/90 rounded-2xl p-4"
        style={{ overflowAnchor: 'none' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-slate-600">
            {activeKeys.map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: PILLAR_COLORS[k] }}
                />
                {k === 'edu'
                  ? 'Education (0–100)'
                  : k === 'money'
                    ? 'Post-Fixed Cash'
                    : PILLAR_LABELS[k]}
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
            const activeDrawerTab = expandedDrawer?.id === m.id ? expandedDrawer.tab : null;
            const wf = m.waterfall;
            const fmtMo = (v: number) => fmtUSD.format(v / 12);
            const fmtNeg = (v: number) => (v === 0 ? '$0' : `−${fmtUSD.format(Math.abs(v))}`);
            const fmtNegMo = (v: number) =>
              v === 0 ? '$0' : `−${fmtUSD.format(Math.abs(v) / 12)}`;

            const rawPillarScores: Record<PillarKey, number> = {
              money: m.moneyScore,
              home: m.home,
              weather: m.weather,
              safety: m.safetyUsed,
              foodmpc: m.foodmpc,
              career: m.career,
              edu: m.eduNorm,
            };

            const toggleDrawer = (tab: 'cash' | 'score') => {
              setExpandedDrawer((prev) =>
                prev && prev.id === m.id && prev.tab === tab ? null : { id: m.id, tab }
              );
            };

            return (
              <div
                key={m.id}
                className={`rounded-xl sm:rounded-lg border transition ${isSel
                    ? 'bg-blue-50/80 border-blue-400/70'
                    : 'border-slate-100 sm:border-transparent hover:bg-slate-100/70'
                  }`}
              >
                <div
                  onClick={() => handleSelectMetro(m.id)}
                  className="flex flex-col gap-1.5 sm:grid sm:grid-cols-[28px_248px_1fr_50px] sm:gap-2.5 sm:items-center px-2.5 py-2 sm:px-2 sm:py-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 sm:contents">
                    <div className="flex items-center gap-2 sm:contents">
                      <div
                        className={`text-xs text-center tabular-nums min-w-[24px] ${idx === 0 ? 'text-blue-600 font-bold' : 'text-slate-500 font-medium'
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
                              title="True Free Cash (post-MIT floor) is below -$15,000/yr"
                              className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-300"
                            >
                              Priced Out
                            </span>
                          )}
                          {m.warningTier === 'cash_negative' && (
                            <span
                              title="True Free Cash (post-MIT floor) is between -$15,000 and $0/yr"
                              className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-700 border border-orange-300"
                            >
                              Cash-Negative
                            </span>
                          )}
                          {m.warningTier === 'thin_buffer' && (
                            <span
                              title="True Free Cash (post-MIT floor) is between $0 and $10,000/yr"
                              className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-yellow-100 text-yellow-800 border border-yellow-300"
                            >
                              Thin Buffer
                            </span>
                          )}
                          {m.warningTier === null && (
                            <span
                              title="True Free Cash (post-MIT floor) is $10,000/yr or higher"
                              className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300"
                            >
                              Healthy Margin
                            </span>
                          )}
                          {isSel && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-600 text-white">
                              {selPos === 0 ? 'A' : 'B'}
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-slate-400 leading-tight">
                          {m.subLabel}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>
                            <span className="font-semibold text-slate-700">
                              {fmtUSD.format(m.displayCash)}
                            </span>
                            {includeEdu
                              ? ` · Ed ${m.eduNorm.toFixed(0)}`
                              : ` · ${(m.jobs / 1000).toFixed(1)}k SWE`}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleDrawer('score');
                            }}
                            className={`text-[10.5px] font-semibold hover:underline cursor-pointer ${activeDrawerTab === 'score' ? 'text-blue-800 underline' : 'text-blue-600'
                              }`}
                            aria-expanded={activeDrawerTab === 'score'}
                          >
                            {activeDrawerTab === 'score' ? 'Score ▲' : 'Score Breakdown ▼'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleDrawer('cash');
                            }}
                            className={`text-[10.5px] font-semibold hover:underline cursor-pointer ${activeDrawerTab === 'cash' ? 'text-blue-800 underline' : 'text-blue-600'
                              }`}
                            aria-expanded={activeDrawerTab === 'cash'}
                          >
                            {activeDrawerTab === 'cash' ? 'Cash-Flow ▲' : 'Cash-Flow ▼'}
                          </button>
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
                          title={`${k === 'money' ? 'Post-Fixed Cash' : PILLAR_LABELS[k]}: +${m.parts[k].toFixed(1)} pts`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Expandable 1-Click Score Breakdown Drawer */}
                {activeDrawerTab === 'score' && (
                  <div
                    className="px-3 pb-3 pt-2 border-t border-slate-200/80 bg-slate-50/80 rounded-b-xl sm:rounded-b-lg"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        {m.name} — Weighted Score Breakdown
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {includeEdu ? '7 Active Pillars' : '6 Active Pillars (Edu off)'} · Total
                        Weight 100%
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs tabular-nums">
                        <thead>
                          <tr className="border-b border-slate-200 text-[10.5px] uppercase text-slate-500">
                            <th className="py-1 text-left font-semibold">Pillar</th>
                            <th className="py-1 text-right font-semibold">Pillar Score (0–100)</th>
                            <th className="py-1 text-right font-semibold">Active Weight (%)</th>
                            <th className="py-1 text-right font-semibold">Weighted Points</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/60">
                          {activeKeys.map((k) => (
                            <tr key={k}>
                              <td className="py-1 text-slate-800 font-medium">
                                <span
                                  className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle"
                                  style={{ backgroundColor: PILLAR_COLORS[k] }}
                                />
                                {k === 'money' ? 'Post-Fixed Cash (Money)' : PILLAR_LABELS[k]}
                              </td>
                              <td className="py-1 text-right text-slate-700">
                                {rawPillarScores[k].toFixed(1)}
                              </td>
                              <td className="py-1 text-right text-slate-600">
                                {normWeights[k].toFixed(1)}%
                              </td>
                              <td className="py-1 text-right font-semibold text-slate-900">
                                {m.parts[k].toFixed(1)}
                              </td>
                            </tr>
                          ))}
                          <tr className="bg-blue-50 font-extrabold text-blue-950">
                            <td className="py-1.5 px-1 rounded-l">Total Score</td>
                            <td className="py-1.5 text-right">—</td>
                            <td className="py-1.5 text-right">100.0%</td>
                            <td className="py-1.5 pr-1 text-right rounded-r">
                              {m.total.toFixed(1)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Expandable 1-Click Cash-Flow Breakdown Waterfall */}
                {activeDrawerTab === 'cash' && (
                  <div
                    className="px-3 pb-3 pt-2 border-t border-slate-200/80 bg-slate-50/80 rounded-b-xl sm:rounded-b-lg"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        {m.name} — Cash-Flow Breakdown ({cashModeLabel})
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Non-Housing RPP: {m.nonHRPP.toFixed(2)} · Structure Share:{' '}
                        {Math.round(m.structureShare * 100)}%
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs tabular-nums">
                        <thead>
                          <tr className="border-b border-slate-200 text-[10.5px] uppercase text-slate-500">
                            <th className="py-1 text-left font-semibold">Line Item</th>
                            <th className="py-1 text-right font-semibold">Annual</th>
                            <th className="py-1 text-right font-semibold">Monthly</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/60">
                          <tr>
                            <td className="py-1 font-semibold text-slate-900">Gross Income</td>
                            <td className="py-1 text-right font-semibold text-slate-900">
                              {fmtUSD.format(wf.grossIncome)}
                            </td>
                            <td className="py-1 text-right text-slate-700">
                              {fmtMo(wf.grossIncome)}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-1 text-slate-600 pl-2">Taxes — Fed + FICA</td>
                            <td className="py-1 text-right text-rose-700">
                              {fmtNeg(wf.fedFicaTax)}
                            </td>
                            <td className="py-1 text-right text-rose-700">
                              {fmtNegMo(wf.fedFicaTax)}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-1 text-slate-600 pl-2">Taxes — State + Local</td>
                            <td className="py-1 text-right text-rose-700">
                              {fmtNeg(wf.stateLocTax)}
                            </td>
                            <td className="py-1 text-right text-rose-700">
                              {fmtNegMo(wf.stateLocTax)}
                            </td>
                          </tr>
                          <tr className="bg-white/70 font-semibold">
                            <td className="py-1 text-slate-900">Take-Home Pay</td>
                            <td className="py-1 text-right text-slate-900">
                              {fmtUSD.format(wf.takeHome)}
                            </td>
                            <td className="py-1 text-right text-slate-800">
                              {fmtMo(wf.takeHome)}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-1 text-slate-600 pl-2">
                              Housing — PITI ({fmtUSD.format(m.piti)}/mo)
                            </td>
                            <td className="py-1 text-right text-slate-800">
                              {fmtNeg(wf.pitiAnnual)}
                            </td>
                            <td className="py-1 text-right text-slate-700">
                              {fmtNegMo(wf.pitiAnnual)}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-1 text-slate-600 pl-2">
                              Housing — 1% Maint Reserve (Structure)
                            </td>
                            <td className="py-1 text-right text-slate-800">
                              {fmtNeg(wf.maintAnnual)}
                            </td>
                            <td className="py-1 text-right text-slate-700">
                              {fmtNegMo(wf.maintAnnual)}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-1 text-slate-600 pl-2">Utilities (BEA RPP_U)</td>
                            <td className="py-1 text-right text-slate-800">
                              {fmtNeg(wf.utilitiesAnnual)}
                            </td>
                            <td className="py-1 text-right text-slate-700">
                              {fmtNegMo(wf.utilitiesAnnual)}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-1 text-slate-600 pl-2">
                              Auto, Gas &amp; Reg ({activeMode === 'dual' ? '2 cars' : '1 car'} ·
                              reg {fmtUSD.format(m.annualRegFee)}/car)
                            </td>
                            <td className="py-1 text-right text-slate-800">
                              {fmtNeg(wf.autoGasRegAnnual)}
                            </td>
                            <td className="py-1 text-right text-slate-700">
                              {fmtNegMo(wf.autoGasRegAnnual)}
                            </td>
                          </tr>
                          {wf.daycareAnnual > 0 && (
                            <tr>
                              <td className="py-1 text-slate-600 pl-2">Daycare ({m.dc.label})</td>
                              <td className="py-1 text-right text-slate-800">
                                {fmtNeg(wf.daycareAnnual)}
                              </td>
                              <td className="py-1 text-right text-slate-700">
                                {fmtNegMo(wf.daycareAnnual)}
                              </td>
                            </tr>
                          )}
                          <tr className="bg-white/70">
                            <td className="py-1 text-slate-700 font-medium">
                              Non-Housing RPP Adj (÷ {(m.nonHRPP / 100).toFixed(3)})
                            </td>
                            <td className="py-1 text-right text-slate-700 font-medium">
                              {fmtSignedUSD(wf.rppAdj)}
                            </td>
                            <td className="py-1 text-right text-slate-600">
                              {fmtSignedUSD(wf.rppAdj / 12)}
                            </td>
                          </tr>
                          {cashDisplayMode === 'true_free' && (
                            <tr>
                              <td className="py-1 text-amber-800 pl-2">
                                MIT Essentials Floor (Feb 2026)
                              </td>
                              <td className="py-1 text-right text-amber-800">
                                {fmtNeg(wf.mitEssentials)}
                              </td>
                              <td className="py-1 text-right text-amber-800">
                                {fmtNegMo(wf.mitEssentials)}
                              </td>
                            </tr>
                          )}
                          <tr className="bg-blue-50 font-extrabold text-blue-950">
                            <td className="py-1.5 px-1 rounded-l">
                              Final Cash ({cashModeLabel})
                            </td>
                            <td className="py-1.5 text-right">{fmtUSD.format(wf.finalCash)}</td>
                            <td className="py-1.5 pr-1 text-right rounded-r">
                              {fmtMo(wf.finalCash)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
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
                      `${cashModeLabel} / yr`,
                      fmtUSD.format(cmpA.displayCash),
                      fmtUSD.format(cmpB.displayCash),
                      fmtSignedUSD(cmpA.displayCash - cmpB.displayCash),
                      deltaClass(cmpA.displayCash - cmpB.displayCash, true),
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

          <div className="mt-3 pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                What Drives the Score Gap (Δ Pts: {cmpA.name} − {cmpB.name})
              </h4>
              <span className={`text-xs font-bold tabular-nums ${deltaClass(cmpA.total - cmpB.total, true)}`}>
                Net {cmpA.total - cmpB.total >= 0 ? '+' : '−'}
                {Math.abs(cmpA.total - cmpB.total).toFixed(1)} pts
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 text-[10.5px] uppercase text-slate-500">
                    <th className="py-1 text-left font-semibold">Pillar</th>
                    <th className="py-1 text-right font-semibold">A Pts</th>
                    <th className="py-1 text-right font-semibold">B Pts</th>
                    <th className="py-1 text-right font-semibold">Δ Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...activeKeys]
                    .map((k) => ({
                      key: k,
                      aPts: cmpA.parts[k],
                      bPts: cmpB.parts[k],
                      delta: cmpA.parts[k] - cmpB.parts[k],
                    }))
                    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))
                    .map(({ key, aPts, bPts, delta }) => (
                      <tr key={key}>
                        <td className="py-1 text-slate-800 font-medium">
                          <span
                            className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle"
                            style={{ backgroundColor: PILLAR_COLORS[key] }}
                          />
                          {key === 'money' ? 'Post-Fixed Cash (Money)' : PILLAR_LABELS[key]}
                        </td>
                        <td className="py-1 text-right text-slate-600">{aPts.toFixed(1)}</td>
                        <td className="py-1 text-right text-slate-600">{bPts.toFixed(1)}</td>
                        <td className={`py-1 text-right ${deltaClass(delta, true)}`}>
                          {delta >= 0 ? '+' : '−'}
                          {Math.abs(delta).toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  <tr className="bg-slate-50 font-bold text-slate-900">
                    <td className="py-1.5">Total Weighted Score</td>
                    <td className="py-1.5 text-right">{cmpA.total.toFixed(1)}</td>
                    <td className="py-1.5 text-right">{cmpB.total.toFixed(1)}</td>
                    <td className={`py-1.5 text-right ${deltaClass(cmpA.total - cmpB.total, true)}`}>
                      {cmpA.total - cmpB.total >= 0 ? '+' : '−'}
                      {Math.abs(cmpA.total - cmpB.total).toFixed(1)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

import { ALL_PILLAR_KEYS, PRESETS } from './calculator';
import type {
  CareerMode,
  CashDisplayMode,
  FilingStatus,
  KidsCount,
  MetroScope,
  PillarKey,
  RegionFilter,
  WeightMap,
} from './types';

export type AppTab = 'matrix' | 'map' | 'stress';

export interface SavedWeightPreset {
  id: string;
  name: string;
  weights: WeightMap;
}

export interface MatrixPersistState {
  metroScope: MetroScope;
  regionFilter: RegionFilter;
  activeMode: CareerMode;
  activeFiling: FilingStatus;
  activeKids: KidsCount;
  useNewBuyerTax: boolean;
  useSuburbSafety: boolean;
  includeNC: boolean;
  includeEdu: boolean;
  includeAutoGasReg: boolean;
  includeMaintReserve: boolean;
  cashDisplayMode: CashDisplayMode;
  weights: WeightMap;
  selectedFips: string[];
}

export interface StressShareState {
  metroFips: string;
  homePrice: number;
  downPaymentPct: number; // 0.05..0.50
  mortgageRate: number;   // 0.02..0.12
  monthlyHoa: number;
  mudPidRatePct: number;
}

export interface SharePayload {
  tab: AppTab;
  matrix: MatrixPersistState;
  stress: StressShareState;
}

export const MATRIX_STORAGE_KEY = 'metro_toolkit_matrix_state_v1';
export const PRESETS_STORAGE_KEY = 'metro_toolkit_saved_presets_v1';

export const DEFAULT_MATRIX_STATE: MatrixPersistState = {
  metroScope: 'target12',
  regionFilter: 'All',
  activeMode: 'dual',
  activeFiling: 'mfj',
  activeKids: 0,
  useNewBuyerTax: true,
  useSuburbSafety: false,
  includeNC: true,
  includeEdu: true,
  includeAutoGasReg: true,
  includeMaintReserve: true,
  cashDisplayMode: 'true_free',
  weights: { ...PRESETS.balanced },
  selectedFips: [],
};

export const BUILTIN_SLIDER_PRESETS: Array<{ id: string; label: string; weights: WeightMap }> = [
  { id: 'balanced', label: 'Balanced', weights: { ...PRESETS.balanced } },
  { id: 'money', label: 'Max Wealth', weights: { ...PRESETS.money } },
  { id: 'family', label: 'Family & Schools', weights: { ...PRESETS.family } },
  {
    id: 'lifestyle',
    label: 'Lifestyle & Climate',
    weights: { money: 20, home: 10, weather: 25, safety: 10, foodmpc: 20, career: 5, edu: 10 },
  },
];

const VALID_TABS: readonly AppTab[] = ['matrix', 'map', 'stress'];
const VALID_REGIONS: readonly RegionFilter[] = ['All', 'West', 'South', 'Midwest', 'Northeast'];
const VALID_MODES: readonly CareerMode[] = ['dual', 'swe', 'hh'];
const VALID_FILINGS: readonly FilingStatus[] = ['mfj', 'single'];

function parseWeightVector(raw: string | null): WeightMap | null {
  if (!raw) return null;
  const parts = raw.split(',').map((s) => Number(s.trim()));
  if (parts.length !== ALL_PILLAR_KEYS.length) return null;
  if (parts.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) return null;
  const sum = parts.reduce((a, b) => a + b, 0);
  if (sum <= 0) return null;
  const out = {} as WeightMap;
  ALL_PILLAR_KEYS.forEach((k, i) => {
    out[k] = parts[i];
  });
  return out;
}

export function serializeWeightVector(weights: WeightMap): string {
  return ALL_PILLAR_KEYS.map((k) => Math.round(weights[k] * 10) / 10).join(',');
}

function isValidWeightMap(obj: unknown): obj is WeightMap {
  if (!obj || typeof obj !== 'object') return false;
  const rec = obj as Record<string, unknown>;
  return ALL_PILLAR_KEYS.every((k) => typeof rec[k] === 'number' && Number.isFinite(rec[k]) && (rec[k] as number) >= 0);
}

export function parseTabFromSearch(search: string): AppTab | null {
  const params = new URLSearchParams(search);
  const raw = params.get('tab');
  if (raw && (VALID_TABS as readonly string[]).includes(raw)) return raw as AppTab;
  if (raw === 'dfw') return 'map';
  return null;
}

export function hasMatrixUrlParams(search: string): boolean {
  const params = new URLSearchParams(search);
  return ['view', 'region', 'w', 'edu', 'safety', 'cashMode', 'mode', 'kids', 'compare'].some((k) =>
    params.has(k)
  );
}

export function parseMatrixFromUrl(search: string): Partial<MatrixPersistState> {
  const params = new URLSearchParams(search);
  const patch: Partial<MatrixPersistState> = {};

  const view = params.get('view');
  if (view === 'target12' || view === 'all40') patch.metroScope = view;

  const region = params.get('region');
  if (region && (VALID_REGIONS as readonly string[]).includes(region)) {
    patch.regionFilter = region as RegionFilter;
  }

  const w = parseWeightVector(params.get('w'));
  if (w) patch.weights = w;

  const edu = params.get('edu');
  if (edu === '1' || edu === 'true') patch.includeEdu = true;
  else if (edu === '0' || edu === 'false') patch.includeEdu = false;

  const safety = params.get('safety');
  if (safety === 'suburb') patch.useSuburbSafety = true;
  else if (safety === 'city') patch.useSuburbSafety = false;

  const cashMode = params.get('cashMode');
  if (cashMode === 'true_free' || cashMode === 'post_fixed') {
    patch.cashDisplayMode = cashMode;
  }

  const mode = params.get('mode');
  if (mode) {
    const [mPart, fPart] = mode.split('_');
    if (mPart && (VALID_MODES as readonly string[]).includes(mPart)) {
      patch.activeMode = mPart as CareerMode;
    }
    if (fPart && (VALID_FILINGS as readonly string[]).includes(fPart)) {
      patch.activeFiling = fPart as FilingStatus;
    }
  }

  const kidsRaw = params.get('kids');
  if (kidsRaw !== null) {
    const k = Number(kidsRaw);
    if (k === 0 || k === 1 || k === 2 || k === 3) patch.activeKids = k;
  }

  const compare = params.get('compare');
  if (compare) {
    const fips = compare
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{5}$/.test(s))
      .slice(0, 2);
    if (fips.length > 0) patch.selectedFips = fips;
  }

  return patch;
}

export function parseStressFromUrl(search: string): Partial<StressShareState> {
  const params = new URLSearchParams(search);
  const patch: Partial<StressShareState> = {};

  const metro = params.get('metro');
  if (metro && /^\d{5}$/.test(metro.trim())) {
    patch.metroFips = metro.trim();
  }

  const priceRaw = params.get('price');
  if (priceRaw !== null) {
    const p = Number(priceRaw);
    if (Number.isFinite(p) && p >= 50000 && p <= 5000000) {
      patch.homePrice = Math.round(p);
    }
  }

  const downRaw = params.get('down');
  if (downRaw !== null) {
    const d = Number(downRaw);
    if (Number.isFinite(d) && d > 0) {
      const pct = d > 1 ? d / 100 : d;
      if (pct >= 0.03 && pct <= 0.6) patch.downPaymentPct = Math.round(pct * 1000) / 1000;
    }
  }

  const rateRaw = params.get('rate');
  if (rateRaw !== null) {
    const r = Number(rateRaw);
    if (Number.isFinite(r) && r > 0) {
      const dec = r > 1 ? r / 100 : r;
      if (dec >= 0.02 && dec <= 0.12) patch.mortgageRate = Math.round(dec * 10000) / 10000;
    }
  }

  const hoaRaw = params.get('hoa');
  if (hoaRaw !== null) {
    const h = Number(hoaRaw);
    if (Number.isFinite(h) && h >= 0 && h <= 5000) patch.monthlyHoa = Math.round(h);
  }

  const extraRaw = params.get('extraTax');
  if (extraRaw !== null) {
    const e = Number(extraRaw);
    if (Number.isFinite(e) && e >= 0 && e <= 5) patch.mudPidRatePct = Math.round(e * 100) / 100;
  }

  return patch;
}

export function loadMatrixFromStorage(): Partial<MatrixPersistState> {
  try {
    const raw = window.localStorage.getItem(MATRIX_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};

    const out: Partial<MatrixPersistState> = {};
    if (parsed.metroScope === 'target12' || parsed.metroScope === 'all40') {
      out.metroScope = parsed.metroScope;
    }
    if (typeof parsed.regionFilter === 'string' && (VALID_REGIONS as readonly string[]).includes(parsed.regionFilter)) {
      out.regionFilter = parsed.regionFilter as RegionFilter;
    }
    if (typeof parsed.activeMode === 'string' && (VALID_MODES as readonly string[]).includes(parsed.activeMode)) {
      out.activeMode = parsed.activeMode as CareerMode;
    }
    if (typeof parsed.activeFiling === 'string' && (VALID_FILINGS as readonly string[]).includes(parsed.activeFiling)) {
      out.activeFiling = parsed.activeFiling as FilingStatus;
    }
    if (parsed.activeKids === 0 || parsed.activeKids === 1 || parsed.activeKids === 2 || parsed.activeKids === 3) {
      out.activeKids = parsed.activeKids;
    }
    for (const boolKey of [
      'useNewBuyerTax',
      'useSuburbSafety',
      'includeNC',
      'includeEdu',
      'includeAutoGasReg',
      'includeMaintReserve',
    ] as const) {
      if (typeof parsed[boolKey] === 'boolean') {
        out[boolKey] = parsed[boolKey];
      }
    }
    if (parsed.cashDisplayMode === 'true_free' || parsed.cashDisplayMode === 'post_fixed') {
      out.cashDisplayMode = parsed.cashDisplayMode;
    }
    if (isValidWeightMap(parsed.weights)) {
      out.weights = { ...parsed.weights };
    }
    if (Array.isArray(parsed.selectedFips)) {
      out.selectedFips = parsed.selectedFips
        .filter((x): x is string => typeof x === 'string' && /^\d{5}$/.test(x))
        .slice(0, 2);
    }
    return out;
  } catch {
    return {};
  }
}

export function saveMatrixToStorage(state: MatrixPersistState): void {
  try {
    window.localStorage.setItem(MATRIX_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private browsing failures
  }
}

export function loadSavedPresets(): SavedWeightPreset[] {
  try {
    const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedWeightPreset =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        item.name.trim().length > 0 &&
        isValidWeightMap(item.weights)
    );
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: SavedWeightPreset[]): void {
  try {
    window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage failures
  }
}

/** Hydrate Decision Matrix state with priority: URL query params -> localStorage -> defaults */
export function hydrateMatrixState(search: string): MatrixPersistState {
  const fromStorage = loadMatrixFromStorage();
  const fromUrl = parseMatrixFromUrl(search);
  return {
    ...DEFAULT_MATRIX_STATE,
    ...fromStorage,
    ...fromUrl,
    weights: {
      ...(fromUrl.weights ?? fromStorage.weights ?? DEFAULT_MATRIX_STATE.weights),
    },
    selectedFips: [...(fromUrl.selectedFips ?? fromStorage.selectedFips ?? [])],
  };
}

export function buildShareUrl(baseUrl: string, payload: SharePayload): string {
  const url = new URL(baseUrl);
  const params = new URLSearchParams();

  params.set('tab', payload.tab);

  const m = payload.matrix;
  params.set('view', m.metroScope);
  if (m.metroScope === 'all40' && m.regionFilter !== 'All') {
    params.set('region', m.regionFilter);
  }
  params.set('w', serializeWeightVector(m.weights));
  params.set('edu', m.includeEdu ? '1' : '0');
  params.set('safety', m.useSuburbSafety ? 'suburb' : 'city');
  params.set('cashMode', m.cashDisplayMode);
  params.set('mode', `${m.activeMode}_${m.activeFiling}`);
  params.set('kids', String(m.activeKids));
  if (m.selectedFips.length > 0) {
    params.set('compare', m.selectedFips.join(','));
  }

  const s = payload.stress;
  params.set('metro', s.metroFips);
  params.set('price', String(Math.round(s.homePrice)));
  params.set('down', String(Math.round(s.downPaymentPct * 1000) / 10));
  params.set('rate', String(Math.round(s.mortgageRate * 10000) / 100));
  if (s.monthlyHoa > 0) params.set('hoa', String(Math.round(s.monthlyHoa)));
  if (s.mudPidRatePct > 0) params.set('extraTax', String(Math.round(s.mudPidRatePct * 100) / 100));

  url.search = params.toString();
  return url.toString();
}

export function weightsMatch(a: WeightMap, b: WeightMap): boolean {
  return ALL_PILLAR_KEYS.every((k: PillarKey) => Math.abs(a[k] - b[k]) < 0.25);
}

import dfwTaxRaw from '@data/dfw_tax_rates_2026.json';
import type { DfwCityRaw, DfwTaxRatesDataset } from './types';

export const DFW_TAX_DATA = dfwTaxRaw as DfwTaxRatesDataset;

// UI-only label offset overrides to prevent pill overlap at default zoom
const UI_LABEL_OFFSETS: Record<string, [number, number]> = {
  grand_prairie: [24, 14],
  arlington: [-26, -6],
};

export const DFW_CITIES: DfwCityRaw[] = DFW_TAX_DATA.cities.map((c) =>
  UI_LABEL_OFFSETS[c.id] ? { ...c, labelOffset: UI_LABEL_OFFSETS[c.id] } : c
);

export type DfwMetricMode = 'effective' | 'nominal' | 'annual';
export type DfwCountyFilter = 'All' | 'Collin' | 'Denton' | 'Dallas' | 'Tarrant';
export type McKinneyZone = 'misd' | 'pisd';
export type DfwSortKey = 'name' | 'nominalRate' | 'effectiveRate' | 'annualTax';

export interface TaxUnitBreakdown {
  label: string;
  category: 'isd' | 'city' | 'county' | 'hospital' | 'college' | 'water';
  color: string;
  rate: number;
  taxable: number;
  tax: number;
  hsNote: string;
}

export interface ComputedDfwCity extends DfwCityRaw {
  units: TaxUnitBreakdown[];
  nominalRate: number;
  effectiveRate: number;
  annualTax: number;
  monthlyTax: number;
  rank: number;
}

export interface DfwCalcOptions {
  homePrice: number;
  applySchoolHomestead: boolean;
  applyLocalHomestead: boolean;
  mckinneyZone: McKinneyZone;
}

const SCHOOL_HS = DFW_TAX_DATA.metadata.texas_school_homestead_exemption;
const LOCAL_HS_MIN = DFW_TAX_DATA.metadata.local_pct_homestead_min_deduction;
const MCKINNEY_PISD_ZONE = DFW_TAX_DATA.metadata.special_zones.find(
  (z) => z.city_id === 'mckinney' && z.zone_id === 'pisd'
);

export const fmtCurrency = (n: number): string => '$' + Math.round(n).toLocaleString('en-US');
export const fmtRate = (r: number): string => r.toFixed(2) + '%';
export const fmtRateExact = (r: number): string => r.toFixed(4) + '%';
export const fmtShortK = (n: number): string => '$' + (n / 1000).toFixed(1) + 'k';

export function getEffectiveCityConfig(
  rawCity: DfwCityRaw,
  mckinneyZone: McKinneyZone
): DfwCityRaw {
  if (rawCity.id === 'mckinney' && mckinneyZone === 'pisd' && MCKINNEY_PISD_ZONE) {
    return {
      ...rawCity,
      isdName: MCKINNEY_PISD_ZONE.isdName,
      isdRate: MCKINNEY_PISD_ZONE.isdRate,
    };
  }
  return rawCity;
}

export function computeCityMetrics(
  rawCity: DfwCityRaw,
  opts: DfwCalcOptions
): Omit<ComputedDfwCity, 'rank'> {
  const c = getEffectiveCityConfig(rawCity, opts.mckinneyZone);
  const price = opts.homePrice;

  const pctTaxable = (pct: number): number => {
    if (!opts.applyLocalHomestead || pct <= 0) return price;
    const deduction = Math.max(LOCAL_HS_MIN, price * pct);
    return Math.max(0, price - deduction);
  };

  let isdTaxable = price;
  if (opts.applySchoolHomestead) {
    const isdPctDed = c.isdHsPct > 0 ? Math.max(LOCAL_HS_MIN, price * c.isdHsPct) : 0;
    isdTaxable = Math.max(0, price - isdPctDed - SCHOOL_HS);
  }

  const cityTaxable = pctTaxable(c.cityHsPct);
  const countyTaxable = pctTaxable(c.countyHsPct);
  const hospitalTaxable = pctTaxable(c.hospitalHsPct);
  const collegeTaxable = pctTaxable(c.collegeHsPct);
  const waterTaxable = price;

  const units: TaxUnitBreakdown[] = [
    {
      label: c.isdName,
      category: 'isd',
      color: '#2563eb',
      rate: c.isdRate,
      taxable: isdTaxable,
      tax: isdTaxable * (c.isdRate / 100),
      hsNote: opts.applySchoolHomestead
        ? c.isdHsPct > 0
          ? `${Math.round(c.isdHsPct * 100)}% + $140k`
          : '$140k HS'
        : 'None',
    },
    {
      label: 'City of ' + c.name,
      category: 'city',
      color: '#10b981',
      rate: c.cityRate,
      taxable: cityTaxable,
      tax: cityTaxable * (c.cityRate / 100),
      hsNote:
        opts.applyLocalHomestead && c.cityHsPct > 0
          ? `${+(c.cityHsPct * 100).toFixed(1)}% HS`
          : '0%',
    },
    {
      label: c.county + ' County',
      category: 'county',
      color: '#f59e0b',
      rate: c.countyRate,
      taxable: countyTaxable,
      tax: countyTaxable * (c.countyRate / 100),
      hsNote:
        opts.applyLocalHomestead && c.countyHsPct > 0
          ? `${+(c.countyHsPct * 100).toFixed(1)}% HS`
          : '0%',
    },
  ];

  if (c.hospitalRate > 0) {
    units.push({
      label: c.hospitalName,
      category: 'hospital',
      color: '#f43f5e',
      rate: c.hospitalRate,
      taxable: hospitalTaxable,
      tax: hospitalTaxable * (c.hospitalRate / 100),
      hsNote:
        opts.applyLocalHomestead && c.hospitalHsPct > 0
          ? `${+(c.hospitalHsPct * 100).toFixed(1)}% HS`
          : '0%',
    });
  }
  if (c.collegeRate > 0) {
    units.push({
      label: c.collegeName,
      category: 'college',
      color: '#8b5cf6',
      rate: c.collegeRate,
      taxable: collegeTaxable,
      tax: collegeTaxable * (c.collegeRate / 100),
      hsNote:
        opts.applyLocalHomestead && c.collegeHsPct > 0
          ? `${+(c.collegeHsPct * 100).toFixed(1)}% HS`
          : '0%',
    });
  }
  if (c.waterRate > 0) {
    units.push({
      label: c.waterName,
      category: 'water',
      color: '#a855f7',
      rate: c.waterRate,
      taxable: waterTaxable,
      tax: waterTaxable * (c.waterRate / 100),
      hsNote: '0%',
    });
  }

  const nominalRate = units.reduce((acc, u) => acc + u.rate, 0);
  const annualTax = units.reduce((acc, u) => acc + u.tax, 0);
  const monthlyTax = annualTax / 12;
  const effectiveRate = price > 0 ? (annualTax / price) * 100 : 0;

  return {
    ...c,
    units,
    nominalRate,
    effectiveRate,
    annualTax,
    monthlyTax,
  };
}

export function computeAllDfwCities(
  opts: DfwCalcOptions,
  metricMode: DfwMetricMode
): ComputedDfwCity[] {
  const computed = DFW_CITIES.map((c) => computeCityMetrics(c, opts));
  const rankKey = metricMode === 'nominal' ? 'nominalRate' : 'effectiveRate';
  const sorted = [...computed].sort((a, b) => a[rankKey] - b[rankKey]);
  const rankMap = new Map<string, number>();
  sorted.forEach((c, idx) => rankMap.set(c.id, idx + 1));
  return computed.map((c) => ({ ...c, rank: rankMap.get(c.id) ?? 1 }));
}

export function getColorForRate(rate: number, isNominal: boolean): string {
  if (isNominal) {
    if (rate <= 1.69) return '#059669';
    if (rate <= 1.86) return '#0d9488';
    if (rate <= 2.05) return '#d97706';
    if (rate <= 2.21) return '#ea580c';
    return '#e11d48';
  }
  if (rate <= 1.38) return '#059669';
  if (rate <= 1.54) return '#0d9488';
  if (rate <= 1.74) return '#d97706';
  if (rate <= 1.89) return '#ea580c';
  return '#e11d48';
}

export function getBadgeClasses(rate: number, isNominal: boolean): string {
  if (isNominal) {
    if (rate <= 1.69) return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (rate <= 1.86) return 'bg-teal-50 text-teal-800 border-teal-200';
    if (rate <= 2.05) return 'bg-amber-50 text-amber-800 border-amber-200';
    if (rate <= 2.21) return 'bg-orange-50 text-orange-800 border-orange-200';
    return 'bg-rose-50 text-rose-800 border-rose-200';
  }
  if (rate <= 1.38) return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (rate <= 1.54) return 'bg-teal-50 text-teal-800 border-teal-200';
  if (rate <= 1.74) return 'bg-amber-50 text-amber-800 border-amber-200';
  if (rate <= 1.89) return 'bg-orange-50 text-orange-800 border-orange-200';
  return 'bg-rose-50 text-rose-800 border-rose-200';
}

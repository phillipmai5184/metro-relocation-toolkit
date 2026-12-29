export type CareerMode = 'dual' | 'swe' | 'hh';
export type FilingStatus = 'mfj' | 'single';
export type KidsCount = 0 | 1 | 2 | 3;
export type CashDisplayMode = 'true_free' | 'post_fixed';

export type MetroScope = 'target12' | 'all40';

export type Region = 'West' | 'South' | 'Midwest' | 'Northeast';

export type RegionFilter = 'All' | Region;

export type PillarKey =
  | 'money'
  | 'home'
  | 'weather'
  | 'safety'
  | 'foodmpc'
  | 'career'
  | 'edu';

export type WeightMap = Record<PillarKey, number>;

export type PresetKey = 'balanced' | 'family' | 'money' | 'foodmpc' | 'career';

export type WarningTier = 'priced_out' | 'cash_negative' | 'thin_buffer' | null;

export interface ModelEngineRecord {
  engine_row: number;
  GeoFIPS: string;
  MSA: string;
  State: string;
  Pop2025: number;
  Inc_HH: number;
  Inc_SWE: number;
  Inc_Clin: number;
  Inc_Dual: number;
  HomePrice: number;
  PropTax: number;
  HomeInsRate: number;
  SalesTax: number;
  AutoIns: number;
  GasPrice: number;
  LocalTax: number;
  FICA_HH: number;
  FICA_SWE: number;
  FICA_Clin: number;
  FICA_Dual: number;
  StS_HH: number;
  StM_HH: number;
  StS_SWE: number;
  StM_SWE: number;
  StS_Clin: number;
  StM_Clin: number;
  StS_Dual: number;
  StM_Dual: number;
  RPP_All: number;
  RPP_H: number;
  RPP_U: number;
  RPP_G: number;
  RPP_O: number;
  T1_MonthlyPITI: number;
  T1_BuyerLeft: number;
  T2_NonHRPP: number;
  Daycare_1Kid: number;
  Daycare_2Kids: number;
  Daycare_3Kids: number;
  PropTax_StateAvg: number;
  PropTax_NewBuyer: number;
  Structure_Share: number;
  annualRegFee: number;
}

export interface Metros40Dataset {
  metadata: {
    version: string;
    metro_count: number;
  };
  benchmark: ModelEngineRecord;
  metros: ModelEngineRecord[];
}

export interface DecisionMatrixRow {
  matrix_row?: number | null;
  engine_row: number;
  metro_area: string;
  state: string;
  isTarget12: boolean;
  geoFips: string;
  region: Region;
  displayName?: string;
  subLabel?: string;
  live_real_leftover: number;
  median_price_per_sqft: number;
  pricePerSqFt?: number;
  camelot_climate_idx: number;
  climateIndex?: number;
  fbi_violent_crime_per_100k: number;
  violentCrimeCity?: number;
  wallethub_foodie_score: number;
  foodieScore?: number;
  census_new_permits_per_1k: number;
  newPermitsPer1k?: number;
  bls_swe_jobs: number;
  sweJobs?: number;
  bls_swe_location_quotient: number;
  sweLQ?: number;
  nicheDistrictName?: string;
  niche_district_rank: number;
  nicheDistrictRank?: number;
  district_hs_grad_rate: number;
  districtGradRate?: number;
  in_state_public_r1_unis: number;
  inStatePublicR1?: number;
  a_plus_suburb_median_home: number;
  aPlusSuburbMedianHome?: number;
  acs_pct_bachelors_plus: number;
  pctBachelors?: number;
  money_score: number;
  home_value_score: number;
  weather_score: number;
  safety_score: number;
  food_new_builds_score: number;
  bls_career_score: number;
  raw_edu_score: number;
  edu_score: number;
  weighted_score: number;
  sort_key: number;
  trade_off_note: string;
  flagship_suburb: string;
  flagshipSuburb?: string;
  suburb_fbi_crime_per_100k: number;
  violentCrimeSuburb?: number;
  in_state_flagship_tuition_fees?: number;
  notes?: string;
}

export interface DecisionMatrix12Dataset {
  metadata: {
    version: string;
    metro_count: number;
    target12_count?: number;
    price_per_sqft_source?: string;
    updated?: string;
    default_weights: Record<string, number>;
  };
  metros: DecisionMatrixRow[];
}

export interface DecisionMetroModel {
  id: string;
  engineRow: number;
  geoFips: string;
  isTarget12: boolean;
  region: Region;
  pricePerSqFt: number;
  name: string;
  subLabel: string;
  fullName: string;
  st: string;
  isd: string;
  suburbName: string;
  cityCrime: number;
  suburbCrime: number;
  clin: number;
  homePrice: number;
  pitiNB: number;
  pitiSA: number;
  propTaxNB: number;
  propTaxSA: number;
  nonHRPP: number;
  structureShare: number;
  annualRegFee: number;
  maintReserveAnnual: number;
  autoIns: number;
  gasPrice: number;
  daycare1: number;
  daycare2: number;
  daycare3: number;
  leftNB: Record<`${CareerMode}_${FilingStatus}`, number>;
  leftSA: Record<`${CareerMode}_${FilingStatus}`, number>;
  grossByMode: Record<CareerMode, number>;
  fedFicaByKey: Record<`${CareerMode}_${FilingStatus}`, number>;
  stateLocByKey: Record<`${CareerMode}_${FilingStatus}`, number>;
  takeHomeByKey: Record<`${CareerMode}_${FilingStatus}`, number>;
  utilitiesAnnual: number;
  autoGasAnnualByMode: Record<CareerMode, number>;
  autoGasRegAnnualByMode: Record<CareerMode, number>;
  fedFicaNBByKey: Record<`${CareerMode}_${FilingStatus}`, number>;
  stateLocNBByKey: Record<`${CareerMode}_${FilingStatus}`, number>;
  takeHomeNBByKey: Record<`${CareerMode}_${FilingStatus}`, number>;
  fedFicaSAByKey: Record<`${CareerMode}_${FilingStatus}`, number>;
  stateLocSAByKey: Record<`${CareerMode}_${FilingStatus}`, number>;
  takeHomeSAByKey: Record<`${CareerMode}_${FilingStatus}`, number>;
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
  inStatePublicR1: number;
  aplusPrice: number;
  pctBach: number;
  foodmpc: number;
  career: number;
  rawEdu: number;
  tradeOffNote: string;
}

export interface DaycareInfo {
  nom: number;
  real: number;
  label: string;
}

export interface CashFlowWaterfall {
  grossIncome: number;
  fedFicaTax: number;
  stateLocTax: number;
  takeHome: number;
  pitiAnnual: number;
  maintAnnual: number;
  housingAnnual: number;
  utilitiesAnnual: number;
  autoGasRegAnnual: number;
  daycareAnnual: number;
  nominalPostFixed: number;
  rppAdj: number;
  postFixedRealCash: number;
  mitEssentials: number;
  trueFreeCash: number;
  finalCash: number;
}

export interface ScoredMetro extends DecisionMetroModel {
  dc: DaycareInfo;
  piti: number;
  propTax: number;
  leftVal: number;
  postFixedRealCash: number;
  trueFreeCash: number;
  displayCash: number;
  moneyScore: number;
  eduNorm: number;
  safetyUsed: number;
  warningTier: WarningTier;
  mitFloor: number;
  waterfall: CashFlowWaterfall;
  parts: WeightMap;
  total: number;
}

export interface DfwCityRaw {
  id: string;
  name: string;
  county: 'Collin' | 'Denton' | 'Dallas' | 'Tarrant';
  isdName: string;
  lat: number;
  lng: number;
  labelOffset?: [number, number];
  cityRate: number;
  cityHsPct: number;
  isdRate: number;
  isdHsPct: number;
  countyRate: number;
  countyHsPct: number;
  hospitalRate: number;
  hospitalName: string;
  hospitalHsPct: number;
  collegeRate: number;
  collegeName: string;
  collegeHsPct: number;
  waterRate: number;
  waterName: string;
}

export interface DfwTaxRatesDataset {
  metadata: {
    version: string;
    tax_year: number;
    city_count: number;
    county_counts: Record<string, number>;
    texas_school_homestead_exemption: number;
    local_pct_homestead_min_deduction: number;
    default_home_price: number;
    special_zones: Array<{
      city_id: string;
      zone_id: string;
      isdName: string;
      isdRate: number;
    }>;
  };
  cities: DfwCityRaw[];
}

import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  DFW_CITIES,
  computeAllDfwCities,
  fmtCurrency,
  fmtRate,
  fmtRateExact,
  fmtShortK,
  getBadgeClasses,
  getColorForRate,
  type DfwCountyFilter,
  type DfwMetricMode,
  type DfwSortKey,
  type McKinneyZone,
} from '../lib/dfwTax';

const DEFAULT_CENTER: [number, number] = [32.95, -96.96];
const DEFAULT_ZOOM = 9.25;
const PRICE_PRESETS = [450000, 600000, 750000, 900000] as const;
const COUNTY_FILTERS: Array<{ county: DfwCountyFilter; label: string }> = [
  { county: 'All', label: 'All (23)' },
  { county: 'Collin', label: 'Collin (6)' },
  { county: 'Denton', label: 'Denton (4)' },
  { county: 'Dallas', label: 'Dallas (7)' },
  { county: 'Tarrant', label: 'Tarrant (6)' },
];

export default function DfwTaxMap() {
  const [homePrice, setHomePrice] = useState<number>(600000);
  const [applySchoolHomestead, setApplySchoolHomestead] = useState<boolean>(true);
  const [applyLocalHomestead, setApplyLocalHomestead] = useState<boolean>(true);
  const [metricMode, setMetricMode] = useState<DfwMetricMode>('effective');
  const [countyFilter, setCountyFilter] = useState<DfwCountyFilter>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<DfwSortKey>('effectiveRate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [selectedCityId, setSelectedCityId] = useState<string>('frisco');
  const [compareCityId, setCompareCityId] = useState<string>('mesquite');
  const [mckinneyZone, setMckinneyZone] = useState<McKinneyZone>('misd');
  const [basemap, setBasemap] = useState<'gray' | 'street'>('gray');

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const layersRef = useRef<{
    grayBase: L.TileLayer;
    grayRef: L.TileLayer;
    street: L.TileLayer;
    allBounds: L.LatLngBounds;
  } | null>(null);

  const allComputed = useMemo(
    () =>
      computeAllDfwCities(
        { homePrice, applySchoolHomestead, applyLocalHomestead, mckinneyZone },
        metricMode
      ),
    [homePrice, applySchoolHomestead, applyLocalHomestead, mckinneyZone, metricMode]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allComputed.filter((c) => {
      if (countyFilter !== 'All' && c.county !== countyFilter) return false;
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.isdName.toLowerCase().includes(q) &&
        !c.county.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allComputed, countyFilter, searchQuery]);

  const sortedTableRows = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name) * dir;
      return (a[sortBy] - b[sortBy]) * dir;
    });
  }, [filtered, sortBy, sortDir]);

  const selectedCity =
    allComputed.find((c) => c.id === selectedCityId) ?? allComputed[0];
  const compareCity =
    allComputed.find((c) => c.id === compareCityId) ?? allComputed[0];

  const kpiList = filtered.length > 0 ? filtered : allComputed;
  const useNomKpi = metricMode === 'nominal';
  const sortedByMetric = [...kpiList].sort((a, b) =>
    useNomKpi ? a.nominalRate - b.nominalRate : a.effectiveRate - b.effectiveRate
  );
  const lowCity = sortedByMetric[0];
  const highCity = sortedByMetric[sortedByMetric.length - 1];
  const billSorted = [...kpiList].sort((a, b) => a.annualTax - b.annualTax);
  const billSpread = billSorted[billSorted.length - 1].annualTax - billSorted[0].annualTax;

  const frisco = allComputed.find((c) => c.id === 'frisco')!;
  const mesquite = allComputed.find((c) => c.id === 'mesquite')!;
  const benchDiff = mesquite.annualTax - frisco.annualTax;

  const isNominalColor =
    metricMode === 'nominal' || (!applySchoolHomestead && !applyLocalHomestead);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomSnap: 0.25,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    const allBounds = L.latLngBounds(DFW_CITIES.map((c) => [c.lat, c.lng] as [number, number]));

    const grayBase = L.tileLayer(
      'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
        maxZoom: 16,
      }
    );
    const grayRef = L.tileLayer(
      'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 16,
        pane: 'overlayPane',
      }
    );
    const street = L.tileLayer(
      'https://services.arcgisonline.com/arcgis/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 18,
      }
    );

    grayBase.addTo(map);
    grayRef.addTo(map);

    const markersLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    markersLayerRef.current = markersLayer;
    layersRef.current = { grayBase, grayRef, street, allBounds };

    map.fitBounds(allBounds, { padding: [36, 48], maxZoom: 10 });
    setTimeout(() => map.invalidateSize(), 60);

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      layersRef.current = null;
    };
  }, []);

  // Sync basemap
  useEffect(() => {
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;

    if (basemap === 'gray') {
      if (map.hasLayer(layers.street)) map.removeLayer(layers.street);
      if (!map.hasLayer(layers.grayBase)) layers.grayBase.addTo(map);
      if (!map.hasLayer(layers.grayRef)) layers.grayRef.addTo(map);
    } else {
      if (map.hasLayer(layers.grayBase)) map.removeLayer(layers.grayBase);
      if (map.hasLayer(layers.grayRef)) map.removeLayer(layers.grayRef);
      if (!map.hasLayer(layers.street)) layers.street.addTo(map);
    }
  }, [basemap]);

  // Sync markers whenever filtered cities, metricMode, or selection changes
  useEffect(() => {
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    filtered.forEach((c) => {
      const colorVal = isNominalColor ? c.nominalRate : c.effectiveRate;
      const bg = getColorForRate(colorVal, isNominalColor);

      const pillVal =
        metricMode === 'nominal'
          ? fmtRate(c.nominalRate)
          : metricMode === 'annual'
            ? fmtShortK(c.annualTax)
            : fmtRate(c.effectiveRate);

      const isSelected = c.id === selectedCityId;
      const isCompare = c.id === compareCityId && !isSelected;

      const iconHtml = `
        <div class="tax-pill ${isSelected ? 'selected' : ''} ${isCompare ? 'compare' : ''}" style="background:${bg};">
          <span class="city-lbl">${c.name}</span>
          <span class="val-lbl">${pillVal}</span>
        </div>
      `;

      const dx = c.labelOffset ? -c.labelOffset[0] : 0;
      const dy = c.labelOffset ? -c.labelOffset[1] : 0;

      const marker = L.marker([c.lat, c.lng], {
        icon: L.divIcon({
          className: 'tax-marker-wrap',
          html: iconHtml,
          iconSize: [0, 0],
          iconAnchor: [dx, dy],
        }),
        zIndexOffset: isSelected ? 1000 : isCompare ? 500 : 0,
      });

      marker.on('click', () => {
        setSelectedCityId(c.id);
        map.panTo([c.lat, c.lng], { animate: true, duration: 0.35 });
      });

      marker.addTo(markersLayer);
    });
  }, [filtered, isNominalColor, metricMode, selectedCityId, compareCityId]);

  const handleCountyClick = (county: DfwCountyFilter) => {
    setCountyFilter(county);
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;

    if (county !== 'All') {
      const matching = allComputed.filter((c) => c.county === county);
      if (matching.length > 0) {
        const bounds = L.latLngBounds(matching.map((c) => [c.lat, c.lng] as [number, number]));
        map.fitBounds(bounds.pad(0.28), { maxZoom: 11 });
      }
    } else {
      map.fitBounds(layers.allBounds, { padding: [36, 48], maxZoom: 10 });
    }
  };

  const handleSort = (key: DfwSortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir('asc');
    }
  };

  const handleRowClick = (id: string) => {
    setSelectedCityId(id);
    const found = DFW_CITIES.find((c) => c.id === id);
    if (found && mapRef.current) {
      mapRef.current.setView([found.lat, found.lng], Math.max(mapRef.current.getZoom(), 11), {
        animate: true,
      });
    }
  };

  const hsParts: string[] = [];
  if (selectedCity.cityHsPct > 0)
    hsParts.push(`${+(selectedCity.cityHsPct * 100).toFixed(1)}% City HS`);
  else hsParts.push('0% City HS');
  if (selectedCity.isdHsPct > 0)
    hsParts.push(`${Math.round(selectedCity.isdHsPct * 100)}% ISD HS`);
  if (selectedCity.countyHsPct > 0)
    hsParts.push(`${+(selectedCity.countyHsPct * 100).toFixed(1)}% County HS`);

  const diffAnnual = selectedCity.annualTax - compareCity.annualTax;
  const diffRate = selectedCity.effectiveRate - compareCity.effectiveRate;
  const absAnnual = Math.abs(diffAnnual);

  const sortedCompareOptions = useMemo(
    () => [...DFW_CITIES].sort((a, b) => a.name.localeCompare(b.name)),
    []
  );

  return (
    <div className="max-w-[1440px] mx-auto space-y-4">
      {/* Header & Top KPIs */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
                DFW 2026 Property Tax Rate Map
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                23 Cities · 4 Counties
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Adopted 2026 combined rates per $100 valuation across Collin, Denton, Dallas &amp;
              Tarrant counties — including Texas $140k school homestead &amp; local percentage
              exemptions.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
            <div className="bg-emerald-50 border border-emerald-200/80 rounded-xl px-3 py-2">
              <div className="text-[11px] font-medium text-emerald-800">Lowest (Filtered)</div>
              <div className="text-base font-extrabold text-emerald-900 tabular-nums">
                {useNomKpi ? fmtRate(lowCity.nominalRate) : fmtRate(lowCity.effectiveRate)}
              </div>
              <div className="text-[11px] text-emerald-700 truncate">
                {lowCity.name} ({fmtCurrency(lowCity.annualTax)}/yr)
              </div>
            </div>

            <div className="bg-rose-50 border border-rose-200/80 rounded-xl px-3 py-2">
              <div className="text-[11px] font-medium text-rose-800">Highest (Filtered)</div>
              <div className="text-base font-extrabold text-rose-900 tabular-nums">
                {useNomKpi ? fmtRate(highCity.nominalRate) : fmtRate(highCity.effectiveRate)}
              </div>
              <div className="text-[11px] text-rose-700 truncate">
                {highCity.name} ({fmtCurrency(highCity.annualTax)}/yr)
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <div className="text-[11px] font-medium text-slate-600">Annual Bill Spread</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">
                {fmtCurrency(billSpread)}/yr
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {fmtCurrency(billSpread / 12)}/mo at {fmtCurrency(homePrice)}
              </div>
            </div>

            <div className="bg-blue-50 border border-blue-200/80 rounded-xl px-3 py-2">
              <div className="text-[11px] font-medium text-blue-800">Frisco vs. Mesquite</div>
              <div className="text-base font-extrabold text-blue-900 tabular-nums">
                +{fmtCurrency(benchDiff)}/yr
              </div>
              <div className="text-[11px] text-blue-700 tabular-nums">
                Mesquite +{fmtCurrency(benchDiff / 12)}/mo vs Frisco
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Control Bar */}
        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Home Price Slider */}
          <div className="lg:col-span-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="price-slider" className="text-xs font-semibold text-slate-700">
                Assessed Home Value
              </label>
              <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                {fmtCurrency(homePrice)}
              </span>
            </div>
            <input
              id="price-slider"
              type="range"
              min={300000}
              max={1200000}
              step={25000}
              value={homePrice}
              onChange={(e) => setHomePrice(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg cursor-pointer accent-slate-900"
            />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
              <div className="grid grid-cols-4 sm:flex sm:flex-wrap gap-1.5 sm:gap-1 w-full sm:w-auto">
                {PRICE_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setHomePrice(p)}
                    className={`px-2 py-1.5 sm:py-0.5 text-[11px] font-semibold rounded-md border text-center transition cursor-pointer ${
                      homePrice === p
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    ${p / 1000}k
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-400 tabular-nums text-center sm:text-right">
                $300k–$1.2M
              </span>
            </div>
          </div>

          {/* Homestead Toggles */}
          <div className="lg:col-span-4 flex flex-wrap sm:flex-nowrap gap-2.5">
            <label className="flex-1 flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 cursor-pointer select-none transition">
              <input
                type="checkbox"
                checked={applySchoolHomestead}
                onChange={(e) => setApplySchoolHomestead(e.target.checked)}
                className="w-4 h-4 rounded accent-slate-900 cursor-pointer"
              />
              <div>
                <div className="text-xs font-bold text-slate-800">$140k School HS</div>
                <div className="text-[11px] text-slate-500">TX ISD exemption</div>
              </div>
            </label>
            <label className="flex-1 flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 cursor-pointer select-none transition">
              <input
                type="checkbox"
                checked={applyLocalHomestead}
                onChange={(e) => setApplyLocalHomestead(e.target.checked)}
                className="w-4 h-4 rounded accent-slate-900 cursor-pointer"
              />
              <div>
                <div className="text-xs font-bold text-slate-800">Local % HS</div>
                <div className="text-[11px] text-slate-500">City &amp; county % off</div>
              </div>
            </label>
          </div>

          {/* Metric Mode Switch */}
          <div className="lg:col-span-4 space-y-1.5">
            <div className="text-xs font-semibold text-slate-700">Map Marker Metric</div>
            <div className="grid grid-cols-3 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
              {(
                [
                  ['effective', 'Effective %'],
                  ['nominal', 'Nominal %'],
                  ['annual', 'Annual $'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setMetricMode(mode)}
                  className={`px-2.5 py-1.5 text-xs rounded-lg transition cursor-pointer ${
                    metricMode === mode
                      ? 'font-bold bg-white text-slate-900 shadow-sm'
                      : 'font-semibold text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* County Filter + Search */}
        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap justify-center sm:justify-start items-center gap-1.5">
            {COUNTY_FILTERS.map(({ county, label }) => (
              <button
                key={county}
                type="button"
                onClick={() => handleCountyClick(county)}
                className={`px-3 py-1.5 text-xs rounded-full transition cursor-pointer ${
                  countyFilter === county
                    ? 'font-bold bg-slate-900 text-white'
                    : 'font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter city or ISD..."
              className="w-full pl-3 pr-8 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold px-1 cursor-pointer"
                aria-label="Clear search"
              >
                ×
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace: Map + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Interactive Leaflet Map + Structural Explainer */}
        <section className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm relative">
            {/* Map Overlay Controls */}
            <div className="absolute top-3 right-3 z-[500] flex items-center gap-1.5">
              <div className="inline-flex bg-white/95 backdrop-blur border border-slate-200 rounded-lg p-0.5 shadow-sm">
                <button
                  type="button"
                  onClick={() => setBasemap('gray')}
                  className={`px-2.5 py-1 text-[11px] rounded-md transition cursor-pointer ${
                    basemap === 'gray'
                      ? 'font-bold bg-slate-900 text-white'
                      : 'font-semibold text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => setBasemap('street')}
                  className={`px-2.5 py-1 text-[11px] rounded-md transition cursor-pointer ${
                    basemap === 'street'
                      ? 'font-bold bg-slate-900 text-white'
                      : 'font-semibold text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Streets
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (mapRef.current && layersRef.current) {
                    mapRef.current.fitBounds(layersRef.current.allBounds, {
                      padding: [36, 48],
                      maxZoom: 10,
                      animate: true,
                    });
                  }
                }}
                className="px-2.5 py-1.5 text-[11px] font-bold bg-white/95 backdrop-blur border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 shadow-sm transition cursor-pointer"
              >
                Reset View
              </button>
            </div>

            {/* Leaflet Map Container */}
            <div ref={mapContainerRef} className="w-full h-[360px] sm:h-[460px] lg:h-[580px]" />

            {/* Legend Bar */}
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-bold text-slate-700">
                  {metricMode === 'nominal'
                    ? 'Nominal Rate:'
                    : metricMode === 'annual'
                      ? 'Color by Effective Rate:'
                      : 'Effective Rate:'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  <span>{isNominalColor ? '≤ 1.69%' : '≤ 1.38%'}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-teal-600" />
                  <span>{isNominalColor ? '1.70–1.86%' : '1.39–1.54%'}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
                  <span>{isNominalColor ? '1.87–2.05%' : '1.55–1.74%'}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-600" />
                  <span>{isNominalColor ? '2.06–2.21%' : '1.75–1.89%'}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
                  <span>{isNominalColor ? '≥ 2.22%' : '≥ 1.90%'}</span>
                </span>
              </div>
              <span className="text-slate-500">Click any city pill to inspect breakdown</span>
            </div>
          </div>

          {/* Why Rates Vary Across Counties Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                Why the County Line Creates a ~0.30%–0.36% Floor Gap
              </h3>
              <span className="text-[11px] font-semibold text-slate-500">
                2026 Base Stack (before City &amp; ISD)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                <div className="font-bold text-emerald-900">Denton County</div>
                <div className="text-lg font-extrabold text-emerald-700 tabular-nums mt-0.5">
                  0.1834%
                </div>
                <div className="text-[11px] text-emerald-800/80 mt-0.5">
                  No county hospital or college district
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-teal-50/70 border border-teal-200/70">
                <div className="font-bold text-teal-900">Collin County</div>
                <div className="text-lg font-extrabold text-teal-700 tabular-nums mt-0.5">
                  0.2326%
                </div>
                <div className="text-[11px] text-teal-800/80 mt-0.5">
                  County 0.151% + Collin Coll. 0.081% (no hospital)
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70">
                <div className="font-bold text-amber-900">Tarrant County</div>
                <div className="text-lg font-extrabold text-amber-700 tabular-nums mt-0.5">
                  0.465–0.492%
                </div>
                <div className="text-[11px] text-amber-800/80 mt-0.5">
                  Includes JPS Hospital (0.159%) + TCC + TRWD
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200/70">
                <div className="font-bold text-rose-900">Dallas County</div>
                <div className="text-lg font-extrabold text-rose-700 tabular-nums mt-0.5">
                  0.5432%
                </div>
                <div className="text-[11px] text-rose-800/80 mt-0.5">
                  Includes Parkland (0.212%) + Dallas Coll. (20% HS)
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right: City Inspector & Head-to-Head Compare */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-extrabold text-slate-900">{selectedCity.name}</h3>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    {selectedCity.county} County
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{selectedCity.isdName}</div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-medium text-slate-500">
                  Rank (Lowest to Highest)
                </div>
                <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                  #{selectedCity.rank} of {allComputed.length}
                </div>
              </div>
            </div>

            {/* Special McKinney ISD Switcher */}
            {selectedCity.id === 'mckinney' && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/80 space-y-2">
                <div className="text-xs font-bold text-amber-900">
                  McKinney School District Split
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMckinneyZone('misd')}
                    className={`px-2.5 py-1.5 text-[11px] rounded-lg transition cursor-pointer ${
                      mckinneyZone === 'misd'
                        ? 'font-bold bg-slate-900 text-white'
                        : 'font-semibold bg-white text-amber-900 border border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    McKinney ISD (1.680%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMckinneyZone('pisd')}
                    className={`px-2.5 py-1.5 text-[11px] rounded-lg transition cursor-pointer ${
                      mckinneyZone === 'pisd'
                        ? 'font-bold bg-slate-900 text-white'
                        : 'font-semibold bg-white text-amber-900 border border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    North / Prosper ISD (1.846%)
                  </button>
                </div>
                <p className="text-[11px] text-amber-800">
                  North McKinney master-planned communities like Aster Park &amp; Highland Lakes
                  sit in Prosper ISD (1.2011%) with zero MUD/PID.
                </p>
              </div>
            )}

            {/* Special Celina MUD/PID Warning */}
            {selectedCity.id === 'celina' && (
              <div className="p-3 rounded-xl bg-orange-50 border border-orange-200/80 text-xs text-orange-900">
                <span className="font-bold">Base Rate Shown (No MUD/PID):</span> Celina&apos;s
                base stack is 2.0131%, but many new master-planned communities add Municipal
                Utility District (MUD) or Public Improvement District (PID) assessments pushing
                total effective rates to <span className="font-bold">2.50%–2.82%</span>.
              </div>
            )}

            {/* 4 Primary Metrics */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[11px] font-medium text-slate-500">Effective Rate</div>
                <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {fmtRate(selectedCity.effectiveRate)}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Nominal:{' '}
                  <span className="font-semibold text-slate-700">
                    {fmtRateExact(selectedCity.nominalRate)}
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900 text-white">
                <div className="text-[11px] font-medium text-slate-300">Estimated Annual Tax</div>
                <div className="text-xl font-extrabold tabular-nums mt-0.5">
                  {fmtCurrency(selectedCity.annualTax)}
                </div>
                <div className="text-[11px] text-slate-300 tabular-nums">
                  <span className="font-semibold text-white">
                    {fmtCurrency(selectedCity.monthlyTax)}
                  </span>{' '}
                  / month
                </div>
              </div>
            </div>

            {/* Stacked Rate Composition Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-700">Nominal Rate Composition</span>
                <span className="text-slate-500">{hsParts.join(' · ')}</span>
              </div>
              <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-slate-100">
                {selectedCity.units.map((u) => {
                  const pct =
                    selectedCity.nominalRate > 0 ? (u.rate / selectedCity.nominalRate) * 100 : 0;
                  return (
                    <div
                      key={u.label}
                      style={{ width: `${pct.toFixed(2)}%`, backgroundColor: u.color }}
                      title={`${u.label}: ${fmtRateExact(u.rate)}`}
                    />
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-blue-600" />
                  ISD
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-emerald-500" />
                  City
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-amber-500" />
                  County
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-rose-500" />
                  Hospital
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-purple-500" />
                  College/Water
                </span>
              </div>
            </div>

            {/* Itemized Taxing Unit Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[11px] text-slate-500">
                    <th className="py-1.5 font-semibold">Taxing Unit</th>
                    <th className="py-1.5 font-semibold text-right">Rate</th>
                    <th className="py-1.5 font-semibold text-right">Taxable</th>
                    <th className="py-1.5 font-semibold text-right">Annual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {selectedCity.units.map((u) => (
                    <tr key={u.label}>
                      <td className="py-1.5 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-sm shrink-0"
                            style={{ backgroundColor: u.color }}
                          />
                          <span className="font-medium text-slate-800">{u.label}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 pl-3.5">
                          Exemption: {u.hsNote}
                        </div>
                      </td>
                      <td className="py-1.5 text-right text-slate-600">{u.rate.toFixed(4)}%</td>
                      <td className="py-1.5 text-right text-slate-600">
                        {fmtCurrency(u.taxable)}
                      </td>
                      <td className="py-1.5 text-right font-bold text-slate-900">
                        {fmtCurrency(u.tax)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td className="py-2 pr-2 text-slate-900">Total Combined</td>
                    <td className="py-2 text-right text-slate-900">
                      {selectedCity.nominalRate.toFixed(4)}%
                    </td>
                    <td className="py-2 text-right text-slate-500 text-[11px]">
                      Eff: {fmtRate(selectedCity.effectiveRate)}
                    </td>
                    <td className="py-2 text-right text-slate-900">
                      {fmtCurrency(selectedCity.annualTax)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Head-to-Head Comparison Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Head-to-Head Comparison</h3>
              <span className="text-[11px] text-blue-600 font-semibold">Blue ring on map</span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <div className="flex-1 px-3 py-2 rounded-lg bg-slate-100 font-bold text-slate-900 truncate">
                {selectedCity.name} ({selectedCity.county})
              </div>
              <span className="text-slate-400 font-bold">vs.</span>
              <select
                aria-label="Compare with city"
                value={compareCityId}
                onChange={(e) => setCompareCityId(e.target.value)}
                className="flex-1 px-2.5 py-2 rounded-lg bg-white border border-slate-300 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                {sortedCompareOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.county})
                  </option>
                ))}
              </select>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  {selectedCity.id === compareCity.id
                    ? 'Select a different city to compare'
                    : diffAnnual < 0
                      ? `${selectedCity.name} saves vs. ${compareCity.name}`
                      : `${selectedCity.name} costs more vs. ${compareCity.name}`}
                </span>
                <span
                  className={`text-base font-extrabold tabular-nums ${
                    selectedCity.id === compareCity.id
                      ? 'text-slate-500'
                      : diffAnnual < 0
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                  }`}
                >
                  {selectedCity.id === compareCity.id
                    ? '$0/yr'
                    : `${diffAnnual < 0 ? '-' : '+'}${fmtCurrency(absAnnual)}/yr`}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/80 text-center">
                <div>
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">Rate Gap</div>
                  <div className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                    {diffRate >= 0 ? '+' : ''}
                    {diffRate.toFixed(2)}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">
                    Monthly Diff
                  </div>
                  <div className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                    {diffAnnual >= 0 ? '+' : '-'}
                    {fmtCurrency(absAnnual / 12)}/mo
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">
                    10-Yr Diff
                  </div>
                  <div className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                    {diffAnnual >= 0 ? '+' : '-'}
                    {fmtCurrency(absAnnual * 10)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Full Sortable Comparison Table */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              All DFW Cities — 2026 Property Tax Comparison
            </h3>
            <p className="text-xs text-slate-500">
              Click any column header to sort, or click a row to focus that city on the map.
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            Showing {sortedTableRows.length} {sortedTableRows.length === 1 ? 'city' : 'cities'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th
                  onClick={() => handleSort('name')}
                  className="px-4 py-2.5 cursor-pointer hover:text-slate-900 select-none"
                >
                  City {sortBy === 'name' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                </th>
                <th className="px-3 py-2.5">County</th>
                <th className="px-3 py-2.5">Primary ISD</th>
                <th
                  onClick={() => handleSort('nominalRate')}
                  className="px-3 py-2.5 text-right cursor-pointer hover:text-slate-900 select-none"
                >
                  Nominal Rate {sortBy === 'nominalRate' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                </th>
                <th className="px-3 py-2.5 text-right">City HS</th>
                <th
                  onClick={() => handleSort('effectiveRate')}
                  className="px-3 py-2.5 text-right cursor-pointer hover:text-slate-900 select-none"
                >
                  Effective Rate{' '}
                  {sortBy === 'effectiveRate' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                </th>
                <th
                  onClick={() => handleSort('annualTax')}
                  className="px-3 py-2.5 text-right cursor-pointer hover:text-slate-900 select-none"
                >
                  Annual Tax {sortBy === 'annualTax' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                </th>
                <th className="px-4 py-2.5 text-right">Monthly</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {sortedTableRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No cities match your filter.
                  </td>
                </tr>
              ) : (
                sortedTableRows.map((c) => {
                  const isSelected = c.id === selectedCityId;
                  const useNomBadge = !applySchoolHomestead && !applyLocalHomestead;
                  const badgeCls = getBadgeClasses(
                    useNomBadge ? c.nominalRate : c.effectiveRate,
                    useNomBadge
                  );
                  const hsLabel = c.cityHsPct > 0 ? `${+(c.cityHsPct * 100).toFixed(1)}%` : '0%';
                  return (
                    <tr
                      key={c.id}
                      onClick={() => handleRowClick(c.id)}
                      className={`cursor-pointer transition ${
                        isSelected ? 'bg-slate-100/90 font-semibold' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-4 py-2.5 text-slate-900 font-bold whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {isSelected && <span className="w-2 h-2 rounded-full bg-slate-900" />}
                          <span>{c.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{c.county}</td>
                      <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{c.isdName}</td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {fmtRate(c.nominalRate)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600">{hsLabel}</td>
                      <td className="px-3 py-2.5 text-right">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold border ${badgeCls}`}
                        >
                          {fmtRate(c.effectiveRate)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-900">
                        {fmtCurrency(c.annualTax)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600">
                        {fmtCurrency(c.monthlyTax)}/mo
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed">
          <strong>Data Notes:</strong> Rates reflect adopted 2026 combined rates per $100 valuation
          from Collin, Denton, Dallas, and Tarrant appraisal/tax offices. School homestead applies
          the $140,000 Texas ISD exemption (plus Richardson ISD&apos;s 10% local optional ISD
          exemption). Local % homestead applies city/town optional exemptions (minimum $5,000 where
          offered), Denton County&apos;s 1% ($5,000 min), and Dallas County / Parkland / Dallas
          College&apos;s 20% exemptions. Excludes special MUD/PID/MMD assessments in specific
          master-planned communities.
        </div>
      </section>
    </div>
  );
}

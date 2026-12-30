import { useCallback, useRef, useState } from 'react';
import { getMetroByEngineRow } from './lib/stressTest';
import {
  type AppTab,
  type MatrixPersistState,
  type StressShareState,
  buildShareUrl,
  hydrateMatrixState,
  parseStressFromUrl,
  parseTabFromSearch,
} from './lib/urlState';
import CashFlowStressTest from './pages/CashFlowStressTest';
import DecisionMatrix from './pages/DecisionMatrix';
import DfwTaxMap from './pages/DfwTaxMap';

const DEFAULT_DFW_ROW = 13;

function getInitialStressShareState(): StressShareState {
  const dfw = getMetroByEngineRow(DEFAULT_DFW_ROW);
  const urlPatch = parseStressFromUrl(window.location.search);
  return {
    metroFips: urlPatch.metroFips ?? dfw.GeoFIPS,
    homePrice: urlPatch.homePrice ?? dfw.HomePrice,
    downPaymentPct: urlPatch.downPaymentPct ?? 0.2,
    mortgageRate: urlPatch.mortgageRate ?? 0.0641,
    monthlyHoa: urlPatch.monthlyHoa ?? 0,
    mudPidRatePct: urlPatch.mudPidRatePct ?? 0,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(
    () => parseTabFromSearch(window.location.search) ?? 'matrix'
  );
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  const matrixStateRef = useRef<MatrixPersistState>(hydrateMatrixState(window.location.search));
  const stressStateRef = useRef<StressShareState>(getInitialStressShareState());

  const handleMatrixShareChange = useCallback((next: MatrixPersistState) => {
    matrixStateRef.current = next;
  }, []);

  const handleStressShareChange = useCallback((next: StressShareState) => {
    stressStateRef.current = next;
  }, []);

  const handleCopyShareLink = async () => {
    const shareUrl = buildShareUrl(window.location.href, {
      tab: activeTab,
      matrix: matrixStateRef.current,
      stress: stressStateRef.current,
    });
    try {
      window.history.replaceState(null, '', shareUrl);
    } catch {
      // Ignore history restrictions
    }
    let ok = false;
    try {
      await navigator.clipboard.writeText(shareUrl);
      ok = true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-[600] bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto safe-area-pad sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
          <div className="text-center sm:text-left">
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900">
              U.S. Metro Relocation Toolkit
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-500">
              2025–2027 Purchasing Power, 7-Pillar Matrix, DFW Tax Map &amp; Stress-Tester (v3.7)
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <nav
              className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 gap-1"
              role="tablist"
              aria-label="Primary application views"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'matrix'}
                onClick={() => setActiveTab('matrix')}
                className={`px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-sm font-semibold text-center leading-tight transition cursor-pointer ${
                  activeTab === 'matrix'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Decision Matrix
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'map'}
                onClick={() => setActiveTab('map')}
                className={`px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-sm font-semibold text-center leading-tight transition cursor-pointer ${
                  activeTab === 'map'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                DFW Tax Map
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'stress'}
                onClick={() => setActiveTab('stress')}
                className={`px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-sm font-semibold text-center leading-tight transition cursor-pointer ${
                  activeTab === 'stress'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Stress-Tester
              </button>
            </nav>

            <button
              type="button"
              onClick={handleCopyShareLink}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition whitespace-nowrap cursor-pointer ${
                copied
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                  : 'bg-white border-slate-300 text-slate-700 hover:border-blue-500 hover:text-blue-600'
              }`}
              title="Copy a shareable link with the current tab, weights, filters, and stress-test settings"
            >
              {copied ? 'Link copied!' : 'Copy Share Link'}
            </button>
          </div>
        </div>
      </header>

      <main className="safe-area-pad sm:px-5 py-4 sm:py-6 pb-10">
        {activeTab === 'matrix' && (
          <DecisionMatrix onShareStateChange={handleMatrixShareChange} />
        )}
        {activeTab === 'map' && <DfwTaxMap />}
        {activeTab === 'stress' && (
          <CashFlowStressTest onShareStateChange={handleStressShareChange} />
        )}
      </main>
    </div>
  );
}

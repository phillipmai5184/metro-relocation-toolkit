import { useState } from 'react';
import CashFlowStressTest from './pages/CashFlowStressTest';
import DecisionMatrix from './pages/DecisionMatrix';
import DfwTaxMap from './pages/DfwTaxMap';

type ActiveTab = 'matrix' | 'dfw' | 'stress';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('matrix');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-[600] bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900">
              U.S. Metro Relocation Toolkit
            </h1>
            <p className="text-xs text-slate-500">
              2025–2027 Objective Purchasing Power, 7-Pillar Decision Matrix, DFW Tax Map &amp;
              Cash-Flow Stress-Tester · SSOT JSON (v3.7)
            </p>
          </div>

          <nav
            className="inline-flex flex-wrap bg-slate-100 p-1 rounded-xl border border-slate-200 gap-1 self-start sm:self-auto"
            role="tablist"
            aria-label="Primary application views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'matrix'}
              onClick={() => setActiveTab('matrix')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'matrix'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Metro Decision Matrix
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'dfw'}
              onClick={() => setActiveTab('dfw')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'dfw'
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
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'stress'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cash-Flow Stress-Tester
            </button>
          </nav>
        </div>
      </header>

      <main className="px-3 sm:px-5 py-4 sm:py-6">
        {activeTab === 'matrix' && <DecisionMatrix />}
        {activeTab === 'dfw' && <DfwTaxMap />}
        {activeTab === 'stress' && <CashFlowStressTest />}
      </main>
    </div>
  );
}

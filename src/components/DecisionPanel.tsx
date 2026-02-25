'use client';
import { useState } from 'react';

export type DecisionsProps = { price: number; new_engineers: number; new_sales_staff: number; salary_pct: number; };
export default function DecisionPanel({ onAdvance, isAdvancing, isGameOver }: { onAdvance: (decisions: DecisionsProps) => void, isAdvancing: boolean, isGameOver: boolean }) {
  const [price, setPrice] = useState(100);
  const [newEngineers, setNewEngineers] = useState(0);
  const [newSales, setNewSales] = useState(0);
  const [salaryPct, setSalaryPct] = useState(100);

  return (
    <div className="bg-white p-6 shadow-md rounded-xl border border-slate-200 mb-6">
      <h2 className="text-2xl font-bold mb-6 text-slate-900">Quarterly Decisions</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Unit Price ($)</label>
          <input 
            type="number" 
            value={price} 
            onChange={e => setPrice(Number(e.target.value))} 
            className="block w-full border border-slate-400 rounded-md p-3 text-slate-900 focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            aria-label="Unit Price in dollars"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">New Engineers to Hire</label>
          <input 
            type="number" 
            value={newEngineers} 
            onChange={e => setNewEngineers(Number(e.target.value))} 
            className="block w-full border border-slate-400 rounded-md p-3 text-slate-900 focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            aria-label="New Engineers to Hire"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">New Sales Staff to Hire</label>
          <input 
            type="number" 
            value={newSales} 
            onChange={e => setNewSales(Number(e.target.value))} 
            className="block w-full border border-slate-400 rounded-md p-3 text-slate-900 focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            aria-label="New Sales Staff to Hire"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Salary (% of Industry Avg)</label>
          <input 
            type="number" 
            value={salaryPct} 
            onChange={e => setSalaryPct(Number(e.target.value))} 
            className="block w-full border border-slate-400 rounded-md p-3 text-slate-900 focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            aria-label="Salary as percentage of Industry Average"
          />
        </div>
      </div>
      <button 
        onClick={() => onAdvance({ price, new_engineers: newEngineers, new_sales_staff: newSales, salary_pct: salaryPct })}
        disabled={isAdvancing || isGameOver}
        className="mt-8 w-full bg-blue-700 text-white font-bold py-3 px-6 rounded-lg shadow-sm hover:bg-blue-800 focus:ring-4 focus:ring-blue-300 focus:outline-none transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
        aria-live="polite"
      >
        {isAdvancing ? 'Advancing Turn...' : 'Advance Turn'}
      </button>
    </div>
  );
}

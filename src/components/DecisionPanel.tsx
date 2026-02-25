'use client';
import { useState } from 'react';

export type DecisionsProps = { price: number; new_engineers: number; new_sales_staff: number; salary_pct: number; };
export default function DecisionPanel({ onAdvance, isAdvancing, isGameOver }: { onAdvance: (decisions: DecisionsProps) => void, isAdvancing: boolean, isGameOver: boolean }) {
  const [price, setPrice] = useState(100);
  const [newEngineers, setNewEngineers] = useState(0);
  const [newSales, setNewSales] = useState(0);
  const [salaryPct, setSalaryPct] = useState(100);

  return (
    <div className="bg-white p-4 shadow rounded-lg mb-6">
      <h2 className="text-xl font-bold mb-4">Quarterly Decisions</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">Unit Price ($)</label>
          <input 
            type="number" 
            value={price} 
            onChange={e => setPrice(Number(e.target.value))} 
            className="mt-1 block w-full border border-gray-300 rounded-md p-2"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">New Engineers to Hire</label>
          <input 
            type="number" 
            value={newEngineers} 
            onChange={e => setNewEngineers(Number(e.target.value))} 
            className="mt-1 block w-full border border-gray-300 rounded-md p-2"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">New Sales Staff to Hire</label>
          <input 
            type="number" 
            value={newSales} 
            onChange={e => setNewSales(Number(e.target.value))} 
            className="mt-1 block w-full border border-gray-300 rounded-md p-2"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Salary (% of Industry Avg)</label>
          <input 
            type="number" 
            value={salaryPct} 
            onChange={e => setSalaryPct(Number(e.target.value))} 
            className="mt-1 block w-full border border-gray-300 rounded-md p-2"
          />
        </div>
      </div>
      <button 
        onClick={() => onAdvance({ price, new_engineers: newEngineers, new_sales_staff: newSales, salary_pct: salaryPct })}
        disabled={isAdvancing || isGameOver}
        className="mt-6 w-full bg-blue-600 text-white font-bold py-2 px-4 rounded hover:bg-blue-700 disabled:opacity-50"
      >
        {isAdvancing ? 'Advancing Turn...' : 'Advance Turn'}
      </button>
    </div>
  );
}

export type TurnData = {
  quarter: number;
  cash: number;
  revenue: number;
  net_income: number;
  engineers: number;
  sales_staff: number;
};
export default function Dashboard({ turnHistory, game }: { turnHistory: TurnData[], game: { current_quarter: number } }) {
  const latestTurn = turnHistory[turnHistory.length - 1];
  
  if (!latestTurn) return <div>No data yet</div>;

  return (
    <div className="bg-white p-6 shadow-md rounded-xl border border-slate-200 mb-6">
      <h2 className="text-2xl font-bold mb-6 text-slate-900">Dashboard - Quarter {game.current_quarter}</h2>
      
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="border border-slate-300 bg-slate-50 p-4 rounded-xl text-center shadow-sm">
          <p className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Cash on Hand</p>
          <p className="text-3xl font-bold text-slate-900 mt-1">${latestTurn.cash.toLocaleString()}</p>
        </div>
        <div className="border border-slate-300 bg-slate-50 p-4 rounded-xl text-center shadow-sm">
          <p className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Revenue</p>
          <p className="text-3xl font-bold text-slate-900 mt-1">${latestTurn.revenue.toLocaleString()}</p>
        </div>
        <div className="border border-slate-300 bg-slate-50 p-4 rounded-xl text-center shadow-sm">
          <p className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Net Income</p>
          <p className="text-3xl font-bold text-slate-900 mt-1">${latestTurn.net_income.toLocaleString()}</p>
        </div>
        <div className="border border-slate-300 bg-slate-50 p-4 rounded-xl text-center shadow-sm">
          <p className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Headcount</p>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">{latestTurn.engineers} Eng / {latestTurn.sales_staff} Sales</p>
        </div>
      </div>

      <h3 className="font-bold text-xl text-slate-900 mb-4 mt-8">History (Last 4 Quarters)</h3>
      <div className="overflow-x-auto rounded-lg border border-slate-200 shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-100 border-b border-slate-300 text-slate-800">
            <tr>
              <th className="p-4 font-semibold whitespace-nowrap">Quarter</th>
              <th className="p-4 font-semibold whitespace-nowrap">Revenue</th>
              <th className="p-4 font-semibold whitespace-nowrap">Net Income</th>
              <th className="p-4 font-semibold whitespace-nowrap">Cash</th>
              <th className="p-4 font-semibold whitespace-nowrap">Engineers</th>
              <th className="p-4 font-semibold whitespace-nowrap">Sales</th>
            </tr>
          </thead>
          <tbody>
            {turnHistory.slice(-4).map((turn) => (
              <tr key={turn.quarter} className="border-b border-slate-200 text-slate-700 bg-white hover:bg-slate-50 transition-colors">
                <td className="p-4 font-medium text-slate-900 border-r border-slate-100">Q{turn.quarter}</td>
                <td className="p-4 border-r border-slate-100">${turn.revenue.toLocaleString()}</td>
                <td className={`p-4 font-medium border-r border-slate-100 ${turn.net_income < 0 ? 'text-red-700' : 'text-green-700'}`}>${turn.net_income.toLocaleString()}</td>
                <td className="p-4 font-medium text-slate-900 border-r border-slate-100">${turn.cash.toLocaleString()}</td>
                <td className="p-4 border-r border-slate-100">{turn.engineers}</td>
                <td className="p-4">{turn.sales_staff}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

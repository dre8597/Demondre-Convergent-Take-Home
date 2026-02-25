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
    <div className="bg-white p-4 shadow rounded-lg mb-6">
      <h2 className="text-xl font-bold mb-4">Dashboard - Quarter {game.current_quarter}</h2>
      
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="border p-4 rounded text-center">
          <p className="text-sm text-gray-500">Cash on Hand</p>
          <p className="text-2xl font-bold">${latestTurn.cash.toLocaleString()}</p>
        </div>
        <div className="border p-4 rounded text-center">
          <p className="text-sm text-gray-500">Revenue</p>
          <p className="text-2xl font-bold">${latestTurn.revenue.toLocaleString()}</p>
        </div>
        <div className="border p-4 rounded text-center">
          <p className="text-sm text-gray-500">Net Income</p>
          <p className="text-2xl font-bold">${latestTurn.net_income.toLocaleString()}</p>
        </div>
        <div className="border p-4 rounded text-center">
          <p className="text-sm text-gray-500">Headcount</p>
          <p className="text-2xl font-bold">{latestTurn.engineers} Eng / {latestTurn.sales_staff} Sales</p>
        </div>
      </div>

      <h3 className="font-semibold text-lg mb-2">History (Last 4 Quarters)</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b">
              <th className="p-2">Quarter</th>
              <th className="p-2">Revenue</th>
              <th className="p-2">Net Income</th>
              <th className="p-2">Cash</th>
              <th className="p-2">Engineers</th>
              <th className="p-2">Sales</th>
            </tr>
          </thead>
          <tbody>
            {turnHistory.slice(-4).map((turn) => (
              <tr key={turn.quarter} className="border-b">
                <td className="p-2">Q{turn.quarter}</td>
                <td className="p-2">${turn.revenue.toLocaleString()}</td>
                <td className="p-2">${turn.net_income.toLocaleString()}</td>
                <td className="p-2">${turn.cash.toLocaleString()}</td>
                <td className="p-2">{turn.engineers}</td>
                <td className="p-2">{turn.sales_staff}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

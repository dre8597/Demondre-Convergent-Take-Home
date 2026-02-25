export default function OfficeView({ engineers, salesStaff }: { engineers: number, salesStaff: number }) {
  // Office holds up to 50 employees per section as an example
  const maxCapacity = 50;
  
  const generateDesks = (count: number, role: 'engineer' | 'sales') => {
    return Array.from({ length: maxCapacity }).map((_, i) => {
      const isOccupied = i < count;
      return (
        <div 
          key={i} 
          className={`h-4 w-4 rounded-sm shadow-sm transition-colors ${
            isOccupied 
              ? (role === 'engineer' ? 'bg-blue-600' : 'bg-green-600') 
              : 'bg-slate-100 border border-slate-300'
          }`}
          title={isOccupied ? `${role} desk` : 'Empty desk'}
        />
      );
    });
  };

  return (
    <div className="bg-white p-6 shadow-md rounded-xl border border-slate-200">
      <h2 className="text-2xl font-bold mb-6 text-slate-900">Office Visualization</h2>
      <div className="grid grid-cols-2 gap-8">
        <div>
          <h3 className="text-xl font-bold mb-3 text-blue-800 border-b border-blue-100 pb-2">Engineering Floor</h3>
          <div className="flex flex-wrap gap-1">
            {generateDesks(engineers, 'engineer')}
          </div>
          <p className="mt-4 text-sm font-medium text-slate-700 bg-slate-50 inline-block px-3 py-1 rounded-full border border-slate-200">{engineers} / {maxCapacity} capacity used</p>
        </div>
        <div>
          <h3 className="text-xl font-bold mb-3 text-green-800 border-b border-green-100 pb-2">Sales Floor</h3>
          <div className="flex flex-wrap gap-1">
            {generateDesks(salesStaff, 'sales')}
          </div>
          <p className="mt-4 text-sm font-medium text-slate-700 bg-slate-50 inline-block px-3 py-1 rounded-full border border-slate-200">{salesStaff} / {maxCapacity} capacity used</p>
        </div>
      </div>
    </div>
  );
}

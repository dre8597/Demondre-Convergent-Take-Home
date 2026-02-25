export default function OfficeView({ engineers, salesStaff }: { engineers: number, salesStaff: number }) {
  // Office holds up to 50 employees per section as an example
  const maxCapacity = 50;
  
  const generateDesks = (count: number, role: 'engineer' | 'sales') => {
    return Array.from({ length: maxCapacity }).map((_, i) => {
      const isOccupied = i < count;
      return (
        <div 
          key={i} 
          className={`h-4 w-4 rounded-sm ${
            isOccupied 
              ? (role === 'engineer' ? 'bg-blue-500' : 'bg-green-500') 
              : 'bg-gray-200 border border-gray-300'
          }`}
          title={isOccupied ? `${role} desk` : 'Empty desk'}
        />
      );
    });
  };

  return (
    <div className="bg-white p-4 shadow rounded-lg">
      <h2 className="text-xl font-bold mb-4">Office Visualization</h2>
      <div className="grid grid-cols-2 gap-8">
        <div>
          <h3 className="text-lg font-semibold mb-2 text-blue-700">Engineering Floor</h3>
          <div className="flex flex-wrap gap-1">
            {generateDesks(engineers, 'engineer')}
          </div>
          <p className="mt-2 text-sm text-gray-600">{engineers} / {maxCapacity} capacity used</p>
        </div>
        <div>
          <h3 className="text-lg font-semibold mb-2 text-green-700">Sales Floor</h3>
          <div className="flex flex-wrap gap-1">
            {generateDesks(salesStaff, 'sales')}
          </div>
          <p className="mt-2 text-sm text-gray-600">{salesStaff} / {maxCapacity} capacity used</p>
        </div>
      </div>
    </div>
  );
}

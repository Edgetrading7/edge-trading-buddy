interface LegendProps {
  className?: string;
}

export function Legend({ className = '' }: LegendProps) {
  const items = [
    { color: 'bg-green-600', label: 'Green = Bid (Buyers)' },
    { color: 'bg-red-600', label: 'Red = Ask (Sellers)' },
    { color: 'bg-green-400', label: 'Bright = Large Order' },
    { color: 'bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.8)]', label: 'Glow = Wall Detected' },
  ];

  return (
    <div className={`flex flex-wrap justify-center gap-x-6 gap-y-1 text-xs text-gray-500 ${className}`}>
      {items.map((item, index) => (
        <div key={index} className="flex items-center gap-1.5">
          <span className={`w-3 h-3 rounded-sm ${item.color}`} />
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  );
}

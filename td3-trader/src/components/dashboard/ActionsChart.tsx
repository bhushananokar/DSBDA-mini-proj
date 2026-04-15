import React from 'react';
import { ResponsiveContainer, ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, Cell } from 'recharts';
import { useAppStore } from '../../store/useAppStore';

export default function ActionsChart() {
  const { performance } = useAppStore();

  const data = performance?.dates.map((date, i) => ({
    date: new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    price: performance.prices[i],
    action: performance.actions[i], // -1 to 1
  })) || [];

  return (
    <div className="bg-surface-container-low rounded-xl p-6 ghost-border h-[300px] flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-sm font-bold uppercase tracking-wider">Agent Action Timeline</h3>
        <div className="flex gap-4">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-green" />
            <span className="text-[10px] font-bold text-muted uppercase">Buy</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-red" />
            <span className="text-[10px] font-bold text-muted uppercase">Sell</span>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1E2A3A" vertical={false} />
            <XAxis 
              dataKey="date" 
              stroke="#9CA3AF" 
              fontSize={10} 
              tickLine={false} 
              axisLine={false} 
              minTickGap={30}
            />
            <YAxis 
              yAxisId="left"
              stroke="#9CA3AF" 
              fontSize={10} 
              tickLine={false} 
              axisLine={false} 
              domain={['auto', 'auto']}
              hide
            />
            <YAxis 
              yAxisId="right"
              orientation="right"
              stroke="#9CA3AF" 
              fontSize={10} 
              tickLine={false} 
              axisLine={false} 
              domain={[-1, 1]}
            />
            <Tooltip 
              contentStyle={{ backgroundColor: '#1B1F2C', border: '1px solid #1E2A3A', borderRadius: '8px' }}
              itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
              labelStyle={{ fontSize: '10px', color: '#9CA3AF', marginBottom: '4px' }}
            />
            <ReferenceLine yAxisId="right" y={0} stroke="#1E2A3A" />
            <Line 
              yAxisId="left"
              type="monotone" 
              dataKey="price" 
              stroke="#9CA3AF" 
              strokeWidth={1} 
              dot={false}
              opacity={0.3}
            />
            <Bar 
              yAxisId="right"
              dataKey="action" 
              radius={[2, 2, 0, 0]}
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.action > 0 ? '#10B981' : entry.action < 0 ? '#EF4444' : '#9CA3AF'} />
              ))}
            </Bar>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

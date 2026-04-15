import React from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { useAppStore } from '../../store/useAppStore';

export default function PerformanceChart() {
  const { performance } = useAppStore();

  const data = performance?.dates.map((date, i) => ({
    date: new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    strategy: performance.cumulative_returns[i] * 100,
    baseline: performance.baseline_cumulative[i] * 100,
  })) || [];

  return (
    <div className="bg-surface-container-low rounded-xl p-6 ghost-border h-[400px] flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
          Cumulative Returns
          <span className="text-[10px] font-normal text-muted bg-surface-container-highest px-2 py-0.5 rounded">Strategy vs Benchmark</span>
        </h3>
      </div>

      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <defs>
              <linearGradient id="colorStrategy" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#3B82F6" stopOpacity={0}/>
              </linearGradient>
            </defs>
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
              stroke="#9CA3AF" 
              fontSize={10} 
              tickLine={false} 
              axisLine={false} 
              tickFormatter={(v) => `${v.toFixed(0)}%`}
            />
            <Tooltip 
              contentStyle={{ backgroundColor: '#1B1F2C', border: '1px solid #1E2A3A', borderRadius: '8px' }}
              itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
              labelStyle={{ fontSize: '10px', color: '#9CA3AF', marginBottom: '4px' }}
              formatter={(value: number) => [`${value.toFixed(2)}%`]}
            />
            <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '1px', paddingBottom: '20px' }} />
            <Area 
              name="TD3 Agent" 
              type="monotone" 
              dataKey="strategy" 
              stroke="#3B82F6" 
              strokeWidth={2} 
              fillOpacity={1} 
              fill="url(#colorStrategy)" 
            />
            <Area 
              name="Buy & Hold" 
              type="monotone" 
              dataKey="baseline" 
              stroke="#9CA3AF" 
              strokeWidth={2} 
              fill="transparent" 
              strokeDasharray="5 5"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

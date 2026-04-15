import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer, LineChart, Line, AreaChart, Area,
  ComposedChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, Cell,
} from 'recharts';
import { useAppStore } from '../../store/useAppStore';
import { getIndicators, IndicatorData } from '../../api/endpoints';

const TOOLTIP_STYLE = {
  contentStyle: { backgroundColor: '#1B1F2C', border: '1px solid #1E2A3A', borderRadius: '8px' },
  itemStyle: { fontSize: '12px', fontWeight: 'bold' as const },
  labelStyle: { fontSize: '10px', color: '#9CA3AF', marginBottom: '4px' },
};

export default function IndicatorsChart() {
  const { indicatorTab, setIndicatorTab, activeTicker } = useAppStore();
  const [data, setData] = useState<IndicatorData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    getIndicators(activeTicker, '2022-01-01', '2023-01-01')
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [activeTicker]);

  const chartData = data
    ? data.dates.map((date, i) => ({
        date: new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        close:  data.close[i],
        SMA_20: data.SMA_20[i],
        SMA_50: data.SMA_50[i],
        RSI:    data.RSI[i],
        MACD:   data.MACD[i],
        ATR:    data.ATR[i],
      }))
    : [];

  return (
    <div className="bg-surface-container-low rounded-xl p-6 ghost-border h-[300px] flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-sm font-bold uppercase tracking-wider">Technical Indicators</h3>
        <div className="flex gap-1 bg-surface-container-highest p-1 rounded-lg">
          {(['RSI', 'MACD', 'SMA', 'ATR'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setIndicatorTab(tab)}
              className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all ${
                indicatorTab === tab ? 'bg-blue text-white' : 'text-muted hover:text-text'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0">
        {loading && (
          <div className="w-full h-full flex items-center justify-center text-muted text-xs animate-pulse">
            Loading indicators…
          </div>
        )}

        {!loading && indicatorTab === 'RSI' && (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E2A3A" vertical={false} />
              <XAxis dataKey="date" hide />
              <YAxis domain={[0, 100]} tick={{ fill: '#9CA3AF', fontSize: 10 }} tickLine={false} axisLine={false} />
              <ReferenceLine y={70} stroke="#EF4444" strokeDasharray="4 2" label={{ value: '70', fill: '#EF4444', fontSize: 9 }} />
              <ReferenceLine y={30} stroke="#10B981" strokeDasharray="4 2" label={{ value: '30', fill: '#10B981', fontSize: 9 }} />
              <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => [v.toFixed(2), 'RSI']} />
              <Line type="monotone" dataKey="RSI" stroke="#F59E0B" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        )}

        {!loading && indicatorTab === 'MACD' && (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E2A3A" vertical={false} />
              <XAxis dataKey="date" hide />
              <YAxis tick={{ fill: '#9CA3AF', fontSize: 10 }} tickLine={false} axisLine={false} />
              <ReferenceLine y={0} stroke="#374151" />
              <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => [v.toFixed(4), 'MACD Hist']} />
              <Bar dataKey="MACD" radius={[2, 2, 0, 0]}>
                {chartData.map((entry, i) => (
                  <Cell key={i} fill={entry.MACD >= 0 ? '#10B981' : '#EF4444'} />
                ))}
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        )}

        {!loading && indicatorTab === 'SMA' && (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E2A3A" vertical={false} />
              <XAxis dataKey="date" hide />
              <YAxis domain={['auto', 'auto']} tick={{ fill: '#9CA3AF', fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v.toFixed(0)}`} />
              <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => [`$${v.toFixed(2)}`]} />
              <Line type="monotone" dataKey="close"  stroke="#94A3B8" strokeWidth={1}   dot={false} name="Price" />
              <Line type="monotone" dataKey="SMA_20" stroke="#3B82F6" strokeWidth={1.5} dot={false} name="SMA 20" />
              <Line type="monotone" dataKey="SMA_50" stroke="#F59E0B" strokeWidth={1.5} dot={false} name="SMA 50" />
            </LineChart>
          </ResponsiveContainer>
        )}

        {!loading && indicatorTab === 'ATR' && (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="atrGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#8B5CF6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E2A3A" vertical={false} />
              <XAxis dataKey="date" hide />
              <YAxis tick={{ fill: '#9CA3AF', fontSize: 10 }} tickLine={false} axisLine={false} />
              <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => [v.toFixed(2), 'ATR']} />
              <Area type="monotone" dataKey="ATR" stroke="#8B5CF6" strokeWidth={2} fill="url(#atrGrad)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

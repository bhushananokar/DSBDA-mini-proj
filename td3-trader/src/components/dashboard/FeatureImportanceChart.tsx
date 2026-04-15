import React, { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';
import { useAppStore } from '../../store/useAppStore';
import { getFeatureImportance, FeatureImportanceData } from '../../api/endpoints';
import { BarChart2 } from 'lucide-react';

// Colour bands: momentum features = blue, vol/risk = amber, calendar = muted
function featureColor(name: string): string {
  if (/rsi|macd|roc|lag_ret|roll_mean|sma_cross|bb_pct/.test(name)) return '#60a5fa'; // blue
  if (/vol|atr|hl_spread|range/.test(name))                           return '#fbbf24'; // amber
  if (/dist_sma|sma\d/.test(name))                                    return '#34d399'; // green
  if (/day_of_week|month/.test(name))                                  return '#a78bfa'; // purple
  return '#94a3b8'; // slate
}

export default function FeatureImportanceChart() {
  const { modelStatus } = useAppStore();
  const [data, setData]     = useState<FeatureImportanceData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (modelStatus !== 'ready') return;
    setLoading(true);
    getFeatureImportance()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [modelStatus]);

  if (modelStatus !== 'ready') return null;

  if (loading) {
    return (
      <div className="rounded-2xl bg-surface-container-low border border-border/10 p-6 flex items-center justify-center h-48">
        <div className="w-5 h-5 border-2 border-blue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!data || data.features.length === 0) return null;

  // Normalize so max = 100 for cleaner display
  const max    = data.features[0].importance;
  const points = data.features.slice(0, 15).map(f => ({
    name:  f.name.replace(/_/g, ' '),
    raw:   f.name,
    value: Math.round((f.importance / max) * 100),
  }));

  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="bg-surface-container-highest border border-border/20 rounded-lg px-3 py-2 text-xs font-mono">
        <p className="text-text font-bold">{payload[0].payload.name}</p>
        <p className="text-muted">Relative importance: {payload[0].value}</p>
      </div>
    );
  };

  return (
    <div className="rounded-2xl bg-surface-container-low border border-border/10 p-6 space-y-4">
      <div className="flex items-center gap-2">
        <BarChart2 className="w-4 h-4 text-blue" />
        <h3 className="text-sm font-bold">Feature Importance</h3>
        <span className="ml-auto text-[10px] text-muted font-mono uppercase tracking-widest">LightGBM Gain · Top 15</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart
          data={points}
          layout="vertical"
          margin={{ top: 0, right: 16, left: 8, bottom: 0 }}
        >
          <XAxis type="number" domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis
            type="category"
            dataKey="name"
            width={110}
            tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={14}>
            {points.map((p, i) => (
              <Cell key={i} fill={featureColor(p.raw)} fillOpacity={1 - i * 0.04} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
        {[
          { color: '#60a5fa', label: 'Momentum / Oscillator' },
          { color: '#34d399', label: 'Moving Average' },
          { color: '#fbbf24', label: 'Volatility / Range' },
          { color: '#a78bfa', label: 'Calendar' },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-sm" style={{ background: color }} />
            <span className="text-[10px] text-muted font-mono">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

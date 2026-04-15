import React, { useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import MetricsGrid from '../components/performance/MetricsGrid';
import PerformanceChart from '../components/dashboard/PerformanceChart';
import SkeletonCard from '../components/shared/SkeletonCard';
import Badge from '../components/shared/Badge';
import { Download } from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Cell, ReferenceLine,
} from 'recharts';

const TOOLTIP_STYLE = {
  contentStyle: { backgroundColor: '#1B1F2C', border: '1px solid #1E2A3A', borderRadius: '8px' },
  itemStyle: { fontSize: '12px' },
  labelStyle: { fontSize: '10px', color: '#9CA3AF', marginBottom: '4px' },
};

// ── Client-side metric helpers ───────────────────────────────────────────────
function computeRollingSharp(returns: number[], window = 30): number[] {
  return returns.map((_, i) => {
    if (i < window) return NaN;
    const slice   = returns.slice(i - window, i);
    const excess  = slice.map(r => r - 0.02 / 252);
    const mean    = excess.reduce((a, b) => a + b, 0) / excess.length;
    const std     = Math.sqrt(excess.map(r => (r - mean) ** 2).reduce((a, b) => a + b, 0) / excess.length);
    return std === 0 ? NaN : (mean / std) * Math.sqrt(252);
  });
}

function computeDrawdown(cumReturns: number[]): number[] {
  const portfolio = cumReturns.map(r => 1 + r);
  let peak = portfolio[0];
  return portfolio.map(v => {
    if (v > peak) peak = v;
    return peak === 0 ? 0 : (v - peak) / peak;
  });
}

function computeReturnsBins(returns: number[], bins = 20): { label: string; count: number; positive: boolean }[] {
  if (returns.length === 0) return [];
  const min  = Math.min(...returns);
  const max  = Math.max(...returns);
  const step = (max - min) / bins || 0.001;
  const buckets = Array.from({ length: bins }, (_, i) => ({
    label:    ((min + i * step) * 100).toFixed(2) + '%',
    count:    0,
    positive: (min + i * step) >= 0,
  }));
  returns.forEach(r => {
    const idx = Math.min(Math.floor((r - min) / step), bins - 1);
    buckets[idx].count++;
  });
  return buckets;
}

export default function PerformancePage() {
  const { trainedTicker, trainedDateRange, performance, modelStatus } = useAppStore();

  const portfolioReturns  = performance?.portfolio_returns  ?? [];
  const cumulativeReturns = performance?.cumulative_returns ?? [];
  const dates             = performance?.dates ?? [];

  const rollingSharpData = useMemo(() => {
    const values = computeRollingSharp(portfolioReturns);
    return dates.map((d, i) => ({
      date:   new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      sharpe: isNaN(values[i]) ? null : parseFloat(values[i].toFixed(4)),
    })).filter((_, i) => i >= 30);
  }, [portfolioReturns, dates]);

  const drawdownData = useMemo(() => {
    const values = computeDrawdown(cumulativeReturns);
    return dates.map((d, i) => ({
      date: new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      dd:   parseFloat((values[i] * 100).toFixed(2)),
    }));
  }, [cumulativeReturns, dates]);

  const distributionData = useMemo(
    () => computeReturnsBins(portfolioReturns),
    [portfolioReturns]
  );

  const exportCSV = () => {
    if (!performance) return;
    const header = 'Date,TD3 Daily Return,TD3 Cumulative,Baseline Daily,Baseline Cumulative,Action\n';
    const rows = performance.dates.map((d, i) =>
      `${d},${performance.portfolio_returns[i].toFixed(6)},${performance.cumulative_returns[i].toFixed(6)},${performance.baseline_returns[i].toFixed(6)},${performance.baseline_cumulative[i].toFixed(6)},${performance.actions[i].toFixed(4)}`
    ).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = `${trainedTicker || 'td3'}_performance.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  if (modelStatus !== 'ready' || !performance) {
    return (
      <div className="space-y-8 animate-in fade-in duration-700">
        <h1 className="text-3xl font-bold tracking-tight">Performance Report</h1>
        {modelStatus === 'training' ? (
          <div className="grid grid-cols-12 gap-6">
            <div className="col-span-4"><SkeletonCard className="h-64" /></div>
            <div className="col-span-8"><SkeletonCard className="h-64" /></div>
          </div>
        ) : (
          <div className="p-8 rounded-xl bg-surface-container-low border border-border/10 text-center text-muted">
            No model trained yet. Hit <span className="text-blue font-semibold">Train Model</span> to get started.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Performance Report</h1>
          <div className="flex gap-2 items-center mt-2">
            <Badge variant="primary">{trainedTicker || '—'}</Badge>
            <Badge variant="outline">{trainedDateRange || '—'}</Badge>
          </div>
        </div>
        <button
          onClick={exportCSV}
          className="flex items-center gap-2 px-4 py-2 bg-surface-container-low border border-border/10 rounded-xl hover:bg-surface-container-highest transition-colors text-sm font-medium"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      {/* ── Metrics + main chart ── */}
      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-4">
          <MetricsGrid />
        </div>
        <div className="col-span-12 lg:col-span-8">
          <PerformanceChart />
        </div>
      </div>

      {/* ── Three analytics charts ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

        {/* Returns Distribution */}
        <div className="bg-surface-container-low rounded-xl p-6 ghost-border h-64 flex flex-col">
          <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-4">Returns Distribution</h3>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distributionData} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
                <XAxis dataKey="label" hide />
                <YAxis hide />
                <Tooltip
                  {...TOOLTIP_STYLE}
                  formatter={(v: number) => [v, 'Days']}
                  labelFormatter={(l) => `Return: ${l}`}
                />
                <Bar dataKey="count" radius={[2, 2, 0, 0]}>
                  {distributionData.map((entry, i) => (
                    <Cell key={i} fill={entry.positive ? '#10B981' : '#EF4444'} fillOpacity={0.7} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-between mt-2 text-[10px] font-mono text-muted">
            <span>{distributionData[0]?.label}</span>
            <span>0%</span>
            <span>{distributionData[distributionData.length - 1]?.label}</span>
          </div>
        </div>

        {/* Rolling Sharpe */}
        <div className="bg-surface-container-low rounded-xl p-6 ghost-border h-64 flex flex-col">
          <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-4">Rolling Sharpe (30D)</h3>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rollingSharpData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2A3A" vertical={false} />
                <XAxis dataKey="date" hide />
                <YAxis tick={{ fill: '#9CA3AF', fontSize: 9 }} tickLine={false} axisLine={false} />
                <ReferenceLine y={0} stroke="#374151" strokeDasharray="3 2" />
                <ReferenceLine y={1} stroke="#10B981" strokeDasharray="3 2" strokeOpacity={0.4} />
                <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => [v?.toFixed(4), 'Sharpe']} />
                <Line
                  type="monotone" dataKey="sharpe" dot={false} strokeWidth={2}
                  stroke="#10B981"
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Drawdown */}
        <div className="bg-surface-container-low rounded-xl p-6 ghost-border h-64 flex flex-col">
          <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-4">Drawdown Over Time</h3>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={drawdownData}>
                <defs>
                  <linearGradient id="ddGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#EF4444" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#EF4444" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2A3A" vertical={false} />
                <XAxis dataKey="date" hide />
                <YAxis tick={{ fill: '#9CA3AF', fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={v => `${v.toFixed(1)}%`} />
                <ReferenceLine y={0} stroke="#374151" />
                <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => [`${v.toFixed(2)}%`, 'Drawdown']} />
                <Area type="monotone" dataKey="dd" stroke="#EF4444" strokeWidth={1.5} fill="url(#ddGrad)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

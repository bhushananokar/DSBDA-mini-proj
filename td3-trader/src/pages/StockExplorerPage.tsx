import React, { useEffect, useState, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useStockData } from '../hooks/useStockData';
import { useAppStore } from '../store/useAppStore';
import Badge from '../components/shared/Badge';
import SkeletonCard from '../components/shared/SkeletonCard';
import { Search, Download, TrendingUp, TrendingDown } from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
} from 'recharts';

const TOOLTIP_STYLE = {
  contentStyle: { backgroundColor: '#1B1F2C', border: '1px solid #1E2A3A', borderRadius: '8px' },
  itemStyle: { fontSize: '12px' },
  labelStyle: { fontSize: '10px', color: '#9CA3AF', marginBottom: '4px' },
};

const ROWS_PER_PAGE = 20;

function fmtVol(v: number) {
  if (v >= 1e9) return (v / 1e9).toFixed(1) + 'B';
  if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e3) return (v / 1e3).toFixed(0) + 'K';
  return v.toString();
}

export default function StockExplorerPage() {
  const { ticker } = useParams<{ ticker: string }>();
  const { activeTicker, setActiveTicker } = useAppStore();
  const { data, loading, error, fetchStock } = useStockData();

  const [startDate, setStartDate] = useState('2022-01-01');
  const [endDate,   setEndDate]   = useState('2023-01-01');
  const [search,    setSearch]    = useState('');
  const [page,      setPage]      = useState(1);

  const resolvedTicker = (ticker || activeTicker).toUpperCase();

  useEffect(() => {
    setActiveTicker(resolvedTicker);
    fetchStock(resolvedTicker, startDate, endDate);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedTicker]);

  const handleApply = () => {
    setPage(1);
    fetchStock(resolvedTicker, startDate, endDate);
  };

  // ── Derived stats ────────────────────────────────────────────────────────
  const lastClose   = data ? data.close[data.close.length - 1] : null;
  const prevClose   = data ? data.close[data.close.length - 2] : null;
  const dailyChange = lastClose && prevClose ? ((lastClose - prevClose) / prevClose) * 100 : null;
  const lastVol     = data ? data.volume[data.volume.length - 1] : null;
  const avgVol      = data ? data.volume.reduce((a, b) => a + b, 0) / data.volume.length : null;
  const volChange   = lastVol && avgVol ? ((lastVol - avgVol) / avgVol) * 100 : null;
  const hi52        = data ? Math.max(...data.high) : null;
  const lo52        = data ? Math.min(...data.low)  : null;
  const rangePos    = hi52 && lo52 && lastClose
    ? ((lastClose - lo52) / (hi52 - lo52)) * 100 : 50;

  // ── Chart data ───────────────────────────────────────────────────────────
  const priceChartData = useMemo(() => data
    ? data.dates.map((d, i) => ({
        date:  new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        close: data.close[i],
      }))
    : [], [data]);

  const rsiChartData = useMemo(() => data
    ? data.dates.map((d, i) => ({
        date: new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        RSI:  data.indicators.RSI[i],
      }))
    : [], [data]);

  // ── Table ────────────────────────────────────────────────────────────────
  const tableRows = useMemo(() => {
    if (!data) return [];
    return data.dates.map((d, i) => ({
      date:   d,
      open:   data.open[i],
      high:   data.high[i],
      low:    data.low[i],
      close:  data.close[i],
      volume: data.volume[i],
      rsi:    data.indicators.RSI[i],
      trend:  i > 0 && data.close[i] >= data.close[i - 1] ? 'up' : 'down',
    })).reverse();
  }, [data]);

  const filtered = useMemo(() =>
    tableRows.filter(r => r.date.includes(search)),
    [tableRows, search]);

  const totalPages = Math.ceil(filtered.length / ROWS_PER_PAGE);
  const pageRows   = filtered.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

  const downloadCSV = () => {
    if (!data) return;
    const header = 'Date,Open,High,Low,Close,Volume,RSI\n';
    const rows = tableRows.map(r =>
      `${r.date},${r.open.toFixed(2)},${r.high.toFixed(2)},${r.low.toFixed(2)},${r.close.toFixed(2)},${r.volume},${r.rsi?.toFixed(2) ?? ''}`
    ).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = `${resolvedTicker}_data.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-surface-container-low flex items-center justify-center border border-border/10">
            <span className="text-2xl font-bold text-blue">{resolvedTicker[0]}</span>
          </div>
          <div>
            <div className="flex items-center gap-3">
              <Badge variant="secondary">{resolvedTicker}</Badge>
              <h1 className="text-2xl font-bold tracking-tight">Market Explorer</h1>
            </div>
            <p className="text-muted text-sm mt-1">Historical OHLCV + Technical Indicators</p>
          </div>
        </div>

        {/* Date range controls */}
        <div className="flex items-center gap-2">
          <input
            type="date" value={startDate}
            onChange={e => setStartDate(e.target.value)}
            className="bg-surface-container-low border border-border/20 rounded-lg py-2 px-3 text-xs font-mono focus:ring-1 focus:ring-blue"
          />
          <span className="text-muted text-xs">to</span>
          <input
            type="date" value={endDate}
            onChange={e => setEndDate(e.target.value)}
            className="bg-surface-container-low border border-border/20 rounded-lg py-2 px-3 text-xs font-mono focus:ring-1 focus:ring-blue"
          />
          <button
            onClick={handleApply}
            className="px-4 py-2 bg-blue text-white rounded-lg text-xs font-bold hover:bg-blue-600 transition-colors"
          >
            Apply
          </button>
        </div>
      </div>

      {/* ── Stats row ── */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[0, 1, 2].map(i => <SkeletonCard key={i} />)}
        </div>
      ) : error ? (
        <div className="p-4 rounded-xl bg-red/10 border border-red/20 text-red text-sm">{error}</div>
      ) : data && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-surface-container-low rounded-xl p-6 ghost-border">
            <p className="text-[10px] font-bold text-muted uppercase tracking-widest mb-2">Last Close</p>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-mono font-bold tracking-tighter">${lastClose?.toFixed(2)}</span>
              {dailyChange !== null && (
                <span className={`text-sm font-mono font-medium ${dailyChange >= 0 ? 'text-green' : 'text-red'}`}>
                  {dailyChange >= 0 ? '+' : ''}{dailyChange.toFixed(2)}%
                </span>
              )}
            </div>
          </div>

          <div className="bg-surface-container-low rounded-xl p-6 ghost-border">
            <p className="text-[10px] font-bold text-muted uppercase tracking-widest mb-3">Price Range</p>
            <div className="flex justify-between items-baseline mb-2">
              <span className="font-mono text-sm text-muted">${lo52?.toFixed(2)}</span>
              <span className="font-mono text-sm text-muted">${hi52?.toFixed(2)}</span>
            </div>
            <div className="relative w-full h-2 bg-surface-container-highest rounded-full">
              <div className="absolute inset-y-0 bg-blue/30 rounded-full" style={{ left: 0, right: `${100 - rangePos}%` }} />
              <div
                className="absolute -top-1 w-4 h-4 bg-white rounded-full border-2 border-blue shadow-lg"
                style={{ left: `calc(${rangePos}% - 8px)` }}
              />
            </div>
          </div>

          <div className="bg-surface-container-low rounded-xl p-6 ghost-border">
            <p className="text-[10px] font-bold text-muted uppercase tracking-widest mb-2">Volume</p>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-mono font-bold tracking-tighter">{lastVol ? fmtVol(lastVol) : '—'}</span>
              {volChange !== null && (
                <span className={`text-sm font-mono font-medium ${volChange >= 0 ? 'text-green' : 'text-red'}`}>
                  {volChange >= 0 ? '+' : ''}{volChange.toFixed(1)}% vs avg
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Price chart ── */}
      {data && (
        <div className="bg-surface-container-low rounded-xl p-6 ghost-border h-[300px] flex flex-col">
          <h3 className="text-sm font-bold uppercase tracking-wider mb-4">Price History</h3>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={priceChartData}>
                <defs>
                  <linearGradient id="priceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#3B82F6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2A3A" vertical={false} />
                <XAxis dataKey="date" stroke="#9CA3AF" fontSize={10} tickLine={false} axisLine={false} minTickGap={30} />
                <YAxis stroke="#9CA3AF" fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => `$${v.toFixed(0)}`} domain={['auto', 'auto']} />
                <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => [`$${v.toFixed(2)}`, 'Close']} />
                <Area type="monotone" dataKey="close" stroke="#3B82F6" strokeWidth={2} fill="url(#priceGrad)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ── RSI chart ── */}
      {data && (
        <div className="bg-surface-container-low rounded-xl p-6 ghost-border h-[220px] flex flex-col">
          <h3 className="text-sm font-bold uppercase tracking-wider mb-4">RSI (14)</h3>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rsiChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2A3A" vertical={false} />
                <XAxis dataKey="date" stroke="#9CA3AF" fontSize={10} tickLine={false} axisLine={false} minTickGap={30} />
                <YAxis domain={[0, 100]} stroke="#9CA3AF" fontSize={10} tickLine={false} axisLine={false} />
                <ReferenceLine y={70} stroke="#EF4444" strokeDasharray="4 2" />
                <ReferenceLine y={30} stroke="#10B981" strokeDasharray="4 2" />
                <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => [v.toFixed(2), 'RSI']} />
                <Line type="monotone" dataKey="RSI" stroke="#F59E0B" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ── Data table ── */}
      <div className="bg-surface-container-low rounded-2xl border border-border/10 overflow-hidden">
        <div className="p-6 border-b border-border/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold uppercase tracking-wider">Historical Data</h3>
            <p className="text-[10px] text-muted font-mono uppercase">{filtered.length} records</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted w-4 h-4" />
              <input
                className="bg-surface-container-highest border-none rounded-lg py-2 pl-10 pr-4 text-xs font-mono focus:ring-1 focus:ring-blue w-48"
                placeholder="Filter by date…"
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1); }}
              />
            </div>
            <button
              onClick={downloadCSV}
              className="flex items-center gap-2 bg-blue/10 text-blue px-4 py-2 rounded-lg text-xs font-semibold hover:bg-blue/20 transition-all border border-blue/20"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-high/50 border-y border-border/5">
              <tr>
                {['Date', 'Open', 'High', 'Low', 'Close', 'Volume', 'RSI', 'Trend'].map(h => (
                  <th key={h} className="px-6 py-4 text-[10px] font-bold text-muted uppercase tracking-widest font-mono">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="text-sm">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-border/5">
                    {Array.from({ length: 8 }).map((_, j) => (
                      <td key={j} className="px-6 py-4">
                        <div className="h-3 bg-border/40 rounded animate-pulse w-16" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : pageRows.map((row, i) => (
                <tr key={i} className="hover:bg-surface-container-high transition-colors border-b border-border/5">
                  <td className="px-6 py-4 font-mono text-muted text-xs">{row.date}</td>
                  <td className="px-6 py-4 font-mono text-muted">{row.open.toFixed(2)}</td>
                  <td className="px-6 py-4 font-mono text-green">{row.high.toFixed(2)}</td>
                  <td className="px-6 py-4 font-mono text-red">{row.low.toFixed(2)}</td>
                  <td className="px-6 py-4 font-mono font-bold text-text">{row.close.toFixed(2)}</td>
                  <td className="px-6 py-4 font-mono text-muted">{fmtVol(row.volume)}</td>
                  <td className={`px-6 py-4 font-mono ${!row.rsi ? 'text-muted' : row.rsi > 70 ? 'text-red' : row.rsi < 30 ? 'text-green' : 'text-text'}`}>
                    {row.rsi?.toFixed(1) ?? '—'}
                  </td>
                  <td className="px-6 py-4">
                    {row.trend === 'up'
                      ? <TrendingUp className="w-4 h-4 text-green mx-auto" />
                      : <TrendingDown className="w-4 h-4 text-red mx-auto" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-border/10">
            <span className="text-xs text-muted font-mono">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                disabled={page === 1}
                onClick={() => setPage(p => p - 1)}
                className="px-3 py-1.5 text-xs rounded-lg bg-surface-container-highest disabled:opacity-30 hover:bg-border/40 transition-colors"
              >
                Prev
              </button>
              <button
                disabled={page === totalPages}
                onClick={() => setPage(p => p + 1)}
                className="px-3 py-1.5 text-xs rounded-lg bg-surface-container-highest disabled:opacity-30 hover:bg-border/40 transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

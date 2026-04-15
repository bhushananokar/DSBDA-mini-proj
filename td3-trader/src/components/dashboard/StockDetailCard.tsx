import React from 'react';
import { useAppStore } from '../../store/useAppStore';
import { usePredict } from '../../hooks/usePredict';
import Badge from '../shared/Badge';
import { TrendingUp, TrendingDown, Minus, Loader2 } from 'lucide-react';

export default function StockDetailCard() {
  const { activeTicker, prediction } = useAppStore();
  const { loading, error } = usePredict();

  const signalColors = {
    BUY: 'secondary',
    SELL: 'tertiary',
    HOLD: 'outline',
  } as const;

  const signalIcons = {
    BUY: <TrendingUp className="w-4 h-4" />,
    SELL: <TrendingDown className="w-4 h-4" />,
    HOLD: <Minus className="w-4 h-4" />,
  };

  return (
    <div className="bg-surface-container-low rounded-xl p-6 ghost-border space-y-6">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-surface-container-highest flex items-center justify-center border border-border/10">
          <span className="text-xl font-bold text-blue">{activeTicker[0]}</span>
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold">{activeTicker}</h2>
            <Badge variant="outline">NASDAQ</Badge>
          </div>
          <p className="text-xs text-muted font-mono mt-0.5">Last Price: ${prediction?.last_price?.toFixed(2) || '---'}</p>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-surface-container-highest border border-border/10 space-y-4">
        <div className="flex justify-between items-center">
          <span className="text-[10px] font-bold text-muted uppercase tracking-widest">Current Signal</span>
          {loading ? (
            <Loader2 className="w-3 h-3 text-muted animate-spin" />
          ) : error ? (
            <span className="text-[10px] font-mono text-red-400">Error</span>
          ) : prediction ? (
            <Badge variant={signalColors[prediction.signal]} className="flex items-center gap-1">
              {signalIcons[prediction.signal]}
              {prediction.signal}
            </Badge>
          ) : (
            <span className="text-[10px] font-mono text-muted">—</span>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-bold text-muted uppercase tracking-widest">Confidence</span>
            <span className="text-xs font-bold font-mono">{((prediction?.confidence || 0) * 100).toFixed(1)}%</span>
          </div>
          <div className="h-1.5 w-full bg-surface-container-low rounded-full overflow-hidden">
            <div 
              className="h-full bg-blue transition-all duration-1000" 
              style={{ width: `${(prediction?.confidence || 0) * 100}%` }} 
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="p-3 rounded-lg bg-surface-container-highest/50 border border-border/5">
          <p className="text-[9px] font-bold text-muted uppercase tracking-widest mb-1">Action Value</p>
          <p className="text-sm font-bold font-mono">{prediction?.action?.toFixed(4) || '0.0000'}</p>
        </div>
        <div className="p-3 rounded-lg bg-surface-container-highest/50 border border-border/5">
          <p className="text-[9px] font-bold text-muted uppercase tracking-widest mb-1">Risk Level</p>
          <p className="text-sm font-bold font-mono text-amber">MODERATE</p>
        </div>
      </div>
    </div>
  );
}

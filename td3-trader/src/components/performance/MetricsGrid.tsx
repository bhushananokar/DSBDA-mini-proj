import React, { useMemo } from 'react';
import { useAppStore } from '../../store/useAppStore';
import MetricCard from '../dashboard/MetricCard';
import { TrendingUp, Activity, TrendingDown, Target, BarChart2, Percent } from 'lucide-react';

function computeSortino(returns: number[], rfAnnual = 0.02): number {
  if (returns.length < 2) return NaN;
  const excess   = returns.map(r => r - rfAnnual / 252);
  const downside = excess.filter(r => r < 0);
  if (downside.length === 0) return NaN;
  const mean = excess.reduce((a, b) => a + b, 0) / excess.length;
  const std  = Math.sqrt(downside.map(r => r * r).reduce((a, b) => a + b, 0) / downside.length);
  return std === 0 ? NaN : (mean / std) * Math.sqrt(252);
}

function computeAnnualised(cumReturns: number[], nDays: number): number {
  const total = 1 + (cumReturns[cumReturns.length - 1] ?? 0);
  if (total <= 0) return NaN;
  const years = nDays / 252;
  return total ** (1 / years) - 1;
}

function computeWinRate(returns: number[]): number {
  if (returns.length === 0) return NaN;
  return returns.filter(r => r > 0).length / returns.length;
}

export default function MetricsGrid() {
  const { metrics, performance } = useAppStore();

  const returns  = performance?.portfolio_returns  ?? [];
  const cumRet   = performance?.cumulative_returns ?? [];

  const sortino    = useMemo(() => computeSortino(returns),                   [returns]);
  const annualised = useMemo(() => computeAnnualised(cumRet, returns.length), [cumRet, returns]);
  const winRate    = useMemo(() => computeWinRate(returns),                   [returns]);

  return (
    <div className="grid grid-cols-2 gap-4">
      <MetricCard
        title="Total Return"
        value={(metrics?.total_return ?? 0) * 100}
        suffix="%"
        icon={<TrendingUp className="text-green w-4 h-4" />}
      />
      <MetricCard
        title="Annual Return"
        value={isNaN(annualised) ? 0 : annualised * 100}
        suffix="%"
        icon={<Percent className="text-blue w-4 h-4" />}
      />
      <MetricCard
        title="Sharpe Ratio"
        value={metrics?.sharpe_ratio ?? 0}
        decimals={4}
        icon={<Activity className="text-blue w-4 h-4" />}
      />
      <MetricCard
        title="Sortino Ratio"
        value={isNaN(sortino) ? 0 : sortino}
        decimals={4}
        icon={<Activity className="text-green w-4 h-4" />}
      />
      <MetricCard
        title="Max Drawdown"
        value={(metrics?.max_drawdown ?? 0) * 100}
        suffix="%"
        icon={<TrendingDown className="text-red w-4 h-4" />}
        variant="danger"
      />
      <MetricCard
        title="Win Rate"
        value={isNaN(winRate) ? 0 : winRate * 100}
        suffix="%"
        icon={<Target className="text-amber w-4 h-4" />}
      />
      <MetricCard
        title="Baseline Return"
        value={(metrics?.baseline_total_return ?? 0) * 100}
        suffix="%"
        icon={<BarChart2 className="text-muted w-4 h-4" />}
      />
      <MetricCard
        title="Trading Days"
        value={returns.length}
        decimals={0}
        icon={<Activity className="text-muted w-4 h-4" />}
      />
    </div>
  );
}

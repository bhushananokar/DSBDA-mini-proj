import React from 'react';
import { useAppStore } from '../store/useAppStore';
import MetricCard from '../components/dashboard/MetricCard';
import PerformanceChart from '../components/dashboard/PerformanceChart';
import ActionsChart from '../components/dashboard/ActionsChart';
import IndicatorsChart from '../components/dashboard/IndicatorsChart';
import StockDetailCard from '../components/dashboard/StockDetailCard';
import FeatureImportanceChart from '../components/dashboard/FeatureImportanceChart';
import { TrendingUp, TrendingDown, Activity, Target } from 'lucide-react';

export default function DashboardPage() {
  const { modelStatus, metrics, prediction } = useAppStore();

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Trading Dashboard</h1>
          <p className="text-muted text-sm mt-1">LightGBM ensemble — momentum + volatility features.</p>
        </div>
        <div className="flex items-center gap-3">
          {modelStatus === 'ready' && (
            <span className="text-[10px] font-bold uppercase tracking-widest text-amber px-2 py-1 rounded bg-amber/10 border border-amber/20">
              Out-of-sample · Test Set (20%)
            </span>
          )}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container-low border border-border/10">
            <div className={`w-2 h-2 rounded-full ${modelStatus === 'ready' ? 'bg-green animate-pulse' : 'bg-amber'}`} />
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted">
              Model: {modelStatus}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <MetricCard
          title="Total Return"
          value={(metrics?.total_return || 0) * 100}
          suffix="%"
          icon={<TrendingUp className="text-green w-4 h-4" />}
          trend={metrics?.total_return
            ? (metrics.total_return > metrics.baseline_total_return ? 'up' : 'down')
            : 'neutral'}
        />
        <MetricCard
          title="Sharpe Ratio"
          value={metrics?.sharpe_ratio || 0}
          decimals={4}
          icon={<Activity className="text-blue w-4 h-4" />}
        />
        <MetricCard
          title="Max Drawdown"
          value={(metrics?.max_drawdown || 0) * 100}
          suffix="%"
          icon={<TrendingDown className="text-red w-4 h-4" />}
          variant="danger"
        />
        <MetricCard
          title="Signal Confidence"
          value={(prediction?.confidence || 0) * 100}
          suffix="%"
          icon={<Target className="text-amber w-4 h-4" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-8">
          <PerformanceChart />
          <ActionsChart />
          <FeatureImportanceChart />
        </div>
        <div className="lg:col-span-4 space-y-8">
          <StockDetailCard />
          <IndicatorsChart />
        </div>
      </div>
    </div>
  );
}

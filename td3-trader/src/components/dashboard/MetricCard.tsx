import React from 'react';
import { cn } from '../../lib/utils';
import CountUpNumber from '../shared/CountUpNumber';

interface MetricCardProps {
  title: string;
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  icon?: React.ReactNode;
  trend?: 'up' | 'down' | 'neutral';
  variant?: 'default' | 'danger' | 'success';
}

export default function MetricCard({ title, value, prefix, suffix, decimals = 2, icon, trend, variant = 'default' }: MetricCardProps) {
  return (
    <div className="bg-surface-container-low rounded-xl p-6 ghost-border relative overflow-hidden group">
      <div className="absolute top-0 right-0 w-24 h-24 bg-blue/5 rounded-full blur-3xl -mr-12 -mt-12 group-hover:opacity-100 opacity-50 transition-opacity" />
      
      <div className="flex items-center justify-between mb-4">
        <span className="text-[10px] font-bold text-muted uppercase tracking-widest font-mono">{title}</span>
        <div className="p-2 rounded-lg bg-surface-container-highest border border-border/10">
          {icon}
        </div>
      </div>

      <div className="flex items-baseline gap-2">
        <span className={cn(
          "text-3xl font-bold tracking-tighter font-mono",
          variant === 'danger' ? 'text-red' : variant === 'success' ? 'text-green' : 'text-text'
        )}>
          <CountUpNumber value={value} prefix={prefix} suffix={suffix} decimals={decimals} />
        </span>
        {trend && (
          <span className={cn(
            "text-xs font-bold font-mono",
            trend === 'up' ? 'text-green' : trend === 'down' ? 'text-red' : 'text-muted'
          )}>
            {trend === 'up' ? '↑' : trend === 'down' ? '↓' : '→'}
          </span>
        )}
      </div>
    </div>
  );
}

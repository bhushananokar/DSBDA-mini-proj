import React from 'react';
import { NavLink } from 'react-router-dom';
import { Activity, LayoutDashboard, BarChart3, Settings, Play, Loader2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { cn } from '../../lib/utils';

export default function TopBar() {
  const { toggleDrawer, modelStatus, trainingProgress } = useAppStore();
  const isTraining = modelStatus === 'training';

  return (
    <header className="fixed top-0 w-full z-50 glass-panel flex flex-col">
      <div className="h-16 flex items-center justify-between px-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue/10 flex items-center justify-center border border-blue/20">
            <Activity className="text-blue w-6 h-6" />
          </div>
          <span className="text-xl font-bold tracking-tight uppercase">TD3 Trader</span>
        </div>

        <nav className="hidden md:flex items-center gap-2">
          <NavLink
            to="/"
            className={({ isActive }) =>
              cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all",
                isActive ? "bg-blue/10 text-blue" : "text-muted hover:text-text hover:bg-surface-container-highest"
              )
            }
          >
            <div className="flex items-center gap-2">
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
            </div>
          </NavLink>
          <NavLink
            to="/performance"
            className={({ isActive }) =>
              cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all",
                isActive ? "bg-blue/10 text-blue" : "text-muted hover:text-text hover:bg-surface-container-highest"
              )
            }
          >
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4" />
              Performance
            </div>
          </NavLink>
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all",
                isActive ? "bg-blue/10 text-blue" : "text-muted hover:text-text hover:bg-surface-container-highest"
              )
            }
          >
            <div className="flex items-center gap-2">
              <Settings className="w-4 h-4" />
              Settings
            </div>
          </NavLink>
        </nav>

        {isTraining ? (
          <div className="flex items-center gap-3">
            <Loader2 className="w-4 h-4 text-blue animate-spin" />
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-blue font-mono">Training LightGBM</p>
              {trainingProgress && (
                <p className="text-[10px] text-muted font-mono">
                  Tree {trainingProgress.episode}/{trainingProgress.total_episodes} · {trainingProgress.pct}%
                </p>
              )}
            </div>
          </div>
        ) : (
          <button
            onClick={toggleDrawer}
            className="px-5 py-2 rounded-lg bg-gradient-to-br from-blue to-blue-700 text-white font-semibold text-sm shadow-lg shadow-blue/20 active:scale-95 transition-all flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            Train Model
          </button>
        )}
      </div>

      {isTraining && (
        <div className="h-1 w-full bg-surface-container-highest relative overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-blue transition-all duration-700"
            style={{ width: `${trainingProgress?.pct ?? 0}%` }}
          />
          {!trainingProgress && (
            <div className="absolute inset-0 bg-blue/40 animate-pulse" />
          )}
        </div>
      )}
    </header>
  );
}

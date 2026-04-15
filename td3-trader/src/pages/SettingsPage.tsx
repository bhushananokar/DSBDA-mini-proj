import React from 'react';
import { Save, Shield, Bell, Cpu, Globe } from 'lucide-react';

export default function SettingsPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">System Settings</h1>
        <p className="text-muted text-sm mt-1">Configure your trading environment and model defaults.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <aside className="space-y-1">
          {[
            { icon: Globe, label: 'General' },
            { icon: Cpu, label: 'Model Engine' },
            { icon: Bell, label: 'Notifications' },
            { icon: Shield, label: 'Security' },
          ].map((item, i) => (
            <button
              key={i}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                i === 0 ? 'bg-blue/10 text-blue' : 'text-muted hover:text-text hover:bg-surface-container-low'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </aside>

        <div className="md:col-span-2 space-y-6">
          <section className="bg-surface-container-low rounded-2xl p-6 ghost-border space-y-6">
            <h3 className="text-sm font-bold uppercase tracking-wider">Trading Environment</h3>
            
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-muted uppercase tracking-widest font-mono">Default Ticker</label>
                <input 
                  className="w-full bg-surface-container-highest border-none rounded-lg py-3 px-4 font-mono text-sm focus:ring-1 focus:ring-blue" 
                  defaultValue="AAPL" 
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-muted uppercase tracking-widest font-mono">Base Currency</label>
                <select className="w-full bg-surface-container-highest border-none rounded-lg py-3 px-4 font-mono text-sm focus:ring-1 focus:ring-blue">
                  <option>USD - US Dollar</option>
                  <option>EUR - Euro</option>
                  <option>GBP - British Pound</option>
                </select>
              </div>

              <div className="flex items-center justify-between p-4 bg-surface-container-highest rounded-xl border border-border/5">
                <div>
                  <p className="text-sm font-bold">Auto-Execute Signals</p>
                  <p className="text-xs text-muted">Automatically place trades based on model signals.</p>
                </div>
                <div className="w-10 h-5 bg-surface-container-low rounded-full relative cursor-pointer">
                  <div className="absolute left-1 top-1 w-3 h-3 bg-muted rounded-full" />
                </div>
              </div>
            </div>
          </section>

          <section className="bg-surface-container-low rounded-2xl p-6 ghost-border space-y-6">
            <h3 className="text-sm font-bold uppercase tracking-wider">API Configuration</h3>
            
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-muted uppercase tracking-widest font-mono">Backend URL</label>
                <input 
                  className="w-full bg-surface-container-highest border-none rounded-lg py-3 px-4 font-mono text-sm focus:ring-1 focus:ring-blue" 
                  defaultValue="http://localhost:8000" 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-muted uppercase tracking-widest font-mono">Polling Interval (ms)</label>
                <input 
                  type="number"
                  className="w-full bg-surface-container-highest border-none rounded-lg py-3 px-4 font-mono text-sm focus:ring-1 focus:ring-blue" 
                  defaultValue="3000" 
                />
              </div>
            </div>
          </section>

          <div className="flex justify-end">
            <button className="flex items-center gap-2 px-8 py-3 bg-blue text-white rounded-xl font-bold shadow-xl shadow-blue/20 hover:bg-blue-600 transition-all">
              <Save className="w-4 h-4" />
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

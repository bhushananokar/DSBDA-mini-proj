import React, { useState } from 'react';
import { X, Play, Settings2, Cpu, TrendingUp, Info } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { postTrain, TrainParams } from '../../api/endpoints';
import { motion, AnimatePresence } from 'motion/react';

const Tooltip = ({ text }: { text: string }) => (
  <span className="group relative inline-flex">
    <Info className="w-3 h-3 text-muted/50 ml-1 cursor-help" />
    <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-52 text-[10px] text-text bg-surface-container-highest border border-border/20 rounded-md p-2 opacity-0 group-hover:opacity-100 transition-opacity z-50 leading-relaxed">
      {text}
    </span>
  </span>
);

export default function TrainingDrawer() {
  const { drawerOpen, toggleDrawer, setModelStatus, resetResults, activeTicker } = useAppStore();
  const [params, setParams] = useState<TrainParams>({
    ticker:           activeTicker,
    start_date:       '2015-01-01',
    end_date:         '2024-01-01',
    n_estimators:     600,
    learning_rate:    0.04,
    num_leaves:       31,
    sensitivity:      25.0,
    dead_zone:        0.02,
    max_position:     0.95,
    transaction_cost: 0.001,
  });

  const handleTrain = async () => {
    resetResults();
    setModelStatus('training');
    toggleDrawer();
    try {
      await postTrain(params);
    } catch (error) {
      console.error(error);
      setModelStatus('error', 'Failed to start training');
    }
  };

  const field = (
    label: string,
    key: keyof TrainParams,
    tooltip: string,
    type: 'text' | 'number' | 'select' = 'number',
    options?: { value: number | string; label: string }[],
    step?: number,
  ) => (
    <div className="space-y-1.5">
      <label className="flex items-center text-[10px] font-bold text-muted uppercase tracking-widest font-mono">
        {label}
        <Tooltip text={tooltip} />
      </label>
      {type === 'select' ? (
        <select
          value={params[key] as string | number}
          onChange={e => setParams({ ...params, [key]: parseFloat(e.target.value) })}
          className="w-full bg-surface-container-highest border-none rounded-lg py-3 px-4 font-mono text-sm focus:ring-1 focus:ring-blue"
        >
          {options?.map(o => <option key={String(o.value)} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <input
          type={type}
          step={step}
          value={params[key] as string | number}
          onChange={e =>
            setParams({
              ...params,
              [key]: type === 'text' ? e.target.value : parseFloat(e.target.value) || e.target.value,
            })
          }
          className="w-full bg-surface-container-highest border-none rounded-lg py-3 px-4 font-mono text-sm focus:ring-1 focus:ring-blue"
        />
      )}
    </div>
  );

  return (
    <AnimatePresence>
      {drawerOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={toggleDrawer}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed right-0 top-0 h-full w-[420px] bg-surface-container-low z-[70] shadow-[-20px_0_80px_rgba(0,0,0,0.6)] flex flex-col"
          >
            {/* Header */}
            <div className="p-6 border-b border-border/10 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold">Model Training</h2>
                  <span className="text-[9px] font-bold uppercase tracking-widest text-blue px-1.5 py-0.5 rounded bg-blue/10 border border-blue/20">
                    LightGBM
                  </span>
                </div>
                <p className="text-xs text-muted font-mono uppercase tracking-widest mt-1">Gradient Boosting Ensemble</p>
              </div>
              <button onClick={toggleDrawer} className="p-2 hover:bg-surface-container-highest rounded-lg transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-8">

              {/* Core */}
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-blue">
                  <Settings2 className="w-4 h-4" />
                  <h3 className="text-xs font-bold uppercase tracking-wider">Data</h3>
                </div>
                <div className="space-y-4">
                  {field('Ticker', 'ticker', 'Stock symbol to train and evaluate on (e.g. AAPL, MSFT, TSLA)', 'text')}
                  <div className="grid grid-cols-2 gap-4">
                    {field('Start Date', 'start_date', 'Training window start. More history = richer patterns.', 'text')}
                    {field('End Date', 'end_date', 'Last date of data (80% train, 20% out-of-sample test).', 'text')}
                  </div>
                </div>
              </section>

              {/* Boosting */}
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-amber">
                  <Cpu className="w-4 h-4" />
                  <h3 className="text-xs font-bold uppercase tracking-wider">Boosting</h3>
                </div>
                <div className="space-y-4">
                  {field(
                    'Trees (n_estimators)',
                    'n_estimators',
                    'Number of boosting rounds per model. More trees = more capacity but slower. 800–1500 is a good range.',
                    'number', undefined, 100,
                  )}
                  {field(
                    'Learning Rate',
                    'learning_rate',
                    'Shrinkage applied to each tree contribution. Lower = needs more trees but generalises better.',
                    'select',
                    [
                      { value: 0.05,  label: '0.05  (Fast, fewer trees)' },
                      { value: 0.02,  label: '0.02  (Balanced — default)' },
                      { value: 0.01,  label: '0.01  (Slow, more trees)' },
                      { value: 0.005, label: '0.005 (Very slow, deep)' },
                    ],
                  )}
                  {field(
                    'Max Leaves (num_leaves)',
                    'num_leaves',
                    'Maximum leaves per tree. Higher = more complex patterns but risks overfitting. 20–63 is typical.',
                    'select',
                    [
                      { value: 15,  label: '15  (Simple)' },
                      { value: 31,  label: '31  (Default)' },
                      { value: 63,  label: '63  (Complex)' },
                      { value: 127, label: '127 (Very complex)' },
                    ],
                  )}
                </div>
              </section>

              {/* Signal tuning */}
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-green">
                  <TrendingUp className="w-4 h-4" />
                  <h3 className="text-xs font-bold uppercase tracking-wider">Signal Tuning</h3>
                </div>
                <div className="space-y-4">
                  {field(
                    'Sensitivity',
                    'sensitivity',
                    'Scales the predicted daily return into a position size via tanh(pred × sensitivity). Higher = more aggressive sizing. 10–30 works well.',
                    'number', undefined, 1,
                  )}
                  {field(
                    'Transaction Cost',
                    'transaction_cost',
                    'Penalty per unit of position change. Discourages flipping. 0.001 = 0.1% of position.',
                    'select',
                    [
                      { value: 0.0,   label: '0.000 (No cost)' },
                      { value: 0.001, label: '0.001 (Realistic — default)' },
                      { value: 0.002, label: '0.002 (Conservative)' },
                      { value: 0.005, label: '0.005 (High friction)' },
                    ],
                  )}
                </div>
              </section>

              {/* Info box */}
              <div className="rounded-xl bg-blue/5 border border-blue/10 p-4 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-blue">How it works</p>
                <p className="text-[11px] text-muted leading-relaxed">
                  Two LightGBM models are trained on 40+ technical features: a <span className="text-text">regressor</span> predicts next-day return magnitude, and a <span className="text-text">classifier</span> predicts direction probability.
                  Their signals are blended into a position in [−1, 1]. Only the held-out <span className="text-text">last 20% of data</span> is ever used for evaluation.
                </p>
              </div>
            </div>

            <div className="p-6 border-t border-border/10">
              <button
                onClick={handleTrain}
                className="w-full py-4 rounded-xl bg-blue text-white font-bold text-sm shadow-xl shadow-blue/20 hover:bg-blue-600 transition-all flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                TRAIN MODEL
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

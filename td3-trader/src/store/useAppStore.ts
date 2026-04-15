import { create } from 'zustand';
import { ModelMetrics, PerformanceData, PredictionData, TrainingProgress } from '../api/endpoints';

interface AppState {
  // Model status
  modelStatus: "idle" | "training" | "ready" | "error";
  modelError: string | null;
  trainedTicker: string | null;
  trainedDateRange: string | null;
  metrics: ModelMetrics | null;
  trainingProgress: TrainingProgress | null;

  // Cached API results
  performance: PerformanceData | null;
  prediction: PredictionData | null;

  // UI state
  activeTicker: string;          // default "AAPL"
  drawerOpen: boolean;
  indicatorTab: "RSI" | "MACD" | "SMA" | "ATR";
  chartRange: "1M" | "3M" | "6M" | "1Y" | "ALL";

  // Actions
  setModelStatus: (status: "idle" | "training" | "ready" | "error", error?: string | null) => void;
  setMetrics: (m: ModelMetrics) => void;
  setPerformance: (p: PerformanceData) => void;
  setPrediction: (p: PredictionData) => void;
  setActiveTicker: (t: string) => void;
  setTrainedInfo: (ticker: string, dateRange: string) => void;
  setTrainingProgress: (p: TrainingProgress | null) => void;
  toggleDrawer: () => void;
  setChartRange: (r: "1M" | "3M" | "6M" | "1Y" | "ALL") => void;
  setIndicatorTab: (t: "RSI" | "MACD" | "SMA" | "ATR") => void;
  resetResults: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  modelStatus: "idle",
  modelError: null,
  trainedTicker: null,
  trainedDateRange: null,
  metrics: null,
  trainingProgress: null,

  performance: null,
  prediction: null,

  activeTicker: "AAPL",
  drawerOpen: false,
  indicatorTab: "RSI",
  chartRange: "6M",

  setModelStatus: (status, error = null) => set({ modelStatus: status, modelError: error }),
  setMetrics: (metrics) => set({ metrics }),
  setPerformance: (performance) => set({ performance }),
  setPrediction: (prediction) => set({ prediction }),
  setActiveTicker: (activeTicker) => set({ activeTicker }),
  setTrainedInfo: (ticker, dateRange) => set({ trainedTicker: ticker, trainedDateRange: dateRange }),
  setTrainingProgress: (trainingProgress) => set({ trainingProgress }),
  toggleDrawer: () => set((state) => ({ drawerOpen: !state.drawerOpen })),
  setChartRange: (chartRange) => set({ chartRange }),
  setIndicatorTab: (indicatorTab) => set({ indicatorTab }),
  // Clears cached results so fresh data is fetched after a new training run
  resetResults: () => set({ performance: null, prediction: null, metrics: null, trainingProgress: null }),
}));

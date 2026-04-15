import client from './client';

// ── SYSTEM ──────────────────────────────────────────────────────────────────
export async function getHealth(): Promise<{ status: string; device: string }> {
  const response = await client.get('/api/health');
  return response.data;
}

// ── TRAINING ────────────────────────────────────────────────────────────────
export interface TrainParams {
  ticker: string;
  start_date: string;       // "YYYY-MM-DD"
  end_date: string;
  n_estimators: number;     // 100–3000
  learning_rate: number;    // boosting shrinkage
  num_leaves: number;       // 8–256
  sensitivity: number;      // 1–100 — scales predicted return to position size
  dead_zone: number;        // 0.0–0.5 — min confidence before taking position
  max_position: number;     // 0.0–1.0 — max long position size
  transaction_cost: number; // 0.0–0.05
}

export async function postTrain(params: TrainParams): Promise<{ message: string }> {
  const response = await client.post('/api/train', params);
  return response.data;
}

// ── STATUS ───────────────────────────────────────────────────────────────────
export interface ModelMetrics {
  total_return: number;
  sharpe_ratio: number;
  max_drawdown: number;
  baseline_total_return: number;
}

export interface TrainingProgress {
  episode: number;
  total_episodes: number;
  pct: number;
}

export interface StatusResponse {
  status: "idle" | "training" | "ready" | "error";
  error: string | null;
  elapsed_seconds?: number;
  ticker?: string;
  date_range?: string;
  metrics?: ModelMetrics;
  progress?: TrainingProgress;
}

export async function getStatus(): Promise<StatusResponse> {
  const response = await client.get('/api/status');
  return response.data;
}

// ── ANALYTICS ────────────────────────────────────────────────────────────────
export interface PerformanceData {
  ticker: string;
  dates: string[];
  cumulative_returns: number[];
  baseline_cumulative: number[];
  portfolio_returns: number[];
  baseline_returns: number[];
  actions: number[];
  prices: number[];
}

export async function getPerformance(): Promise<PerformanceData> {
  const response = await client.get('/api/performance');
  return response.data;
}

export interface CompareData {
  ticker: string;
  dates: string[];
  td3: { cumulative_returns: number[]; total_return: number; sharpe_ratio: number; max_drawdown: number };
  baseline: { cumulative_returns: number[]; total_return: number };
}

export async function getCompare(): Promise<CompareData> {
  const response = await client.get('/api/compare');
  return response.data;
}

export async function getMetrics(): Promise<{ ticker: string; start: string; end: string; metrics: ModelMetrics }> {
  const response = await client.get('/api/metrics');
  return response.data;
}

export async function getActions(): Promise<{ ticker: string; dates: string[]; actions: number[]; prices: number[] }> {
  const response = await client.get('/api/actions');
  return response.data;
}

// ── PREDICTION ───────────────────────────────────────────────────────────────
export interface PredictionData {
  ticker: string;
  action: number;        // -1 to 1
  signal: "BUY" | "SELL" | "HOLD";
  confidence: number;    // 0 to 1;
  last_price: number;
}

export async function getPredict(): Promise<PredictionData> {
  const response = await client.get('/api/predict');
  return response.data;
}

// ── STOCK DATA ────────────────────────────────────────────────────────────────
export interface StockData {
  ticker: string;
  dates: string[];
  open: number[];
  high: number[];
  low: number[];
  close: number[];
  volume: number[];
  indicators: {
    SMA_20: number[];
    SMA_50: number[];
    RSI: number[];
    MACD: number[];
    ATR: number[];
  };
}

export async function getStock(ticker: string, startDate: string, endDate: string): Promise<StockData> {
  const response = await client.get(`/api/stock/${ticker}`, {
    params: { start_date: startDate, end_date: endDate },
  });
  return response.data;
}

export interface IndicatorData {
  ticker: string;
  dates: string[];
  close: number[];
  SMA_20: number[];
  SMA_50: number[];
  RSI: number[];
  MACD: number[];
  ATR: number[];
}

export interface FeatureImportanceData {
  ticker: string;
  features: { name: string; importance: number }[];
}

export async function getFeatureImportance(): Promise<FeatureImportanceData> {
  const response = await client.get('/api/feature-importance');
  return response.data;
}

export async function getIndicators(ticker: string, startDate: string, endDate: string): Promise<IndicatorData> {
  const response = await client.get(`/api/indicators/${ticker}`, {
    params: { start_date: startDate, end_date: endDate },
  });
  return response.data;
}

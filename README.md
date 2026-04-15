# TD3 Trader — LightGBM Walk-Forward Ensemble

A full-stack algorithmic trading research platform. A **LightGBM ensemble** (walk-forward, retrained every 60 days) generates position signals from 40+ technical features. A **FastAPI** backend serves the model and data. A **React/TypeScript** dashboard visualises everything in real time.

---

## Architecture

```
Trader/
├── main.py            # FastAPI backend — all REST endpoints
├── model.py           # WalkForwardEnsemble, feature engineering, metrics
├── requirements.txt   # Python dependencies
└── td3-trader/        # React frontend (Vite + TypeScript)
    └── src/
        ├── api/
        │   ├── client.ts      # Axios instance (baseURL: localhost:8000)
        │   └── endpoints.ts   # Typed API functions + interfaces
        ├── components/
        │   ├── dashboard/
        │   │   ├── ActionsChart.tsx          # Position size over time
        │   │   ├── FeatureImportanceChart.tsx # LightGBM feature gain
        │   │   ├── IndicatorsChart.tsx        # SMA / RSI / MACD / ATR tabs
        │   │   ├── MetricCard.tsx             # Animated metric tile
        │   │   ├── PerformanceChart.tsx       # Cumulative returns chart
        │   │   └── StockDetailCard.tsx        # Signal, confidence, action value
        │   ├── layout/
        │   │   ├── TopBar.tsx          # Nav + training progress bar
        │   │   └── TrainingDrawer.tsx  # Slide-in parameter form
        │   └── shared/
        │       ├── Badge.tsx
        │       ├── CountUpNumber.tsx
        │       ├── ErrorBanner.tsx
        │       └── SkeletonCard.tsx
        ├── hooks/
        │   ├── usePollingStatus.ts  # Syncs model state; polls during training
        │   ├── usePerformance.ts    # Fetches /api/performance when model ready
        │   ├── usePredict.ts        # Fetches /api/predict when model ready
        │   └── useStockData.ts      # On-demand OHLCV + indicators fetch
        ├── pages/
        │   ├── DashboardPage.tsx    # Main view: metrics, charts, StockDetailCard
        │   ├── PerformancePage.tsx  # Deep analytics: drawdown, rolling Sharpe, distribution
        │   ├── StockExplorerPage.tsx
        │   └── SettingsPage.tsx
        ├── store/
        │   └── useAppStore.ts  # Zustand global state
        └── App.tsx             # Route layout; mounts all global hooks
```

---

## How the Model Works

### WalkForwardEnsemble (`model.py`)

**No lookahead, no data leakage.** The last 20% of the date range is reserved as the out-of-sample test set. The model never sees those dates during training.

| Step | Detail |
|------|--------|
| **Features** | 40+ engineered features: lagged log-returns (1/2/3/5/10/20d), rolling vol/mean (5/10/20/60d), RSI, MACD, ATR, Bollinger %, SMA distances, SPY regime signals, rolling beta, 52-week range position, volume ratio, rate-of-change, relative strength vs market, calendar effects |
| **Market proxy** | SPY (or QQQ if training SPY itself) — added as regime features |
| **Prediction horizon** | 5-day forward log-return (target) |
| **Walk-forward** | Every 60 trading days in the test window, retrain on a rolling 2-year expanding window |
| **Models** | `LGBMRegressor` (predicts return magnitude) + `LGBMClassifier` (predicts direction probability P(up)) |
| **Signal blending** | `0.5 × tanh(reg_pred × sensitivity) + 0.5 × clf_proba` → blended score in [0, 1] |
| **Dead zone** | If blended score < `0.5 + dead_zone`, position = 0 (no trade) |
| **Regime gate** | Hard rule: position = 0 when SPY is below its 200-day SMA (bear market) |
| **Vol targeting** | Scale position by `target_vol / realized_vol` (capped at 1) to maintain ~25% annualised vol |
| **Long-only** | Position in [0, `max_position`]; never short |

### Live Prediction (`/api/predict`)

After training, `predict_signal()` runs the last trained model on the most recent feature row to produce a position value in [0, `max_position`]. The frontend maps this to:

- `>= 0.5` → **BUY**
- `0.1 – 0.5` → **HOLD**
- `< 0.1` → **SELL** (go flat)

Confidence is `abs(action_value)` — a proxy for signal strength.

---

## API Reference

All endpoints are served by FastAPI at `http://localhost:8000`.

### System

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Liveness check → `{ status, backend }` |

### Model

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/train` | Start background training. Body: `TrainRequest`. Returns immediately; poll `/api/status`. |
| GET | `/api/status` | Training status, progress (`episode`, `total_episodes`, `pct`), and metrics when done. |
| GET | `/api/predict` | Latest signal from the trained model → `{ ticker, action, signal, confidence, last_price }` |

### Analytics (require trained model)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/performance` | Full time-series: cumulative returns, daily returns, actions, prices |
| GET | `/api/metrics` | Summary stats: total return, Sharpe, max drawdown, baseline return |
| GET | `/api/compare` | TD3 vs buy-and-hold side-by-side |
| GET | `/api/actions` | Position signal array over the test window |
| GET | `/api/feature-importance` | Top 20 LightGBM features by gain |

### Data (no model required)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/stock/{ticker}` | OHLCV + indicators (SMA20/50, RSI, MACD, ATR). Params: `start_date`, `end_date` |
| GET | `/api/indicators/{ticker}` | Indicators only. Params: `start_date`, `end_date` |

### Training Parameters (`POST /api/train`)

| Parameter | Default | Range | Description |
|-----------|---------|-------|-------------|
| `ticker` | `AAPL` | any | Stock symbol |
| `start_date` | `2018-01-01` | YYYY-MM-DD | Training window start |
| `end_date` | `2024-01-01` | YYYY-MM-DD | Training window end |
| `n_estimators` | `600` | 100–3000 | Trees per model (reg + clf) |
| `learning_rate` | `0.04` | >0 | Boosting shrinkage |
| `num_leaves` | `31` | 8–256 | Max leaves per tree |
| `sensitivity` | `25.0` | 0–100 | Scales predicted return → position via tanh |
| `dead_zone` | `0.02` | 0–0.5 | Min blended score before taking a position |
| `max_position` | `0.95` | 0–1 | Max long position size |
| `transaction_cost` | `0.001` | 0–0.05 | Penalty per unit of position change |

---

## Frontend State Flow

```
App.tsx (global hooks mounted here)
│
├── usePollingStatus()
│   ├── ON MOUNT: GET /api/status → if ready, set modelStatus + metrics
│   └── DURING TRAINING: poll every 1.5s → update progress bar → on done, set modelStatus = 'ready'
│
├── usePerformance()
│   └── when modelStatus === 'ready' && performance === null → GET /api/performance
│
└── usePredict()
    └── when modelStatus === 'ready' && prediction === null → GET /api/predict
                                                              → setPrediction(data)
                                                              → StockDetailCard renders signal + confidence
```

Zustand (`useAppStore`) holds all shared state: `modelStatus`, `metrics`, `performance`, `prediction`, `trainingProgress`, `activeTicker`, UI toggles.

---

## Setup

### Backend

```bash
cd Trader
python -m venv venv
venv\Scripts\activate         # Windows
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend

```bash
cd td3-trader
npm install
npm run dev                   # Vite dev server → http://localhost:5173
```

---

## Workflow

1. Open the dashboard at `http://localhost:5173`
2. Click **Train Model** (top-right) to open the parameter drawer
3. Set ticker, date range, and hyperparameters
4. Click **TRAIN MODEL** — the top bar shows a live progress bar (`Tree N/M · X%`)
5. When training completes, the dashboard auto-populates:
   - **Metric cards**: Total Return, Sharpe Ratio, Max Drawdown, Signal Confidence
   - **StockDetailCard**: Current Signal (BUY/SELL/HOLD), confidence bar, action value
   - **PerformanceChart**: Out-of-sample cumulative returns vs buy-and-hold
   - **ActionsChart**: Position size over the test window
   - **FeatureImportanceChart**: Top 20 features by LightGBM gain
6. Navigate to **Performance** tab for deep analytics: returns distribution, rolling 30-day Sharpe, drawdown over time, CSV export

---

## Bugs Fixed

### 1. `predict_signal` crash — `AttributeError: 'NoneType' has no attribute 'predict'`

**Root cause**: `WalkForwardEnsemble.predict_signal()` referenced `self._last_reg20` and `self._last_clf20` which were declared in `__init__` but **never assigned** during `run()`. Only the 5-day model pair (`_last_reg5`, `_last_clf5`) is trained. Every call to `GET /api/predict` threw a 500, causing `prediction` in the frontend store to stay `null`.

**Fix** (`model.py`): Removed `_last_reg20` / `_last_clf20` entirely. `predict_signal` now uses the 5-day model only, which is the only model that exists.

### 2. Frontend never detected a trained model on page load

**Root cause**: `usePollingStatus` only polled when `modelStatus === 'training'`. The Zustand store always initialises with `modelStatus: 'idle'`. After a page refresh (or opening the app when the backend already had a trained model), `modelStatus` stayed `'idle'` forever. `usePredict` and `usePerformance` are both gated on `modelStatus === 'ready'`, so prediction and performance data were never fetched.

**Fix** (`usePollingStatus.ts`): Added a one-time `syncInitialStatus()` call on mount that hits `GET /api/status`. If the backend is already `ready`, it sets `modelStatus = 'ready'` and populates metrics — triggering the prediction and performance fetches automatically.

### 3. Signal badge invisible when prediction is null

**Root cause**: `StockDetailCard` rendered the BUY/SELL/HOLD badge inside `{prediction && (...)}`. When prediction was null (pre-load or error), nothing rendered — no placeholder, no loading state.

**Fix** (`StockDetailCard.tsx`): Badge now shows a spinner while loading, `"Error"` text on failure, and `"—"` when the model isn't ready yet. The current signal is also visible immediately on model ready.

---

## Key Design Decisions

- **Long-only**: The model never goes short. A position near zero means "go flat / cash".
- **Out-of-sample only**: All metrics shown in the UI are computed on the held-out 20% test set. The model never evaluates itself on training data.
- **Walk-forward retraining**: The model is retrained every 60 trading days within the test window using an expanding 2-year rolling window. This prevents regime mismatch.
- **Hard regime gate**: When SPY is below its 200-day SMA, all positions are forced to 0 regardless of the model signal. This is a hard rule, not a learned parameter.
- **Volatility targeting**: Position is scaled by `target_vol / realized_vol` (capped at 1) to maintain approximately 25% annualised volatility across different market regimes.

from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
import threading
import time

from model import (
    build_and_train,
    fetch_and_prepare,
    add_indicators,
    calculate_sharpe,
    calculate_max_drawdown,
)

# --------------------------------------------------------------------------- #
# App setup
# --------------------------------------------------------------------------- #

app = FastAPI(
    title="LightGBM Stock Prediction API",
    description="LightGBM ensemble (regressor + classifier) for stock trading signals.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# --------------------------------------------------------------------------- #
# Global model state
# --------------------------------------------------------------------------- #

_state: dict = {
    "status":          "idle",   # idle | training | ready | error
    "error":           None,
    "result":          None,     # output of build_and_train()
    "episode":         0,        # current boosting tree (for progress bar)
    "total_episodes":  0,        # total trees (n_estimators * 2)
    "pct":             0.0,
    "started_at":      None,
}
_state_lock = threading.Lock()


# --------------------------------------------------------------------------- #
# Request / Response schemas
# --------------------------------------------------------------------------- #

class TrainRequest(BaseModel):
    ticker:           str   = Field("AAPL",       description="Stock ticker symbol")
    start_date:       str   = Field("2018-01-01", description="Training start date (YYYY-MM-DD)")
    end_date:         str   = Field("2024-01-01", description="Training end date (YYYY-MM-DD)")
    n_estimators:     int   = Field(600,   ge=100,  le=3000,  description="Trees per model (× 2 = reg + clf, retrained every 60 days)")
    learning_rate:    float = Field(0.04,  gt=0.0,            description="Boosting learning rate")
    num_leaves:       int   = Field(31,    ge=8,    le=256,   description="Max leaves per tree")
    sensitivity:      float = Field(25.0,  gt=0.0,  le=100.0, description="Scales predicted return to position size via tanh")
    dead_zone:        float = Field(0.02,  ge=0.0,  le=0.5,   description="Min confidence threshold before taking a position")
    max_position:     float = Field(0.95,  gt=0.0,  le=1.0,   description="Max position size (long-only, 0–1)")
    transaction_cost: float = Field(0.001, ge=0.0,  le=0.05,  description="Cost per unit position change")


class PredictRequest(BaseModel):
    ticker:     str = "AAPL"
    start_date: str = "2022-01-01"
    end_date:   str = "2023-01-01"


# --------------------------------------------------------------------------- #
# Background training helper
# --------------------------------------------------------------------------- #

def _run_training(params: TrainRequest):
    with _state_lock:
        _state["status"]         = "training"
        _state["error"]          = None
        _state["result"]         = None
        _state["episode"]        = 0
        _state["total_episodes"] = params.n_estimators * 2
        _state["pct"]            = 0.0
        _state["started_at"]     = time.time()

    def _progress(step: int, total: int):
        with _state_lock:
            _state["episode"]        = step
            _state["total_episodes"] = total
            _state["pct"]            = round(step / max(1, total) * 100, 1)

    try:
        result = build_and_train(
            ticker=params.ticker,
            start=params.start_date,
            end=params.end_date,
            n_estimators=params.n_estimators,
            learning_rate=params.learning_rate,
            num_leaves=params.num_leaves,
            sensitivity=params.sensitivity,
            dead_zone=params.dead_zone,
            max_position=params.max_position,
            transaction_cost=params.transaction_cost,
            progress_callback=_progress,
        )
        with _state_lock:
            _state["status"] = "ready"
            _state["result"] = result
            _state["pct"]    = 100.0
    except Exception as exc:
        with _state_lock:
            _state["status"] = "error"
            _state["error"]  = str(exc)


# --------------------------------------------------------------------------- #
# Helper
# --------------------------------------------------------------------------- #

def _require_trained():
    with _state_lock:
        status = _state["status"]
        result = _state["result"]
    if status == "training":
        raise HTTPException(status_code=202, detail="Model is still training. Check /api/status.")
    if status != "ready" or result is None:
        raise HTTPException(status_code=400, detail="No trained model. POST /api/train first.")
    return result


# --------------------------------------------------------------------------- #
# Endpoints
# --------------------------------------------------------------------------- #

@app.get("/api/health", tags=["System"])
def health():
    """Liveness check."""
    return {"status": "ok", "backend": "LightGBM"}


@app.post("/api/train", tags=["Model"])
def train(req: TrainRequest, background_tasks: BackgroundTasks):
    """
    Start training the LightGBM ensemble in the background.
    Poll /api/status for progress and completion.
    """
    with _state_lock:
        if _state["status"] == "training":
            raise HTTPException(status_code=409, detail="Training already in progress.")

    background_tasks.add_task(_run_training, req)
    return {
        "message":      f"Training started for {req.ticker} ({req.start_date} to {req.end_date})",
        "n_estimators": req.n_estimators,
        "num_leaves":   req.num_leaves,
    }


@app.get("/api/status", tags=["Model"])
def status():
    """Return current training status and summary metrics if ready."""
    with _state_lock:
        s        = _state["status"]
        err      = _state["error"]
        result   = _state["result"]
        started  = _state["started_at"]
        episode  = _state["episode"]
        total_ep = _state["total_episodes"]
        pct      = _state["pct"]

    resp = {"status": s, "error": err}
    if started:
        resp["elapsed_seconds"] = round(time.time() - started, 1)
    if s == "training" and total_ep > 0:
        resp["progress"] = {
            "episode":        episode,
            "total_episodes": total_ep,
            "pct":            pct,
        }
    if result:
        resp["ticker"]     = result["ticker"]
        resp["date_range"] = f"{result['start']} to {result['end']}"
        resp["metrics"]    = result["metrics"]
    return resp


@app.get("/api/performance", tags=["Analytics"])
def performance():
    """Full time-series: portfolio vs buy-and-hold, daily returns, agent actions."""
    r = _require_trained()
    return {
        "ticker":              r["ticker"],
        "dates":               r["dates"],
        "cumulative_returns":  r["cumulative_returns"],
        "baseline_cumulative": r["baseline_cumulative"],
        "portfolio_returns":   r["portfolio_returns"],
        "baseline_returns":    r["baseline_returns"],
        "actions":             r["actions"],
        "prices":              r["prices"],
    }


@app.get("/api/metrics", tags=["Analytics"])
def metrics():
    """Summary performance metrics for the trained model."""
    r = _require_trained()
    return {
        "ticker":  r["ticker"],
        "start":   r["start"],
        "end":     r["end"],
        "metrics": r["metrics"],
    }


@app.get("/api/predict", tags=["Model"])
def predict():
    """
    Get the latest trading signal from the trained model using the most
    recent feature row.  Returns action in [-1, 1]: negative=sell, positive=buy.
    """
    r = _require_trained()
    model         = r["_model"]
    prices        = r["_prices"]
    feat5         = r["_feat5"]
    feature_cols  = r["_feature_cols"]
    last_features = feat5[feature_cols].values[-1]
    action_val    = model.predict_signal(last_features)

    # Long-only: position in [0, max_position]. Flat = 0.
    if action_val >= 0.5:
        signal = "BUY"
    elif action_val >= 0.1:
        signal = "HOLD"
    else:
        signal = "SELL"   # i.e. flat / reduce

    return {
        "ticker":     r["ticker"],
        "action":     action_val,
        "signal":     signal,
        "confidence": round(abs(action_val), 4),
        "last_price": float(prices[-1]),
    }


@app.get("/api/stock/{ticker}", tags=["Data"])
def stock_data(ticker: str, start_date: str = "2022-01-01", end_date: str = "2023-01-01"):
    """Fetch OHLCV data for a ticker with technical indicators."""
    try:
        df = fetch_and_prepare(ticker.upper(), start_date, end_date)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

    dates = [str(d.date()) for d in df.index]
    return {
        "ticker": ticker.upper(),
        "dates":  dates,
        "open":   df["open"].tolist(),
        "high":   df["high"].tolist(),
        "low":    df["low"].tolist(),
        "close":  df["close"].tolist(),
        "volume": df["volume"].tolist(),
        "indicators": {
            "SMA_20": df["SMA_20"].tolist(),
            "SMA_50": df["SMA_50"].tolist(),
            "RSI":    df["RSI"].tolist(),
            "MACD":   df["MACD"].tolist(),
            "ATR":    df["ATR"].tolist(),
        },
    }


@app.get("/api/compare", tags=["Analytics"])
def compare():
    """LightGBM model vs buy-and-hold comparison."""
    r = _require_trained()
    m = r["metrics"]
    return {
        "ticker": r["ticker"],
        "dates":  r["dates"],
        "td3": {
            "cumulative_returns": r["cumulative_returns"],
            "total_return":       m["total_return"],
            "sharpe_ratio":       m["sharpe_ratio"],
            "max_drawdown":       m["max_drawdown"],
        },
        "baseline": {
            "cumulative_returns": r["baseline_cumulative"],
            "total_return":       m["baseline_total_return"],
        },
    }


@app.get("/api/actions", tags=["Analytics"])
def actions():
    """Model position signals over time."""
    r = _require_trained()
    return {
        "ticker":  r["ticker"],
        "dates":   r["dates"],
        "actions": r["actions"],
        "prices":  r["prices"],
    }


@app.get("/api/feature-importance", tags=["Analytics"])
def feature_importance():
    """Top features by LightGBM regressor gain importance."""
    r = _require_trained()
    fi = r.get("feature_importance", {})
    top = list(fi.items())[:20]   # top 20
    return {
        "ticker":   r["ticker"],
        "features": [{"name": k, "importance": v} for k, v in top],
    }


@app.get("/api/indicators/{ticker}", tags=["Data"])
def indicators(ticker: str, start_date: str = "2022-01-01", end_date: str = "2023-01-01"):
    """Technical indicators only (SMA, RSI, MACD, ATR) for charting."""
    try:
        df = fetch_and_prepare(ticker.upper(), start_date, end_date)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

    return {
        "ticker": ticker.upper(),
        "dates":  [str(d.date()) for d in df.index],
        "close":  df["close"].tolist(),
        "SMA_20": df["SMA_20"].tolist(),
        "SMA_50": df["SMA_50"].tolist(),
        "RSI":    df["RSI"].tolist(),
        "MACD":   df["MACD"].tolist(),
        "ATR":    df["ATR"].tolist(),
    }

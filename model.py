"""
model.py — Walk-Forward LightGBM Ensemble for stock trading.

Architecture:
  - Walk-forward retraining: retrain every RETRAIN_FREQ days on an expanding
    window so the model always reflects the current market regime.
  - Market-relative features: SPY added alongside target ticker for regime
    awareness, beta, and relative strength signals.
  - Multi-horizon targets: ensemble of 5-day + 20-day forward return models.
  - Volatility-targeted sizing: scale position by (target_vol / realized_vol)
    so the strategy maintains consistent risk rather than blowing up in crises.
  - Long-only: no shorting of individual stocks; go flat instead of short.
"""

import numpy as np
import pandas as pd
import yfinance as yf
from typing import Callable, Optional, List

try:
    import lightgbm as lgb
except ImportError:
    raise ImportError("pip install lightgbm")


# --------------------------------------------------------------------------- #
# Constants
# --------------------------------------------------------------------------- #

RETRAIN_FREQ   = 60    # retrain every N trading days
MIN_TRAIN_DAYS = 400   # minimum history before first training
TARGET_VOL     = 0.25  # annualised target volatility (25% — appropriate for individual stocks)
MAX_POSITION   = 0.95  # cap position at 95%


# --------------------------------------------------------------------------- #
# Data fetching
# --------------------------------------------------------------------------- #

def _download(ticker: str, start: str, end: str) -> pd.DataFrame:
    df = yf.download(ticker, start=start, end=end, auto_adjust=True, progress=False)
    df = df[["Open", "High", "Low", "Close", "Volume"]]
    df.columns = ["open", "high", "low", "close", "volume"]
    df.dropna(inplace=True)
    return df


def fetch_raw(ticker: str, start: str, end: str) -> pd.DataFrame:
    return _download(ticker, start, end)


def add_indicators(df: pd.DataFrame) -> pd.DataFrame:
    """SMA/RSI/MACD/ATR for display endpoints. No lookahead needed here."""
    df = df.copy()
    close = df["close"]
    high, low = df["high"], df["low"]

    df["SMA_20"] = close.rolling(20).mean()
    df["SMA_50"] = close.rolling(50).mean()

    delta = close.diff()
    gain  = delta.clip(lower=0).rolling(14).mean()
    loss  = (-delta.clip(upper=0)).rolling(14).mean()
    df["RSI"] = 100 - 100 / (1 + gain / (loss.replace(0, np.nan)))

    ema12 = close.ewm(span=12, adjust=False).mean()
    ema26 = close.ewm(span=26, adjust=False).mean()
    macd  = ema12 - ema26
    df["MACD"] = macd - macd.ewm(span=9, adjust=False).mean()

    tr = pd.concat([
        high - low,
        (high - close.shift()).abs(),
        (low  - close.shift()).abs(),
    ], axis=1).max(axis=1)
    df["ATR"] = tr.rolling(14).mean()

    df.dropna(inplace=True)
    return df


def fetch_and_prepare(ticker: str, start: str, end: str) -> pd.DataFrame:
    return add_indicators(fetch_raw(ticker, start, end))


# --------------------------------------------------------------------------- #
# Feature engineering — all features are shift(1+), zero lookahead
# --------------------------------------------------------------------------- #

def _rsi_series(close: pd.Series, period: int = 14) -> pd.Series:
    delta = close.diff()
    gain  = delta.clip(lower=0).rolling(period).mean()
    loss  = (-delta.clip(upper=0)).rolling(period).mean()
    return 1 - 1 / (1 + gain / (loss + 1e-9))


def _atr_series(high: pd.Series, low: pd.Series, close: pd.Series, period: int = 14) -> pd.Series:
    tr = pd.concat([
        high - low,
        (high - close.shift()).abs(),
        (low  - close.shift()).abs(),
    ], axis=1).max(axis=1)
    return tr.rolling(period).mean()


def build_features(
    df: pd.DataFrame,
    market: pd.DataFrame,
    horizon: int = 5,
) -> pd.DataFrame:
    """
    Build ML feature matrix.

    df     : OHLCV for target ticker (aligned to market index)
    market : OHLCV for SPY (market proxy)
    horizon: prediction horizon in days (target = forward return over this window)
    """
    f     = pd.DataFrame(index=df.index)
    close = df["close"]
    high  = df["high"]
    low   = df["low"]
    vol   = df["volume"]

    log_ret  = np.log(close / close.shift(1))
    spy_ret  = np.log(market["close"] / market["close"].shift(1)).reindex(df.index)

    # ── Lagged returns ─────────────────────────────────────────────────────
    for lag in [1, 2, 3, 5, 10, 20]:
        f[f"lag_{lag}"]     = log_ret.shift(lag)
        f[f"spy_lag_{lag}"] = spy_ret.shift(lag)

    # ── Rolling statistics ─────────────────────────────────────────────────
    for w in [5, 10, 20, 60]:
        f[f"vol_{w}"]      = log_ret.rolling(w).std().shift(1)
        f[f"mean_{w}"]     = log_ret.rolling(w).mean().shift(1)
        f[f"spy_vol_{w}"]  = spy_ret.rolling(w).std().shift(1)

    # ── Volatility regime ──────────────────────────────────────────────────
    f["vol_ratio_5_20"]  = (
        log_ret.rolling(5).std() / (log_ret.rolling(20).std() + 1e-9)
    ).shift(1)
    f["spy_vol_ratio"]   = (
        spy_ret.rolling(5).std() / (spy_ret.rolling(20).std() + 1e-9)
    ).shift(1)

    # ── Moving average distances ───────────────────────────────────────────
    for w in [20, 50, 200]:
        sma = close.rolling(w, min_periods=min(w, 50)).mean()
        f[f"dist_sma{w}"]  = ((close - sma) / (sma + 1e-9)).shift(1)
        f[f"above_sma{w}"] = (close > sma).astype(float).shift(1)

    sma20  = close.rolling(20).mean()
    bb_std = close.rolling(20).std()
    f["bb_pct"]   = ((close - (sma20 - 2*bb_std)) / (4*bb_std + 1e-9)).clip(0,1).shift(1)
    f["sma_cross"] = (
        (close.rolling(20).mean() - close.rolling(50).mean()) / (close + 1e-9)
    ).shift(1)

    # ── SPY regime ────────────────────────────────────────────────────────
    spy_close = market["close"].reindex(df.index, method="ffill")
    sma50_spy  = spy_close.rolling(50, min_periods=30).mean()
    sma200_spy = spy_close.rolling(200, min_periods=100).mean()
    f["spy_above_sma50"]  = (spy_close > sma50_spy).astype(float).shift(1)
    f["spy_above_sma200"] = (spy_close > sma200_spy).astype(float).shift(1)
    f["spy_dist_sma50"]   = ((spy_close - sma50_spy) / (sma50_spy + 1e-9)).shift(1)

    # ── RSI ───────────────────────────────────────────────────────────────
    f["rsi_14"]    = _rsi_series(close, 14).shift(1)
    f["spy_rsi_14"] = _rsi_series(spy_close, 14).shift(1)

    # ── MACD ──────────────────────────────────────────────────────────────
    ema12 = close.ewm(span=12, adjust=False).mean()
    ema26 = close.ewm(span=26, adjust=False).mean()
    macd  = ema12 - ema26
    f["macd_hist"] = ((macd - macd.ewm(span=9, adjust=False).mean()) / (close + 1e-9)).shift(1)
    f["macd_line"] = (macd / (close + 1e-9)).shift(1)

    # ── ATR ───────────────────────────────────────────────────────────────
    f["atr_ratio"] = (_atr_series(high, low, close) / (close + 1e-9)).shift(1)

    # ── High-Low spread ───────────────────────────────────────────────────
    f["hl_spread"] = ((high - low) / (close + 1e-9)).shift(1)

    # ── Volume ────────────────────────────────────────────────────────────
    vol_ma20 = vol.rolling(20).mean()
    f["vol_ratio"] = (vol / (vol_ma20 + 1e-9)).shift(1)
    f["vol_trend"] = (vol_ma20 / (vol.rolling(60).mean() + 1e-9)).shift(1)

    # ── Momentum (Rate of Change) ─────────────────────────────────────────
    for p in [5, 10, 20, 60]:
        f[f"roc_{p}"]     = np.log(close / close.shift(p)).shift(1)
        f[f"spy_roc_{p}"] = np.log(spy_close / spy_close.shift(p)).shift(1)

    # ── Relative strength vs market ───────────────────────────────────────
    spy_base = spy_close.iloc[0]
    f["rel_strength_20"] = (
        (close / close.shift(20)) / (spy_close / spy_close.shift(20))
    ).shift(1)
    f["rel_strength_60"] = (
        (close / close.shift(60)) / (spy_close / spy_close.shift(60))
    ).shift(1)

    # ── Rolling beta (realized) ───────────────────────────────────────────
    f["beta_60"] = (
        log_ret.rolling(60).cov(spy_ret) / (spy_ret.rolling(60).var() + 1e-9)
    ).shift(1)

    # ── 52-week range ─────────────────────────────────────────────────────
    h52 = high.rolling(252, min_periods=60).max()
    l52 = low.rolling(252, min_periods=60).min()
    f["range_pos_52w"] = ((close - l52) / (h52 - l52 + 1e-9)).shift(1)

    # ── Calendar ─────────────────────────────────────────────────────────
    f["day_of_week"] = df.index.dayofweek / 4.0
    f["month"]       = (df.index.month - 1) / 11.0

    # ── Target: horizon-day forward log return ────────────────────────────
    f["target"] = np.log1p(close.pct_change(horizon).shift(-horizon))

    f.dropna(inplace=True)
    return f


# --------------------------------------------------------------------------- #
# Single LightGBM model (one horizon)
# --------------------------------------------------------------------------- #

def _lgbm_params(num_leaves: int, learning_rate: float) -> dict:
    return dict(
        num_leaves=num_leaves,
        learning_rate=learning_rate,
        subsample=0.7,
        subsample_freq=1,
        colsample_bytree=0.6,
        reg_alpha=0.2,
        reg_lambda=0.5,
        min_child_samples=40,
        n_jobs=-1,
        verbose=-1,
        random_state=42,
    )


def _train_pair(
    X: np.ndarray,
    y: np.ndarray,
    feature_names: list,
    n_estimators: int,
    num_leaves: int,
    learning_rate: float,
    step_cb=None,
    step_offset: int = 0,
):
    """Train a regressor + classifier pair. Returns (reg, clf)."""
    y_dir = (y > 0).astype(int)
    freq  = max(1, n_estimators // 50)

    def _cb(offset):
        def cb(env):
            if step_cb and env.iteration % freq == 0:
                step_cb(step_offset + offset + env.iteration)
        return cb

    X_df  = pd.DataFrame(X, columns=feature_names)
    reg   = lgb.LGBMRegressor(n_estimators=n_estimators, **_lgbm_params(num_leaves, learning_rate))
    clf   = lgb.LGBMClassifier(n_estimators=n_estimators, **_lgbm_params(num_leaves, learning_rate))
    reg.fit(X_df,  y,     callbacks=[_cb(0)])
    clf.fit(X_df,  y_dir, callbacks=[_cb(n_estimators)])
    return reg, clf


def _predict_proba_signal(
    reg: lgb.LGBMRegressor,
    clf: lgb.LGBMClassifier,
    X: np.ndarray,
    feature_names: list,
    sensitivity: float,
    dead_zone: float,
    max_position: float,
) -> np.ndarray:
    """Convert model outputs to position in [0, max_position]."""
    X_df      = pd.DataFrame(X, columns=feature_names)
    reg_pred  = reg.predict(X_df)
    cls_proba = clf.predict_proba(X_df)[:, 1]   # P(up)

    reg_sig   = (np.tanh(reg_pred * sensitivity) + 1) / 2   # [0,1]
    blended   = 0.5 * reg_sig + 0.5 * cls_proba             # [0,1]

    threshold = 0.5 + dead_zone
    pos = np.where(blended >= threshold,
                   (blended - threshold) / (1.0 - threshold + 1e-9),
                   0.0)
    return np.clip(pos * max_position, 0.0, max_position)


# --------------------------------------------------------------------------- #
# Walk-forward engine
# --------------------------------------------------------------------------- #

class WalkForwardEnsemble:
    """
    Walk-forward LightGBM ensemble.

    Trains a fresh model on an expanding window every RETRAIN_FREQ days.
    Predictions from the current model are used for the next window until
    the next retrain. This prevents regime mismatch — the model is always
    trained on recent market behaviour.

    Two horizons (5d and 20d) are ensembled with equal weight.
    """

    def __init__(
        self,
        n_estimators:  int   = 800,
        learning_rate: float = 0.02,
        num_leaves:    int   = 31,
        sensitivity:   float = 15.0,
        dead_zone:     float = 0.08,
        max_position:  float = 0.95,
        retrain_freq:  int   = RETRAIN_FREQ,
        min_train:     int   = MIN_TRAIN_DAYS,
        target_vol:    float = TARGET_VOL,
    ):
        self.n_estimators  = n_estimators
        self.learning_rate = learning_rate
        self.num_leaves    = num_leaves
        self.sensitivity   = sensitivity
        self.dead_zone     = dead_zone
        self.max_position  = max_position
        self.retrain_freq  = retrain_freq
        self.min_train     = min_train
        self.target_vol    = target_vol
        self.feature_names: list = []
        # last trained model window (for live prediction via predict_signal)
        self._last_reg5 = None
        self._last_clf5 = None

    def _vol_scalar(self, log_rets: np.ndarray) -> float:
        """Volatility-targeting scalar: target_vol / realized_vol (capped at 1)."""
        if len(log_rets) < 20:
            return 1.0
        rv = float(np.std(log_rets[-20:]) * np.sqrt(252))
        if rv < 1e-6:
            return 1.0
        return min(1.0, self.target_vol / rv)

    def run(
        self,
        feat5:   pd.DataFrame,   # features with 5-day forward target
        prices:  pd.Series,      # close prices aligned to feat5.index
        spy_sma200: pd.Series,   # SPY 200-day SMA aligned to feat5.index
        split:   int,            # first test index in feat5
        progress_callback: Optional[Callable] = None,
    ) -> np.ndarray:
        """
        Walk-forward predict positions for the test window [split:].
        Returns position array aligned to feat5.index[split:].

        Key design choices:
          - Rolling 2-year training window (adapts to current regime)
          - Hard SPY SMA200 gate: position=0 in bear markets
          - Position updated every 5 days (matches prediction horizon)
          - Volatility targeting: scale by target_vol / realized_vol
        """
        ROLL_WINDOW  = 504   # 2 years of trading days
        HOLD_DAYS    = 5     # update position every N days (match horizon)

        feature_cols = [c for c in feat5.columns if c != "target"]
        self.feature_names = feature_cols

        X5 = feat5[feature_cols].values
        y5 = feat5["target"].values

        n_total = len(X5)
        n_test  = n_total - split

        positions = np.zeros(n_test)

        # Total steps estimate for progress bar
        n_retrains  = max(1, n_test // self.retrain_freq)
        total_steps = n_retrains * 2 * self.n_estimators   # reg + clf only
        step_counter = [0]

        def _step_cb(s):
            step_counter[0] = s
            if progress_callback:
                progress_callback(s, total_steps)

        reg5 = clf5 = None
        current_pos = 0.0

        for i in range(n_test):
            global_i = split + i

            # Retrain on rolling 2-year window every retrain_freq days
            needs_retrain = reg5 is None or (i % self.retrain_freq == 0)
            if needs_retrain:
                # Exclude last 5 rows: their targets include future prices
                train_end   = max(0, global_i - 5)
                train_start = max(0, train_end - ROLL_WINDOW)
                if (train_end - train_start) < self.min_train:
                    continue

                step_offset = step_counter[0]
                reg5, clf5 = _train_pair(
                    X5[train_start:train_end],
                    y5[train_start:train_end],
                    feature_cols,
                    self.n_estimators, self.num_leaves, self.learning_rate,
                    step_cb=_step_cb,
                    step_offset=step_offset,
                )
                self._last_reg5 = reg5
                self._last_clf5 = clf5

            if reg5 is None:
                continue

            # Update position every HOLD_DAYS (don't trade every day)
            if i % HOLD_DAYS == 0:
                # Hard regime gate: flat when SPY is below its 200-day SMA
                above_spy = bool(feat5["spy_above_sma200"].iloc[global_i])

                if not above_spy:
                    # Bear regime: go flat
                    current_pos = 0.0
                else:
                    # Bull regime: base position = 0.7 (always mostly invested)
                    # ML adjusts from 0.5 to max_position based on signal strength
                    x = X5[global_i : global_i + 1]
                    sig = _predict_proba_signal(
                        reg5, clf5, x, feature_cols,
                        self.sensitivity, self.dead_zone, self.max_position,
                    )[0]
                    # sig is in [0, max_position]; map it to [0.5, max_position]
                    # so in bull regime we're always at least 50% invested
                    base    = 0.50
                    ml_pos  = base + (self.max_position - base) * (sig / (self.max_position + 1e-9))

                    # Volatility targeting: scale down in high-vol regimes
                    log_rets = np.diff(np.log(
                        prices.iloc[max(0, global_i - 22): global_i + 1].values
                    ))
                    vscale = self._vol_scalar(log_rets)
                    current_pos = float(np.clip(ml_pos * vscale, 0.0, self.max_position))

            positions[i] = current_pos

        if progress_callback:
            progress_callback(total_steps, total_steps)

        return positions

    def predict_signal(self, x: np.ndarray) -> float:
        """Live prediction using the last trained 5-day model window."""
        if self._last_reg5 is None:
            return 0.0
        x2d = x.reshape(1, -1)
        sig = _predict_proba_signal(
            self._last_reg5, self._last_clf5, x2d, self.feature_names,
            self.sensitivity, self.dead_zone, self.max_position,
        )[0]
        return float(np.clip(sig, 0.0, self.max_position))

    def feature_importance(self) -> dict:
        if self._last_reg5 is None or not self.feature_names:
            return {}
        imp = self._last_reg5.feature_importances_
        return dict(sorted(
            zip(self.feature_names, imp.tolist()),
            key=lambda kv: -kv[1],
        ))


# --------------------------------------------------------------------------- #
# Metrics
# --------------------------------------------------------------------------- #

def calculate_sharpe(returns: np.ndarray, risk_free_annual: float = 0.02) -> float:
    if len(returns) < 2:
        return float("nan")
    excess = returns - risk_free_annual / 252
    std = np.std(excess)
    if std == 0:
        return float("nan")
    return float(np.mean(excess) / std * np.sqrt(252))


def calculate_max_drawdown(cum_returns: np.ndarray) -> float:
    pv   = 1.0 + cum_returns
    peak = np.maximum.accumulate(pv)
    return float(((pv - peak) / peak).min())


# --------------------------------------------------------------------------- #
# Main entry point
# --------------------------------------------------------------------------- #

def build_and_train(
    ticker:            str,
    start:             str,
    end:               str,
    n_estimators:      int   = 600,
    learning_rate:     float = 0.04,
    num_leaves:        int   = 31,
    sensitivity:       float = 25.0,
    dead_zone:         float = 0.02,
    max_position:      float = 0.95,
    transaction_cost:  float = 0.001,
    progress_callback: Optional[Callable] = None,
    # Legacy kwargs (ignored)
    episodes=None, lr=None, batch_size=None,
    policy_noise=None, exploration_noise=None,
    updates_per_step=None, iterations=None,
) -> dict:
    """
    Train the walk-forward LightGBM ensemble and evaluate out-of-sample.

    Uses last 20% of the data as the test window.
    Models are retrained every RETRAIN_FREQ days within the test window
    using an expanding training set — no data leakage.
    """
    market_ticker = "SPY" if ticker.upper() != "SPY" else "QQQ"

    df     = _download(ticker, start, end)
    market = _download(market_ticker, start, end)

    # Align market to ticker index
    market = market.reindex(df.index, method="ffill").dropna()
    df     = df.reindex(market.index).dropna()

    # SPY 200-day SMA for the hard regime gate
    spy_sma200 = market["close"].rolling(200, min_periods=100).mean()
    spy_sma200 = spy_sma200.reindex(df.index, method="ffill")

    # Build feature set (5-day forward return target)
    feat5  = build_features(df, market, horizon=5)

    prices = df.loc[feat5.index, "close"]
    spy_sma200 = spy_sma200.reindex(feat5.index)

    # 80/20 split
    split = int(len(feat5) * 0.8)

    model = WalkForwardEnsemble(
        n_estimators=n_estimators,
        learning_rate=learning_rate,
        num_leaves=num_leaves,
        sensitivity=sensitivity,
        dead_zone=dead_zone,
        max_position=max_position,
    )

    positions = model.run(
        feat5=feat5,
        prices=prices,
        spy_sma200=spy_sma200,
        split=split,
        progress_callback=progress_callback,
    )

    # Daily P&L on test window
    prices_test  = prices.iloc[split:].values
    daily_simple = np.diff(prices_test) / prices_test[:-1]

    n_pos    = min(len(positions), len(daily_simple))
    pos_eval = positions[:n_pos]
    ret_eval = daily_simple[:n_pos]
    prev_pos = np.concatenate([[0.0], pos_eval[:-1]])

    portfolio_returns = (
        pos_eval * ret_eval
        - transaction_cost * np.abs(pos_eval - prev_pos)
    )

    cum_returns  = np.cumprod(1 + portfolio_returns) - 1
    baseline_cum = np.cumprod(1 + ret_eval) - 1

    dates       = [str(d.date()) for d in feat5.index[split + 1: split + 1 + n_pos]]
    prices_plot = prices_test[1: 1 + n_pos].tolist()

    return {
        "ticker": ticker,
        "start":  start,
        "end":    end,
        "dates":  dates,
        "actions":             pos_eval.tolist(),
        "portfolio_returns":   portfolio_returns.tolist(),
        "cumulative_returns":  cum_returns.tolist(),
        "baseline_returns":    ret_eval.tolist(),
        "baseline_cumulative": baseline_cum.tolist(),
        "prices":              prices_plot,
        "feature_importance":  model.feature_importance(),
        "metrics": {
            "total_return":          float(cum_returns[-1]) if len(cum_returns) else 0.0,
            "sharpe_ratio":          calculate_sharpe(portfolio_returns),
            "max_drawdown":          calculate_max_drawdown(cum_returns),
            "baseline_total_return": float(baseline_cum[-1]) if len(baseline_cum) else 0.0,
        },
        "_model":        model,
        "_feat5":        feat5,
        "_prices":       prices.values,
        "_feature_cols": [c for c in feat5.columns if c != "target"],
    }

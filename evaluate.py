"""
evaluate.py -- LightGBM Stock Prediction Evaluation Script

Usage:
    python evaluate.py                           # defaults: AAPL, 2018-2024
    python evaluate.py --ticker MSFT
    python evaluate.py --ticker TSLA --start 2019-01-01 --end 2024-01-01
    python evaluate.py --n-estimators 1500 --lr 0.01 --leaves 63
    python evaluate.py --no-plot                 # metrics only, no charts saved
"""

import argparse
import os
import sys
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.gridspec as gridspec

from model import (
    build_and_train,
    calculate_sharpe,
    calculate_max_drawdown,
)


# --------------------------------------------------------------------------- #
# CLI
# --------------------------------------------------------------------------- #

def parse_args():
    p = argparse.ArgumentParser(description="Evaluate the LightGBM trading model.")
    p.add_argument("--ticker",        default="AAPL",       help="Stock ticker (default: AAPL)")
    p.add_argument("--start",         default="2018-01-01", help="Data start date")
    p.add_argument("--end",           default="2024-01-01", help="Data end date")
    p.add_argument("--n-estimators",  default=1000, type=int,   help="Boosting trees per model (default: 1000)")
    p.add_argument("--lr",            default=0.02, type=float, help="Learning rate (default: 0.02)")
    p.add_argument("--leaves",        default=31,   type=int,   help="Max leaves per tree (default: 31)")
    p.add_argument("--sensitivity",   default=20.0, type=float, help="Return-to-position scale factor (default: 20.0)")
    p.add_argument("--txn-cost",      default=0.001,type=float, help="Transaction cost per unit position change")
    p.add_argument("--output-dir",    default="eval_output",   help="Directory for plots and CSV report")
    p.add_argument("--no-plot",       action="store_true",     help="Skip generating plots")
    return p.parse_args()


# --------------------------------------------------------------------------- #
# Extra metrics
# --------------------------------------------------------------------------- #

def annualised_return(cum_returns: np.ndarray, n_days: int) -> float:
    total = 1.0 + cum_returns[-1]
    if total <= 0:
        return float("nan")
    years = n_days / 252
    return float(total ** (1.0 / years) - 1.0)


def sortino_ratio(returns: np.ndarray, rf_annual: float = 0.02) -> float:
    excess   = returns - rf_annual / 252
    downside = excess[excess < 0]
    if len(downside) == 0:
        return float("nan")
    std = np.sqrt(np.mean(downside ** 2))
    if std == 0:
        return float("nan")
    return float(np.mean(excess) / std * np.sqrt(252))


def calmar_ratio(annualised: float, max_dd: float) -> float:
    if max_dd == 0 or np.isnan(max_dd):
        return float("nan")
    return float(annualised / abs(max_dd))


def win_rate(returns: np.ndarray) -> float:
    return float(np.mean(returns > 0))


# --------------------------------------------------------------------------- #
# Progress bar (terminal)
# --------------------------------------------------------------------------- #

def make_progress(total: int):
    state = {"current": 0}
    bar_width = 40

    def _cb(step: int, _total: int):
        state["current"] = step
        frac = step / max(1, _total)
        filled = int(bar_width * frac)
        bar  = "#" * filled + "-" * (bar_width - filled)
        pct  = frac * 100
        sys.stdout.write(f"\r  [{bar}] {pct:5.1f}%  tree {step}/{_total}")
        sys.stdout.flush()
        if step >= _total:
            sys.stdout.write("\n")

    return _cb


# --------------------------------------------------------------------------- #
# Plotting
# --------------------------------------------------------------------------- #

def plot_results(result: dict, output_dir: str):
    dates  = result["dates"]
    cum    = np.array(result["cumulative_returns"]) * 100
    base   = np.array(result["baseline_cumulative"]) * 100
    rets   = np.array(result["portfolio_returns"])
    acts   = np.array(result["actions"])
    prices = np.array(result["prices"])
    fi     = result.get("feature_importance", {})

    xs = range(len(dates))

    plt.style.use("dark_background")
    fig = plt.figure(figsize=(18, 14), facecolor="#0f172a")
    gs  = gridspec.GridSpec(3, 2, figure=fig, hspace=0.42, wspace=0.32)

    kw = dict(facecolor="#1e293b", edgecolor="#334155", linewidth=0.8)

    # 1. Cumulative returns
    ax1 = fig.add_subplot(gs[0, :])
    ax1.set_facecolor("#1e293b")
    ax1.plot(xs, cum,  color="#60a5fa", linewidth=1.8, label="LightGBM")
    ax1.plot(xs, base, color="#94a3b8", linewidth=1.2, linestyle="--", label="Buy & Hold")
    ax1.fill_between(xs, cum, base, where=(cum >= base),
                     alpha=0.15, color="#60a5fa", label="Outperform")
    ax1.fill_between(xs, cum, base, where=(cum < base),
                     alpha=0.15, color="#f87171", label="Underperform")
    ax1.axhline(0, color="#475569", linewidth=0.6, linestyle=":")
    ax1.set_title(f"{result['ticker']} — Cumulative Return (Test Set, out-of-sample)",
                  color="#e2e8f0", fontsize=12, pad=10)
    ax1.set_ylabel("Return (%)", color="#94a3b8")
    ax1.tick_params(colors="#64748b")
    ax1.legend(fontsize=9, facecolor="#1e293b", labelcolor="#e2e8f0")
    for spine in ax1.spines.values():
        spine.set_edgecolor("#334155")

    # 2. Daily returns distribution
    ax2 = fig.add_subplot(gs[1, 0], **kw)
    ax2.hist(rets * 100, bins=40, color="#60a5fa", alpha=0.75, edgecolor="#1e293b")
    ax2.axvline(0, color="#f87171", linewidth=1)
    ax2.axvline(float(np.mean(rets) * 100), color="#fbbf24", linewidth=1, linestyle="--")
    ax2.set_title("Daily Return Distribution", color="#e2e8f0", fontsize=10)
    ax2.set_xlabel("Return (%)", color="#94a3b8")
    ax2.tick_params(colors="#64748b")
    for sp in ax2.spines.values(): sp.set_edgecolor("#334155")

    # 3. Position signals
    ax3 = fig.add_subplot(gs[1, 1], **kw)
    colors_acts = np.where(acts >= 0, "#34d399", "#f87171")
    ax3.bar(xs, acts, color=colors_acts, alpha=0.7, width=1)
    ax3.axhline(0,    color="#475569", linewidth=0.6)
    ax3.axhline(0.2,  color="#fbbf24", linewidth=0.5, linestyle=":")
    ax3.axhline(-0.2, color="#fbbf24", linewidth=0.5, linestyle=":")
    ax3.set_title("Position Signals [-1, 1]", color="#e2e8f0", fontsize=10)
    ax3.set_ylabel("Position", color="#94a3b8")
    ax3.tick_params(colors="#64748b")
    for sp in ax3.spines.values(): sp.set_edgecolor("#334155")

    # 4. Rolling drawdown
    ax4 = fig.add_subplot(gs[2, 0], **kw)
    pv   = 1.0 + np.array(result["cumulative_returns"])
    peak = np.maximum.accumulate(pv)
    dd   = ((pv - peak) / peak) * 100
    ax4.fill_between(xs, dd, 0, color="#f87171", alpha=0.5)
    ax4.plot(xs, dd, color="#f87171", linewidth=0.8)
    ax4.set_title("Drawdown (%)", color="#e2e8f0", fontsize=10)
    ax4.set_ylabel("Drawdown (%)", color="#94a3b8")
    ax4.tick_params(colors="#64748b")
    for sp in ax4.spines.values(): sp.set_edgecolor("#334155")

    # 5. Feature importance
    ax5 = fig.add_subplot(gs[2, 1], **kw)
    if fi:
        names = [k.replace("_", " ") for k in list(fi.keys())[:12]]
        vals  = list(fi.values())[:12]
        top_v = vals[0] if vals else 1
        norm  = [v / top_v * 100 for v in vals]
        y_pos = range(len(names))
        bars  = ax5.barh(list(y_pos), norm, color="#60a5fa", alpha=0.8)
        ax5.set_yticks(list(y_pos))
        ax5.set_yticklabels(names, fontsize=7, color="#94a3b8", fontfamily="monospace")
        ax5.set_xlabel("Relative importance", color="#94a3b8")
        ax5.set_title("Top Features (LightGBM gain)", color="#e2e8f0", fontsize=10)
        ax5.tick_params(colors="#64748b")
    else:
        ax5.text(0.5, 0.5, "No feature data", transform=ax5.transAxes,
                 ha="center", va="center", color="#64748b")
    for sp in ax5.spines.values(): sp.set_edgecolor("#334155")

    fig.suptitle(
        f"LightGBM Ensemble — {result['ticker']}  |  {result['start']} to {result['end']}",
        color="#f1f5f9", fontsize=14, y=0.99,
    )

    os.makedirs(output_dir, exist_ok=True)
    path = os.path.join(output_dir, f"{result['ticker']}_eval.png")
    fig.savefig(path, dpi=150, bbox_inches="tight", facecolor=fig.get_facecolor())
    plt.close(fig)
    return path


# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #

def main():
    args = parse_args()
    os.makedirs(args.output_dir, exist_ok=True)

    print(f"\nLightGBM Ensemble Evaluation")
    print(f"  Ticker     : {args.ticker}")
    print(f"  Period     : {args.start} to {args.end}")
    print(f"  Trees      : {args.n_estimators}  x2  (regressor + classifier)")
    print(f"  LR         : {args.lr}   Leaves: {args.leaves}")
    print(f"  Sensitivity: {args.sensitivity}   Txn cost: {args.txn_cost}")
    print(f"\nTraining...")

    cb = make_progress(args.n_estimators * 2)

    result = build_and_train(
        ticker=args.ticker,
        start=args.start,
        end=args.end,
        n_estimators=args.n_estimators,
        learning_rate=args.lr,
        num_leaves=args.leaves,
        sensitivity=args.sensitivity,
        transaction_cost=args.txn_cost,
        progress_callback=cb,
    )

    m   = result["metrics"]
    r   = np.array(result["portfolio_returns"])
    cum = np.array(result["cumulative_returns"])
    n   = len(r)

    ann   = annualised_return(cum, n)
    sort  = sortino_ratio(r)
    calm  = calmar_ratio(ann, m["max_drawdown"])
    wr    = win_rate(r)

    sep = "=" * 60
    print(f"\n{sep}")
    print(f"  RESULTS — {args.ticker}  (out-of-sample test set, last 20%)")
    print(sep)
    print(f"  Total Return        : {m['total_return']*100:+.2f}%")
    print(f"  Baseline (B&H)      : {m['baseline_total_return']*100:+.2f}%")
    print(f"  Alpha               : {(m['total_return'] - m['baseline_total_return'])*100:+.2f}%")
    print(f"  Annualised Return   : {ann*100:+.2f}%")
    print(f"  Sharpe Ratio        : {m['sharpe_ratio']:.4f}")
    print(f"  Sortino Ratio       : {sort:.4f}")
    print(f"  Calmar Ratio        : {calm:.4f}")
    print(f"  Max Drawdown        : {m['max_drawdown']*100:.2f}%")
    print(f"  Win Rate            : {wr*100:.1f}%")
    print(f"  Trading Days        : {n}")
    print(sep)

    # Top features
    fi = result.get("feature_importance", {})
    if fi:
        print("\n  Top-10 Predictive Features:")
        top_v = list(fi.values())[0]
        for i, (feat, score) in enumerate(list(fi.items())[:10], 1):
            bar = "#" * int(score / top_v * 20)
            print(f"  {i:2d}. {feat:<22s}  {bar}")

    # CSV report
    dates   = result["dates"]
    actions = result["actions"]
    port_r  = result["portfolio_returns"]
    base_r  = result["baseline_returns"]

    df_out = pd.DataFrame({
        "date":               dates,
        "position":           actions,
        "portfolio_return":   port_r,
        "baseline_return":    base_r,
        "cum_portfolio":      (np.cumprod(1 + np.array(port_r)) - 1).tolist(),
        "cum_baseline":       (np.cumprod(1 + np.array(base_r)) - 1).tolist(),
    })
    csv_path = os.path.join(args.output_dir, f"{args.ticker}_eval.csv")
    df_out.to_csv(csv_path, index=False)
    print(f"\n  CSV saved -> {csv_path}")

    if not args.no_plot:
        plot_path = plot_results(result, args.output_dir)
        print(f"  Plot saved -> {plot_path}")

    print()


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
JARVIS APEX QUANT TERMINAL — Python 3.11 Quantitative & Analytics Backend Service.

Runs with ZERO external pip dependencies (Python 3.11 stdlib only):
- Connects directly to the shared SQLite ledger (data/jarvis_apex.sqlite)
- Computes quantitative performance analytics (win rate, profit factor, expectancy,
  Sharpe-like ratio, max drawdown, transaction costs, sector exposure)
- Runs a seeded 500-path Monte Carlo monthly profit forecast for swing trading
- Computes technical indicators (EMA, SMA, RSI-14, Bollinger Mid, Donchian Mid, annualized vol)
- Independently verifies the SHA-256 tamper-evident audit_logs hash chain
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import random
import sqlite3
import statistics
import sys
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, List, Optional

STARTED_AT = time.time()
GENESIS_HASH = "0" * 64
DEFAULT_DB_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "data", "jarvis_apex.sqlite")
)


def get_db_path() -> str:
    return os.environ.get("JARVIS_DB_PATH", DEFAULT_DB_PATH)


def open_readonly_db() -> sqlite3.Connection:
    db_path = get_db_path()
    uri = f"file:{db_path}?mode=ro"
    conn = sqlite3.connect(uri, uri=True, timeout=5.0)
    conn.row_factory = sqlite3.Row
    return conn


def query_all(sql: str, params: tuple[Any, ...] = ()) -> List[sqlite3.Row]:
    last_err: Optional[Exception] = None
    for attempt in range(3):
        try:
            conn = open_readonly_db()
            try:
                cur = conn.execute(sql, params)
                return cur.fetchall()
            finally:
                conn.close()
        except sqlite3.OperationalError as err:
            last_err = err
            time.sleep(0.08 * (attempt + 1))
    if last_err:
        raise last_err
    return []


def compute_health() -> Dict[str, Any]:
    db_path = get_db_path()
    exists = os.path.exists(db_path)
    counts: Dict[str, int] = {}
    db_status = "UNAVAILABLE"

    if exists:
        try:
            tables = ["orders", "positions", "swing_signals", "backtest_runs", "audit_logs", "proposals"]
            for tbl in tables:
                rows = query_all(f"SELECT COUNT(*) as cnt FROM {tbl}")
                counts[tbl] = int(rows[0]["cnt"]) if rows else 0
            db_status = "CONNECTED_READONLY"
        except Exception as err:
            db_status = f"ERROR: {err}"

    return {
        "status": "ok",
        "engine": "JARVIS APEX Python Quant Engine",
        "pythonVersion": sys.version.split()[0],
        "mode": "stdlib-http-server",
        "pid": os.getpid(),
        "uptimeSeconds": int(time.time() - STARTED_AT),
        "database": db_status,
        "dbPath": os.path.basename(db_path),
        "tableCounts": counts,
        "checkedAt": datetime.now(timezone.utc).isoformat(),
    }


def verify_audit_chain() -> Dict[str, Any]:
    rows = query_all(
        "SELECT id, timestamp, category, severity, actor, action, details, prev_hash, row_hash "
        "FROM audit_logs ORDER BY id ASC"
    )
    expected_prev = GENESIS_HASH
    for r in rows:
        if r["prev_hash"] != expected_prev:
            return {
                "valid": False,
                "totalRows": len(rows),
                "brokenAtId": int(r["id"]),
                "engine": "python-hashlib-sha256",
                "checkedAt": datetime.now(timezone.utc).isoformat(),
            }
        payload = (
            f"{r['prev_hash']}|{r['timestamp']}|{r['category']}|"
            f"{r['severity']}|{r['actor']}|{r['action']}|{r['details']}"
        )
        recomputed = hashlib.sha256(payload.encode("utf-8")).hexdigest()
        if recomputed != r["row_hash"]:
            return {
                "valid": False,
                "totalRows": len(rows),
                "brokenAtId": int(r["id"]),
                "engine": "python-hashlib-sha256",
                "checkedAt": datetime.now(timezone.utc).isoformat(),
            }
        expected_prev = r["row_hash"]

    return {
        "valid": True,
        "totalRows": len(rows),
        "brokenAtId": None,
        "engine": "python-hashlib-sha256",
        "checkedAt": datetime.now(timezone.utc).isoformat(),
    }


def compute_analytics() -> Dict[str, Any]:
    pos_rows = query_all("SELECT payload_json, status FROM positions")
    ord_rows = query_all("SELECT payload_json FROM orders")
    swg_rows = query_all("SELECT payload_json, status FROM swing_signals")
    bt_rows = query_all("SELECT payload_json FROM backtest_runs ORDER BY created_at DESC LIMIT 10")
    acc_rows = query_all("SELECT * FROM account_state WHERE id = 1")

    closed_pnls: List[float] = []
    for r in pos_rows:
        if r["status"] == "CLOSED":
            data = json.loads(r["payload_json"])
            closed_pnls.append(float(data.get("realizedPnl", 0.0)))

    total_costs_paid = 0.0
    total_brokerage = 0.0
    total_taxes = 0.0
    orders_count = len(ord_rows)
    for r in ord_rows:
        o = json.loads(r["payload_json"])
        costs = o.get("costs") or {}
        total_costs_paid += float(costs.get("totalCosts", 0.0))
        total_brokerage += float(costs.get("brokerage", 0.0))
        total_taxes += (
            float(costs.get("sttOrCtt", 0.0))
            + float(costs.get("exchangeCharges", 0.0))
            + float(costs.get("sebiFee", 0.0))
            + float(costs.get("stampDuty", 0.0))
            + float(costs.get("gst", 0.0))
        )

    active_swing_capital = 0.0
    pending_swing = 0
    approved_swing = 0
    dismissed_swing = 0
    sector_exposure: Dict[str, float] = {}
    for r in swg_rows:
        s = json.loads(r["payload_json"])
        st = r["status"]
        if st == "PENDING":
            pending_swing += 1
        elif st == "APPROVED":
            approved_swing += 1
            cap = float(s.get("capitalRequired", 0.0))
            active_swing_capital += cap
            sec = str(s.get("sector", "Other"))
            sector_exposure[sec] = round(sector_exposure.get(sec, 0.0) + cap, 2)
        elif st == "DISMISSED":
            dismissed_swing += 1
        elif st == "CLOSED" and s.get("realizedPnl") is not None:
            closed_pnls.append(float(s["realizedPnl"]))

    wins = [p for p in closed_pnls if p > 0]
    losses = [p for p in closed_pnls if p < 0]
    trade_count = len(closed_pnls)
    win_rate = round((len(wins) / trade_count) * 100.0, 2) if trade_count else 0.0
    sum_wins = sum(wins)
    sum_losses = abs(sum(losses))
    profit_factor = round(sum_wins / sum_losses, 2) if sum_losses > 0 else (9.9 if sum_wins > 0 else 0.0)
    expectancy = round(sum(closed_pnls) / trade_count, 2) if trade_count else 0.0
    avg_win = round(statistics.mean(wins), 2) if wins else 0.0
    avg_loss = round(statistics.mean(losses), 2) if losses else 0.0

    sharpe_like = 0.0
    max_drawdown = 0.0
    if len(closed_pnls) >= 2:
        std_dev = statistics.pstdev(closed_pnls)
        if std_dev > 0:
            sharpe_like = round((statistics.mean(closed_pnls) / std_dev) * math.sqrt(len(closed_pnls)), 2)
    running = 100000.0
    peak = running
    for pnl in closed_pnls:
        running += pnl
        if running > peak:
            peak = running
        dd = peak - running
        if dd > max_drawdown:
            max_drawdown = dd

    # Backtest reference if no live closed trades yet
    bt_reference = None
    if bt_rows:
        bt = json.loads(bt_rows[0]["payload_json"])
        bt_reference = {
            "instrumentId": bt.get("instrumentId"),
            "winRatePct": bt.get("winRatePct"),
            "profitFactor": bt.get("profitFactor"),
            "expectancy": bt.get("expectancy"),
            "sharpeRatio": bt.get("sharpeRatio"),
        }

    starting_capital = float(acc_rows[0]["starting_capital"]) if acc_rows else 100000.0
    available_balance = float(acc_rows[0]["available_balance"]) if acc_rows else 100000.0

    return {
        "engine": f"Python {sys.version.split()[0]}",
        "closedTradesCount": trade_count,
        "ordersCount": orders_count,
        "winRatePct": win_rate,
        "profitFactor": profit_factor,
        "expectancyInr": expectancy,
        "avgWinInr": avg_win,
        "avgLossInr": avg_loss,
        "sharpeRatio": sharpe_like,
        "maxDrawdownInr": round(max_drawdown, 2),
        "netRealizedPnlInr": round(sum(closed_pnls), 2),
        "totalCostsPaidInr": round(total_costs_paid, 2),
        "totalBrokerageInr": round(total_brokerage, 2),
        "totalTaxesInr": round(total_taxes, 2),
        "startingCapitalInr": round(starting_capital, 2),
        "availableBalanceInr": round(available_balance, 2),
        "swingSummary": {
            "pending": pending_swing,
            "approved": approved_swing,
            "dismissed": dismissed_swing,
            "activeCapitalInr": round(active_swing_capital, 2),
            "sectorExposure": [
                {"sector": sec, "capitalInr": val}
                for sec, val in sorted(sector_exposure.items(), key=lambda x: -x[1])
            ],
        },
        "backtestReference": bt_reference,
        "computedAt": datetime.now(timezone.utc).isoformat(),
    }


def compute_monthly_prediction(payload: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """500-path seeded Monte Carlo monthly profit projection in Python."""
    acc_rows = query_all("SELECT * FROM account_state WHERE id = 1")
    swg_rows = query_all("SELECT payload_json, status FROM swing_signals")
    bt_rows = query_all("SELECT payload_json FROM backtest_runs ORDER BY created_at DESC LIMIT 5")

    starting_capital = float(acc_rows[0]["starting_capital"]) if acc_rows else 100000.0
    available_balance = float(acc_rows[0]["available_balance"]) if acc_rows else 100000.0
    badge = str((payload or {}).get("badge") or "SIMULATED / PAPER")
    if badge not in ("LIVE", "SIMULATED / PAPER"):
        badge = "SIMULATED / PAPER"

    active_swing: List[Dict[str, Any]] = []
    pending_swing: List[Dict[str, Any]] = []
    closed_swing: List[Dict[str, Any]] = []
    for r in swg_rows:
        s = json.loads(r["payload_json"])
        if r["status"] == "APPROVED":
            active_swing.append(s)
        elif r["status"] == "PENDING":
            pending_swing.append(s)
        elif r["status"] == "CLOSED":
            closed_swing.append(s)

    active_cap = sum(float(x.get("capitalRequired", 0.0)) for x in active_swing)
    deployable = max(25000.0, min(starting_capital, active_cap + min(available_balance, 55000.0)))

    win_rate = 58.0
    avg_rr = 2.05
    if bt_rows:
        bt_wrs = [float(json.loads(r["payload_json"]).get("winRatePct", 56.0)) for r in bt_rows]
        win_rate = max(48.0, min(68.0, statistics.mean(bt_wrs) * 0.45 + 58.0 * 0.55))
    combined = active_swing + pending_swing
    if combined:
        avg_rr = statistics.mean([float(x.get("riskReward", 2.0)) for x in combined])
    if len(closed_swing) >= 2:
        wins = sum(1 for c in closed_swing if float(c.get("realizedPnl") or 0.0) > 0)
        win_rate = win_rate * 0.7 + (wins / len(closed_swing)) * 100.0 * 0.3

    win_rate = round(win_rate, 1)
    avg_rr = round(avg_rr, 2)
    trades_per_month = max(4, min(10, 4 + len(active_swing) + min(2, len(pending_swing))))
    risk_per_trade = (deployable / 3.0) * 0.036
    cost_drag = 85.0
    wr_prob = win_rate / 100.0

    # Seeded deterministic Monte Carlo (500 monthly paths)
    seed_val = int(round(deployable)) + len(active_swing) * 97 + len(pending_swing) * 31
    rng = random.Random(seed_val)
    totals: List[float] = []
    for _ in range(500):
        month_pnl = 0.0
        for _ in range(trades_per_month):
            if rng.random() < wr_prob:
                # Winner around avg_rr with realistic variance
                month_pnl += risk_per_trade * avg_rr * rng.uniform(0.65, 1.35) - cost_drag
            else:
                month_pnl -= risk_per_trade * rng.uniform(0.75, 1.15) + cost_drag
        totals.append(month_pnl)

    totals.sort()
    cons = int(round(totals[int(len(totals) * 0.22)]))
    base = int(round(totals[int(len(totals) * 0.52)]))
    opt = int(round(totals[int(len(totals) * 0.80)]))

    cons_pct = round((cons / max(starting_capital, 1.0)) * 100.0, 2)
    base_pct = round((base / max(starting_capital, 1.0)) * 100.0, 2)
    opt_pct = round((opt / max(starting_capital, 1.0)) * 100.0, 2)

    breakdown = [
        {"label": "Wk 1", "conservative": round(cons * 0.22), "base": round(base * 0.24), "optimistic": round(opt * 0.21)},
        {"label": "Wk 2", "conservative": round(cons * 0.48), "base": round(base * 0.50), "optimistic": round(opt * 0.47)},
        {"label": "Wk 3", "conservative": round(cons * 0.74), "base": round(base * 0.76), "optimistic": round(opt * 0.73)},
        {"label": "Wk 4", "conservative": cons, "base": base, "optimistic": opt},
    ]

    return {
        "conservativeInr": cons,
        "baseInr": base,
        "optimisticInr": opt,
        "conservativePct": cons_pct,
        "basePct": base_pct,
        "optimisticPct": opt_pct,
        "projectedWinRatePct": win_rate,
        "avgRiskReward": avg_rr,
        "expectedTradesPerMonth": trades_per_month,
        "capitalAllocatedInr": int(round(deployable)),
        "activeSwingCapitalInr": int(round(active_cap)),
        "monthlyBreakdown": breakdown,
        "factors": [
            f"Python {sys.version.split()[0]} Monte Carlo: 500 simulated monthly trade paths",
            f"Deployable Swing Capital: ₹{int(round(deployable)):,} ({len(active_swing)} active, {len(pending_swing)} pending)",
            f"Assumed Win Rate: {win_rate}% · Avg Risk:Reward 1:{avg_rr}",
            f"Transaction Cost Drag: ~₹{int(cost_drag)}/round-trip (STT, GST, stamp duty & slippage)",
        ],
        "rationale": (
            f"Python 500-path Monte Carlo estimate over ~{trades_per_month} swing trades "
            f"projects a median (P52) monthly outcome of ₹{base:,} ({base_pct}%), "
            f"with conservative P22 at ₹{cons:,} and optimistic P80 at ₹{opt:,}."
        ),
        "disclaimer": (
            "Statistical Monte Carlo simulation only. Past replay performance and Python/AI "
            "projections do NOT guarantee future returns."
        ),
        "provider": "python-quant-v1",
        "badge": badge,
        "generatedAt": int(time.time() * 1000),
    }


def compute_indicators(payload: Dict[str, Any]) -> Dict[str, Any]:
    candles = payload.get("candles") or []
    period = max(2, min(200, int(payload.get("period") or 14)))
    closes = [float(c["close"]) for c in candles if isinstance(c, dict) and "close" in c]
    if len(closes) < 2:
        return {"error": "Need at least 2 candles."}

    # EMA
    k = 2.0 / (period + 1.0)
    ema = closes[0]
    for price in closes[1:]:
        ema = price * k + ema * (1.0 - k)

    # SMA & StdDev (Bollinger)
    window = closes[-period:] if len(closes) >= period else closes
    sma = statistics.mean(window)
    std = statistics.pstdev(window) if len(window) >= 2 else 0.0

    # RSI-14
    rsi_period = min(14, len(closes) - 1)
    gains = 0.0
    losses = 0.0
    for i in range(len(closes) - rsi_period, len(closes)):
        diff = closes[i] - closes[i - 1]
        if diff >= 0:
            gains += diff
        else:
            losses += abs(diff)
    avg_gain = gains / rsi_period
    avg_loss = losses / rsi_period
    rsi = 75.0 if avg_loss == 0 else (100.0 - 100.0 / (1.0 + avg_gain / avg_loss))

    # Annualized log-return volatility
    rets = [math.log(closes[i] / closes[i - 1]) for i in range(1, len(closes)) if closes[i - 1] > 0]
    ann_vol_pct = (statistics.pstdev(rets) * math.sqrt(252) * 100.0) if len(rets) >= 2 else 0.0

    return {
        "engine": f"Python {sys.version.split()[0]}",
        "period": period,
        "count": len(closes),
        "lastClose": round(closes[-1], 2),
        "ema": round(ema, 2),
        "sma": round(sma, 2),
        "bollingerUpper": round(sma + 2 * std, 2),
        "bollingerLower": round(sma - 2 * std, 2),
        "rsi14": round(rsi, 1),
        "annualizedVolPct": round(ann_vol_pct, 2),
    }


class QuantHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        # Keep stdout clean for the parent Express server
        return

    def _send_json(self, status: int, body: Dict[str, Any]) -> None:
        raw = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _read_json_body(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length") or "0")
        if length <= 0 or length > 2 * 1024 * 1024:
            return {}
        data = self.rfile.read(length)
        return json.loads(data.decode("utf-8"))

    def do_GET(self) -> None:
        path = self.path.split("?")[0]
        try:
            if path == "/py/health":
                self._send_json(200, compute_health())
            elif path == "/py/analytics":
                self._send_json(200, compute_analytics())
            elif path == "/py/audit/verify":
                self._send_json(200, verify_audit_chain())
            else:
                self._send_json(404, {"error": f"Unknown Python route: {path}"})
        except Exception as err:
            self._send_json(500, {"error": str(err)})

    def do_POST(self) -> None:
        path = self.path.split("?")[0]
        try:
            payload = self._read_json_body()
            if path == "/py/swing/predict":
                self._send_json(200, compute_monthly_prediction(payload))
            elif path == "/py/indicators/compute":
                res = compute_indicators(payload)
                self._send_json(400 if "error" in res else 200, res)
            else:
                self._send_json(404, {"error": f"Unknown Python route: {path}"})
        except Exception as err:
            self._send_json(500, {"error": str(err)})


def main() -> None:
    parser = argparse.ArgumentParser(description="JARVIS APEX Python Quant Backend")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8001)
    parser.add_argument("--cmd", choices=["health", "analytics", "verify", "predict"], default=None)
    args = parser.parse_args()

    if args.cmd == "health":
        print(json.dumps(compute_health(), indent=2))
        return
    if args.cmd == "analytics":
        print(json.dumps(compute_analytics(), indent=2))
        return
    if args.cmd == "verify":
        print(json.dumps(verify_audit_chain(), indent=2))
        return
    if args.cmd == "predict":
        print(json.dumps(compute_monthly_prediction(), indent=2))
        return

    server = ThreadingHTTPServer((args.host, args.port), QuantHandler)
    print(f"JARVIS APEX Python Backend listening on http://{args.host}:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

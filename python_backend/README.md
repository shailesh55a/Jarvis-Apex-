# JARVIS APEX Python Quant Backend

A real **Python 3.11** quantitative analytics & verification service using the Python standard library only (`sqlite3`, `http.server`, `statistics`, `random`, `hashlib`, `math`).

It is automatically spawned and managed on `http://127.0.0.1:8001` by `server.ts`, and reads the shared SQLite ledger (`data/jarvis_apex.sqlite`) in read-only mode so it never conflicts with live paper-ledger writes.

## Endpoints (proxied behind auth via `/api/python/*`)
- `GET /py/health` — Runtime version, uptime, PID, and SQLite table counts
- `GET /py/analytics` — Win rate, profit factor, expectancy, avg win/loss, Sharpe-like ratio, max drawdown, brokerage/taxes breakdown, and swing sector exposure
- `POST /py/swing/predict` — Seeded 500-path Monte Carlo monthly profit projection (P22 / P52 / P80)
- `POST /py/indicators/compute` — EMA, SMA, Bollinger bands, RSI-14, annualized volatility
- `GET /py/audit/verify` — Independent SHA-256 hash-chain verification over `audit_logs`

## Run Standalone
```bash
python3 python_backend/app.py --port 8001
python3 python_backend/app.py --cmd health
python3 python_backend/app.py --cmd analytics
python3 python_backend/app.py --cmd predict
```

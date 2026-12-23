from __future__ import annotations

import argparse
import json
from pathlib import Path

import pandas as pd

from src.evaluation.backtest import run_walk_forward_backtest
from src.pipeline import run_daily_predict, run_weekly_retrain


def main() -> None:
    parser = argparse.ArgumentParser(description="Entrypoint worker cho ml-engine_Noirise.")
    parser.add_argument(
        "--mode",
        choices=("daily", "weekly", "backtest"),
        default="daily",
        help="Chế độ chạy pipeline.",
    )
    parser.add_argument("--branch-id", type=str, default=None, help="Chỉ chạy cho một branch_id cụ thể.")
    parser.add_argument("--db-url", type=str, default=None, help="Override DATABASE_URL.")
    parser.add_argument(
        "--data-path",
        type=str,
        default=None,
        help="Đường dẫn CSV synthetic cho chế độ --mode backtest.",
    )
    parser.add_argument("--test-days", type=int, default=30, help="Số ngày test cuối cho backtest.")
    args = parser.parse_args()

    if args.mode == "daily":
        results = run_daily_predict(database_url=args.db_url, branch_id=args.branch_id)
        print(json.dumps(results, ensure_ascii=False, indent=2))
        return

    if args.mode == "weekly":
        results = run_weekly_retrain(database_url=args.db_url, branch_id=args.branch_id)
        print(json.dumps(results, ensure_ascii=False, indent=2))
        return

    if not args.data_path:
        raise SystemExit("--data-path là bắt buộc khi chạy --mode backtest")
    path = Path(args.data_path)
    df = pd.read_csv(path)
    df["usage_date"] = pd.to_datetime(df["usage_date"]).dt.date
    report = run_walk_forward_backtest(
        df,
        test_days=args.test_days,
        dataset_label="synthetic",
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

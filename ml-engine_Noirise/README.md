# ml-engine_Noirise

Module AI/ML độc lập cho hệ thống quản lý nhà hàng **Noirise**, vận hành theo luồng batch an toàn:

```text
PostgreSQL (bảng nghiệp vụ)
   -> usage_loader.py (single source of truth từ inventory_movements)
   -> outlier_filter.py -> feature_builder.py
   -> cold_start_router.py (3 tầng theo số ngày dữ liệu sạch)
   -> forecaster.py | anomaly.py | combo_optimizer.py
   -> PostgreSQL (bảng ml_forecasts, ml_anomaly_alerts, ml_combo_suggestions, ml_model_runs)
   -> back-end_Noirise (đọc trả về API cho front-end_Noirise)
```

## Cài đặt nhanh

```bash
cd ml-engine_Noirise
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

## Lệnh chạy chính

- Sinh dữ liệu giả lập synthetic (180 ngày, mặc định lưu CSV vào `./data/`, **không đụng DB `noirise`**):
  ```bash
  python -m scripts.generate_mock_data --days 180 --dry-run
  ```
- Chạy backtest walk-forward 180 ngày trên dữ liệu synthetic:
  ```bash
  python -m scripts.worker --mode backtest --data-path data/mock_usage_180d.csv
  ```
- Chạy dự báo hàng ngày (`daily`) hoặc huấn luyện lại hàng tuần (`weekly`):
  ```bash
  python -m scripts.worker --mode daily
  python -m scripts.worker --mode weekly
  ```

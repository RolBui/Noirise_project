FROM python:3.11-slim

WORKDIR /app

# libgomp1 is required by LightGBM on Linux
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY src ./src
COPY scripts ./scripts

RUN mkdir -p /app/artifacts /app/data

ENV PYTHONPATH=/app
ENV ML_ARTIFACTS_DIR=/app/artifacts
ENV ML_DATA_DIR=/app/data

# Chạy worker dự báo hàng ngày (override command để chạy weekly-retrain hoặc backtest)
CMD ["python", "-m", "scripts.worker", "--mode", "daily"]

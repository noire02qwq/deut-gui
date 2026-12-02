# 构建参数 DEVICE=cpu|cuda
# 上下文为仓库根目录（需要 vendor/DuET）
ARG DEVICE=cpu

# ---------- CPU 基础镜像 ----------
FROM python:3.11-slim AS base-cpu
ARG DEVICE
ENV DEVICE=${DEVICE} \
    PIP_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple
RUN set -eux; \
    for f in /etc/apt/sources.list /etc/apt/sources.list.d/*; do \
      [ -f "$f" ] && sed -i 's|deb.debian.org|mirrors.tuna.tsinghua.edu.cn|g; s|security.debian.org|mirrors.tuna.tsinghua.edu.cn|g' "$f" || true; \
    done; \
    apt-get update && apt-get install -y --no-install-recommends \
        ffmpeg gcc python3-dev \
    && rm -rf /var/lib/apt/lists/*
COPY inference/requirements.txt /tmp/requirements.txt
# 本地 CPU 轮子（构建网络不稳时的可靠路径）；缺失时回退到 pytorch 官方源
COPY inference/wheels /tmp/wheels
RUN set -eux; \
    if ls /tmp/wheels/torch-*.whl >/dev/null 2>&1; then \
      pip install --no-cache-dir /tmp/wheels/torch-*.whl /tmp/wheels/torchaudio-*.whl; \
    else \
      pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu \
        "torch>=2.5,<3" "torchaudio>=2.5,<3"; \
    fi; \
    pip install --no-cache-dir -r /tmp/requirements.txt

# ---------- CUDA 基础镜像 ----------
FROM pytorch/pytorch:2.5.1-cuda12.4-cudnn9-runtime AS base-cuda
ARG DEVICE
ENV DEVICE=${DEVICE} \
    PIP_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple
RUN set -eux; \
    for f in /etc/apt/sources.list /etc/apt/sources.list.d/*; do \
      [ -f "$f" ] && sed -i 's|archive.ubuntu.com|mirrors.tuna.tsinghua.edu.cn|g; s|security.ubuntu.com|mirrors.tuna.tsinghua.edu.cn|g; s|deb.debian.org|mirrors.tuna.tsinghua.edu.cn|g; s|security.debian.org|mirrors.tuna.tsinghua.edu.cn|g' "$f" || true; \
    done; \
    apt-get update && apt-get install -y --no-install-recommends \
        ffmpeg gcc python3-dev \
    && rm -rf /var/lib/apt/lists/*
COPY inference/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt

# ---------- 统一装配 ----------
FROM base-${DEVICE} AS final
WORKDIR /app

COPY vendor/DuET /opt/vendor/DuET
# [audio] 额外引入 transkun==2.0.1（音频 → performance MIDI 前端）
RUN pip install --no-cache-dir "/opt/vendor/DuET[audio]" \
    && rm -rf /root/.cache/pip

COPY inference/app /app/app

ENV DATA_DIR=/data \
    MODEL_ID=Wayne42/DuET \
    DEVICE=auto \
    PREFETCH_MODEL=1 \
    TORCH_THREADS=4 \
    PYTHONUNBUFFERED=1

EXPOSE 8001
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001", "--timeout-keep-alive", "600"]

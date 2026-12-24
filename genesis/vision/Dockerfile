FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    OPENBLAS_NUM_THREADS=1 \
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    PORT=8080

WORKDIR /app
COPY requirements.txt .
# The temporary upstream Pillow fix must be compiled from its immutable source commit.
RUN apt-get update && apt-get install -y --no-install-recommends libvips42 libjpeg62-turbo zlib1g libwebp7 libwebpdemux2 libwebpmux3 libtiff6 libopenjp2-7 libfreetype6 liblcms2-2 build-essential git libjpeg-dev zlib1g-dev libwebp-dev libtiff-dev libopenjp2-7-dev libfreetype6-dev liblcms2-dev \
    && python -m pip install --no-cache-dir -r requirements.txt \
    && apt-get purge -y --auto-remove build-essential git libjpeg-dev zlib1g-dev libwebp-dev libtiff-dev libopenjp2-7-dev libfreetype6-dev liblcms2-dev \
    && rm -rf /var/lib/apt/lists/*

COPY quality.py media_pipeline.py local_queue.py sanitize.py cloud_worker.py ./

RUN useradd --create-home --shell /usr/sbin/nologin worker
USER worker

EXPOSE 8080

CMD ["python", "cloud_worker.py"]

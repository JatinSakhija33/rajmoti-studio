# Prepared deployment artifact. Build and deployment require approved model files.
FROM python:3.13.5-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 VIPS_CONCURRENCY=1
WORKDIR /app
COPY genesis/vision/requirements*.txt /app/genesis/vision/
COPY genesis/inference_service/requirements.txt /app/genesis/inference_service/
# Build the pinned Pillow source, keep its runtime image libraries, remove build-only tooling.
RUN apt-get update && apt-get install -y --no-install-recommends libjpeg62-turbo zlib1g libwebp7 libwebpdemux2 libwebpmux3 libtiff6 libopenjp2-7 libfreetype6 liblcms2-2 build-essential git libjpeg-dev zlib1g-dev libwebp-dev libtiff-dev libopenjp2-7-dev libfreetype6-dev liblcms2-dev \
    && python -m pip install --no-cache-dir -r genesis/inference_service/requirements.txt \
    && apt-get purge -y --auto-remove build-essential git libjpeg-dev zlib1g-dev libwebp-dev libtiff-dev libopenjp2-7-dev libfreetype6-dev liblcms2-dev \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --uid 10001 --create-home inference
COPY genesis/vision/ /app/genesis/vision/
COPY genesis/inference_service/ /app/genesis/inference_service/
# Supply only the two verified, commercially approved model weights through BuildKit.
COPY --from=models /yunet.onnx /app/models/yunet.onnx
COPY --from=models /auraface.onnx /app/models/auraface.onnx
USER 10001
EXPOSE 8080
CMD ["python", "-m", "uvicorn", "genesis.inference_service.app:app", "--host", "0.0.0.0", "--port", "8080", "--workers", "1", "--no-access-log"]

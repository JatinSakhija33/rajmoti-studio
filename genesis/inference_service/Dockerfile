# Prepared deployment artifact. Build and deployment require approved model files.
FROM python:3.13.5-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 VIPS_CONCURRENCY=1
WORKDIR /app
COPY genesis/vision/requirements*.txt /app/genesis/vision/
COPY genesis/inference_service/requirements.txt /app/genesis/inference_service/
RUN python -m pip install --no-cache-dir -r genesis/inference_service/requirements.txt && useradd --uid 10001 --create-home inference
COPY genesis/vision/ /app/genesis/vision/
COPY genesis/inference_service/ /app/genesis/inference_service/
# Supply only the two verified, commercially approved model weights through BuildKit.
COPY --from=models /yunet.onnx /app/models/yunet.onnx
COPY --from=models /auraface.onnx /app/models/auraface.onnx
USER 10001
EXPOSE 8080
CMD ["python", "-m", "uvicorn", "genesis.inference_service.app:app", "--host", "0.0.0.0", "--port", "8080", "--workers", "1", "--no-access-log"]

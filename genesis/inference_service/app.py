"""Private CPU inference fallback. Event authorization and downloads stay in the gateway."""

import asyncio
import base64
from contextlib import asynccontextmanager
import hmac
import json
import os
from pathlib import Path
import sys
import time
import uuid
import numpy as np
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "vision"))

MAX_BODY = 220000


def decode_tensor(value):
    if not isinstance(value, str) or len(value) > 200704:
        raise ValueError("Unsupported aligned tensor")
    raw = base64.b64decode(value, validate=True)
    if len(raw) != 3 * 112 * 112 * 4:
        raise ValueError("Unsupported aligned tensor")
    tensor = np.frombuffer(raw, dtype="<f4").reshape(1, 3, 112, 112)
    if not np.isfinite(tensor).all() or np.max(np.abs(tensor)) > 1.001:
        raise ValueError("Invalid normalized face tensor")
    return tensor


def create_app(engine_factory=None):
    @asynccontextmanager
    async def lifespan(app):
        if engine_factory is None:
            from face_pipeline import FaceEngine

            # The deployed model registry must contain an explicit reviewed approval.
            app.state.engine = FaceEngine(
                os.environ.get("GENESIS_MODEL_DIRECTORY", "/app/models")
            )
        else:
            app.state.engine = engine_factory()
        app.state.semaphore = asyncio.Semaphore(1)
        app.state.nonces = {}
        yield
        app.state.nonces.clear()

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @app.get("/health")
    async def health():
        return {
            "ready": hasattr(app.state, "engine"),
            "provider": "cpu",
            "dimension": 512,
        }

    @app.post("/infer")
    async def infer(request: Request):
        secret = os.environ.get("GENESIS_SERVICE_BEARER", "")
        supplied = request.headers.get("X-Genesis-Service-Token", "")
        if len(secret) < 32 or not hmac.compare_digest(
            secret.encode(), supplied.encode()
        ):
            return JSONResponse(
                {"error": "Authorized gateway required"}, status_code=401
            )
        body = bytearray()
        async for chunk in request.stream():
            body.extend(chunk)
            if len(body) > MAX_BODY:
                return JSONResponse(
                    {"error": "Input exceeds the limit"}, status_code=413
                )
        try:
            payload = json.loads(body)
            identifier = str(uuid.UUID(payload["requestId"]))
            expires = payload["expiresAt"]
            if (
                not isinstance(expires, (float, int))
                or not time.time() < expires <= time.time() + 120
            ):
                raise ValueError("Expired inference request")
            tensor = decode_tensor(payload["tensorBase64"])
        except (ValueError, TypeError, KeyError, json.JSONDecodeError):
            return JSONResponse(
                {"error": "Invalid or expired inference input"}, status_code=400
            )
        now = time.time()
        app.state.nonces = {
            key: expiry for key, expiry in app.state.nonces.items() if expiry > now
        }
        if identifier in app.state.nonces:
            return JSONResponse(
                {"error": "Inference request was already accepted"}, status_code=409
            )
        if len(app.state.nonces) >= 1000 or app.state.semaphore.locked():
            return JSONResponse(
                {"error": "Inference capacity is busy"},
                status_code=429,
                headers={"Retry-After": "5"},
            )
        app.state.nonces[identifier] = expires
        started = time.perf_counter()
        async with app.state.semaphore:
            try:
                vector = await asyncio.to_thread(app.state.engine.embed, tensor)
                return {
                    "embedding": vector.tolist(),
                    "dimension": 512,
                    "milliseconds": 1000 * (time.perf_counter() - started),
                }
            finally:
                # Raw tensor/body references are discarded after the request. No selfie is persisted.
                body.clear()

    return app


app = create_app()

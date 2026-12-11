import base64
from pathlib import Path
import sys
import os
import time
import unittest
import uuid
from unittest.mock import patch
import numpy as np
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from genesis.inference_service.app import create_app


class InferenceServiceTests(unittest.TestCase):
    def test_private_gateway_input_limits_nonce_and_output(self):
        class SyntheticEngine:
            def embed(self, value):
                result = np.zeros(512, dtype=np.float32)
                result[0] = 1
                return result

        app = create_app(SyntheticEngine)
        with patch.dict(
            os.environ,
            {"GENESIS_SERVICE_BEARER": "synthetic-private-token-material-for-tests"},
        ), TestClient(app) as client:
            payload = {
                "requestId": str(uuid.uuid4()),
                "expiresAt": time.time() + 60,
                "tensorBase64": base64.b64encode(
                    np.zeros((1, 3, 112, 112), dtype="<f4").tobytes()
                ).decode(),
            }
            self.assertEqual(client.post("/infer", json=payload).status_code, 401)
            headers = {"X-Genesis-Service-Token": os.environ["GENESIS_SERVICE_BEARER"]}
            accepted = client.post("/infer", json=payload, headers=headers)
            self.assertEqual(accepted.status_code, 200)
            self.assertEqual(len(accepted.json()["embedding"]), 512)
            self.assertEqual(
                client.post("/infer", json=payload, headers=headers).status_code, 409
            )
            self.assertEqual(
                client.post(
                    "/infer", content=b"x" * 220001, headers=headers
                ).status_code,
                413,
            )
            self.assertEqual(
                client.post(
                    "/infer", json={**payload, "expiresAt": 0}, headers=headers
                ).status_code,
                400,
            )

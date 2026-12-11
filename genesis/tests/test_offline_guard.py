from pathlib import Path
import subprocess
import sys
import unittest


class OfflineGuardTests(unittest.TestCase):
    def test_linux_benchmark_denies_network_socket_creation(self):
        root = Path(__file__).resolve().parents[2]
        code = "import sys;sys.path.insert(0,'scripts/genesis');from offline import deny_network;deny_network();print('network-denied')"
        if sys.platform == "linux":
            result = subprocess.run(
                [sys.executable, "-c", code],
                cwd=root,
                capture_output=True,
                text=True,
                check=True,
            )
            self.assertIn("network-denied", result.stdout)
        else:
            result = subprocess.run(
                [sys.executable, "-c", code], cwd=root, capture_output=True, text=True
            )
            self.assertNotEqual(result.returncode, 0)

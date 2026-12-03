import unittest
from semantic import rank
from model_setup import REGISTRY
class SemanticContractTests(unittest.TestCase):
    def test_ranking(self):
        self.assertEqual(rank([[1,0],[0,1],[-1,0]],[1,0]).tolist(),[0,1,2])
        with self.assertRaises(ValueError):rank([[1,0]],[1,2,3])
    def test_registry(self):
        self.assertEqual(len(REGISTRY["revision"]),40)
        self.assertEqual(len(REGISTRY["sha256"]),64)
        self.assertEqual(REGISTRY["license"],"Apache-2.0")

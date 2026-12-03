import unittest
import numpy as np
from editing import fit
class EditingTests(unittest.TestCase):
    def test_holdout_improves_over_mean_on_synthetic_linear_data(self):
        rng=np.random.default_rng(42)
        x=rng.normal(size=(80,6));weights=rng.normal(size=(6,8));y=x@weights
        m=fit(x[:60],y[:60],x[60:],y[60:])
        self.assertLess(np.mean(m["heldoutMAE"]),np.mean(m["baselineMAE"]))

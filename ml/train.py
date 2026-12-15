"""Export Isolation Forest path lengths for dependency-free Node inference."""
from pathlib import Path
import json
import numpy as np
from sklearn.ensemble import IsolationForest

rng = np.random.default_rng(42)
# Historical per-session outbound KB and duration in seconds, synthetic.
baseline = np.exp(rng.normal([6, 4], [1.1, 1], (4000, 2)))
model = IsolationForest(n_estimators=48, max_samples=128,
                        contamination=0.02, random_state=42).fit(baseline)


def adjustment(n):
    if n <= 2:
        return float(n - 1)
    return 2 * (np.log(n - 1) + np.euler_gamma) - 2 * (n - 1) / n


def export(t, i=0, depth=0):
    if t.children_left[i] == -1:
        return depth + adjustment(t.n_node_samples[i])
    return [int(t.feature[i]), t.threshold[i],
            export(t, t.children_left[i], depth + 1),
            export(t, t.children_right[i], depth + 1)]


data = dict(trees=[export(e.tree_) for e in model.estimators_],
            scale=adjustment(model.max_samples_), threshold=-model.offset_,
            checks=[-s for s in model.score_samples([[400, 60], [50000, 9000]])])
Path(__file__).with_name('model.json').write_text(json.dumps(data))
print(data['checks'], data['threshold'])

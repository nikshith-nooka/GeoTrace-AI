"""Score the shipped photo haze head against two baselines on the test split, per source.

  majority     : always the most common label of the training split (no model at all)
  colour stats : logistic regression on 12 plain image statistics (mean R, G, B, saturation, brightness and its
                 spread, for the whole photo and for its top third, where the sky usually is), trained on the
                 same train split, C chosen on val the same way as ml/train.py
  shipped head : public/models/haze-head.json on DINOv2-small features (the model the app runs)

Input:  ml/data/labels.csv, ml/data/images/ (ml/prepare.py), ml/data/features.f32 (scripts/extract_features.ts)
Output: ml/reports/metrics.json (tests/about.test.ts checks the About page against it)
Usage:  ml/.venv/bin/python ml/metrics.py
"""
import json
from datetime import date

import numpy as np
from PIL import Image
from sklearn.metrics import accuracy_score, f1_score, roc_auc_score

from train import GRID, ROOT, fit, load, prob


def colour_stats(path):
    img = Image.open(ROOT / path).convert("RGB").resize((128, 128))
    rgb, hsv = np.asarray(img, dtype=np.float32) / 255, np.asarray(img.convert("HSV"), dtype=np.float32) / 255
    out = []
    for part, h in ((rgb, hsv), (rgb[:43], hsv[:43])):  # whole photo, top third
        out += [part[..., 0].mean(), part[..., 1].mean(), part[..., 2].mean(), h[..., 1].mean(), h[..., 2].mean(), h[..., 2].std()]
    return out


def scores(y, p):
    pred = (p >= 0.5).astype(int)
    out = {"n": int(len(y)), "accuracy": round(float(accuracy_score(y, pred)), 4), "macro_f1": round(float(f1_score(y, pred, average="macro")), 4)}
    out["roc_auc"] = round(float(roc_auc_score(y, p)), 4) if len(set(y)) == 2 and len(set(np.round(p, 9))) > 1 else 0.5
    return out


def main():
    rows, X = load()
    y = np.array([1 if r["label"] == "hazy" else 0 for r in rows])
    split = np.array([r["split"] for r in rows])
    src = np.array([r["source"] for r in rows])
    sources = sorted(set(src))
    tr = split == "train"

    head = json.loads((ROOT / "public" / "models" / "haze-head.json").read_text())
    p_head = prob(np.array(head["w"]), head["b"], X)

    majority = int(y[tr].mean() >= 0.5)
    p_major = np.full(len(y), float(majority))

    C = np.array([colour_stats(r["path"]) for r in rows], dtype=np.float32)

    def val_f1(w, b):
        return float(np.mean([f1_score(y[(split == "val") & (src == s)], (prob(w, b, C[(split == "val") & (src == s)]) >= 0.5).astype(int), average="macro") for s in sources]))
    best = max((fit(C[tr], y[tr], c) + (c,) for c in GRID), key=lambda t: val_f1(t[0], t[1]))
    p_colour = prob(best[0], best[1], C)

    report = {
        "date": date.today().isoformat(),
        "task": "photo looks clear (0) or hazy (1); test split, scored per source",
        "dataset": {"sapid": "SAPID, Mendeley Data, DOI 10.17632/j654cspb6r.2, CC BY 4.0",
                    "commons": "Wikimedia Commons photos, per-file free licences (ml/data_manifest.json)",
                    "split": "StratifiedGroupKFold(5, seed 42) by session/uploader (ml/prepare.py)"},
        "shipped_head": head["version"],
        "majority_label": ["clear", "hazy"][majority],
        "colour_stats_C": best[2],
        "test": {},
    }
    for s in sources:
        m = (split == "test") & (src == s)
        report["test"][s] = {
            "counts": {"clear": int((y[m] == 0).sum()), "hazy": int((y[m] == 1).sum())},
            "majority": scores(y[m], p_major[m]),
            "colour_stats": scores(y[m], p_colour[m]),
            "shipped_head": scores(y[m], p_head[m]),
        }
    (ROOT / "ml" / "reports" / "metrics.json").write_text(json.dumps(report, indent=1) + "\n")
    print(json.dumps(report["test"], indent=1))


if __name__ == "__main__":
    main()

"""Train the photo haze head on DINOv2 features, choose settings on val, score the test split once.

Input:  ml/data/labels.csv (ml/prepare.py), ml/data/features.f32 + features.json (scripts/extract_features.ts)
Output: public/models/haze-head.json  (logistic regression, scaler folded into the weights)
        ml/reports/haze.json

Two training sets are compared on val, to see how much the SAPID photos alone generalise:
  "sapid"    : SAPID train photos only
  "combined" : SAPID + Wikimedia Commons train photos
The regularisation strength C (grid below) and the training set are chosen by val macro-F1 (both sources
weighted equally). Only then is the test split scored, once, and reported per source.

--feedback FILE adds exported in-app feedback (geotrace-photo-feedback.json) to the training split only,
so test numbers stay comparable between retrains.
Usage: ml/.venv/bin/python ml/train.py [--feedback file.json]
"""
import argparse
import csv
import json
from datetime import date
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, roc_auc_score
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "ml" / "data"
GRID = [0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1.0]


def load():
    rows = list(csv.DictReader(open(DATA / "labels.csv")))
    meta = json.loads((DATA / "features.json").read_text())
    X = np.fromfile(DATA / "features.f32", dtype=np.float32).reshape(meta["rows"], meta["dim"])
    assert len(rows) == len(X)
    return rows, X


def fit(X, y, C):
    sc = StandardScaler().fit(X)
    clf = LogisticRegression(C=C, max_iter=5000, class_weight="balanced").fit(sc.transform(X), y)
    w = clf.coef_[0] / sc.scale_
    b = clf.intercept_[0] - float(np.dot(w, sc.mean_))
    return w, b


def prob(w, b, X):
    return 1 / (1 + np.exp(-(X @ w + b)))


def scores(y, p):
    pred = (p >= 0.5).astype(int)
    out = {"n": int(len(y)), "accuracy": round(accuracy_score(y, pred), 4), "macro_f1": round(f1_score(y, pred, average="macro"), 4),
           "confusion_clear_hazy": confusion_matrix(y, pred, labels=[0, 1]).tolist()}
    if len(set(y)) == 2:
        out["roc_auc"] = round(roc_auc_score(y, p), 4)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--feedback")
    args = ap.parse_args()
    rows, X = load()
    y = np.array([1 if r["label"] == "hazy" else 0 for r in rows])
    split = np.array([r["split"] for r in rows])
    src = np.array([r["source"] for r in rows])
    sources = sorted(set(src))

    fb_X, fb_y = np.zeros((0, X.shape[1]), dtype=np.float32), np.zeros(0, dtype=int)
    if args.feedback:
        fb = json.loads(Path(args.feedback).read_text())
        fb = [f for f in fb if len(f["features"]) == X.shape[1]]
        fb_X = np.array([f["features"] for f in fb], dtype=np.float32)
        fb_y = np.array([1 if f["label"] == "hazy" else 0 for f in fb])
        print(f"feedback: {len(fb)} rows added to train")

    def val_score(w, b):  # mean macro-F1 over sources present in val
        f1s = [f1_score(y[(split == "val") & (src == s)], (prob(w, b, X[(split == "val") & (src == s)]) >= 0.5).astype(int), average="macro")
               for s in sources if ((split == "val") & (src == s)).any()]
        return float(np.mean(f1s))

    trials = []
    for name in ["sapid", "combined"]:
        tr = (split == "train") & ((src == "sapid") if name == "sapid" else np.ones(len(y), bool))
        for C in GRID:
            w, b = fit(np.vstack([X[tr], fb_X]), np.concatenate([y[tr], fb_y]), C)
            trials.append({"train_set": name, "C": C, "val_macro_f1": round(val_score(w, b), 4), "w": w, "b": b})
            print(name, C, trials[-1]["val_macro_f1"])
    best = max(trials, key=lambda t: t["val_macro_f1"])
    print("chosen:", best["train_set"], best["C"])

    # The single test evaluation, per source, for both training sets at their best C (the chosen one is deployed).
    report = {"date": date.today().isoformat(), "features": "DINOv2-small int8, CLS + mean patch (768)",
              "labels": "clear = SAPID Good / Commons blue sky; hazy = SAPID Moderate or worse / Commons smog and haze",
              "grid": GRID, "chosen": {"train_set": best["train_set"], "C": best["C"], "val_macro_f1": best["val_macro_f1"]},
              "val": [{k: t[k] for k in ("train_set", "C", "val_macro_f1")} for t in trials],
              "counts": {s: {sp: {lab: int(((split == sp) & (src == s) & (y == i)).sum()) for i, lab in enumerate(["clear", "hazy"])}
                             for sp in ["train", "val", "test"]} for s in sources},
              "test": {}}
    for name in ["sapid", "combined"]:
        t = max((t for t in trials if t["train_set"] == name), key=lambda t: t["val_macro_f1"])
        res = {"C": t["C"]}
        for s in sources:
            m = (split == "test") & (src == s)
            if m.any():
                res[s] = scores(y[m], prob(t["w"], t["b"], X[m]))
        # SAPID by AQI class: share of test photos called hazy
        m = (split == "test") & (src == "sapid")
        p = prob(t["w"], t["b"], X)
        res["sapid_hazy_rate_by_class"] = {c: round(float((p[m & (np.array([r["aqi_class"] for r in rows]) == c)] >= 0.5).mean()), 3)
                                           for c in sorted({r["aqi_class"] for r in rows if r["source"] == "sapid"})
                                           if (m & (np.array([r["aqi_class"] for r in rows]) == c)).any()}
        report["test"][name] = res
    (ROOT / "ml" / "reports").mkdir(parents=True, exist_ok=True)
    (ROOT / "ml" / "reports" / "haze.json").write_text(json.dumps(report, indent=1) + "\n")

    # Deploy exactly the head that was scored on test (trained on the train split only).
    w, b = best["w"], best["b"]
    head = {"dim": int(X.shape[1]), "labels": ["clear", "hazy"], "w": [round(float(v), 7) for v in w], "b": round(float(b), 7),
            "version": f"{report['date']} {best['train_set']} C={best['C']}"}
    (ROOT / "public" / "models" / "haze-head.json").write_text(json.dumps(head) + "\n")
    print(json.dumps(report["test"], indent=1))


if __name__ == "__main__":
    main()

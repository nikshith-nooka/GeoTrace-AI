"""Prepare the photo set: labels, groups, train/val/test splits and resized copies.

Label (what the app predicts): "clear" = good air, "hazy" = not-good air.
  SAPID:   class 1_Good -> clear; 2_Moderate, 3_USG, 4_Unhealthy, 5_Very_Unhealthy -> hazy (AQI above 50).
  Commons: blue-sky categories -> clear; smog/haze categories -> hazy. Files whose title names a chart, map,
           molecule, instrument and so on are dropped (NOT_A_SCENE below). The haze categories are noisy (fireworks,
           sunsets, satellite images), so every hazy photo was looked at by hand: only titles listed in
           ml/commons_review.json "hazy_keep" are used, and clear titles in "clear_drop" are removed.

Groups keep near-copies on one side of a split:
  SAPID:   photos taken on the same day (EXIF date). Photos without EXIF (all of classes 3 to 5) are grouped by
           runs of consecutive IMG numbers (a gap of more than 5 numbers starts a new group).
  Commons: the uploader.
Splits: StratifiedGroupKFold(5, seed 42) on the groups, stratified by source and AQI class -> fold 0 test, fold 1 val, folds 2-4 train.

Output: ml/data/images/... (shortest side 256 px, EXIF rotation applied) and ml/data/labels.csv.
Usage: ml/.venv/bin/python ml/prepare.py
"""
import csv
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from sklearn.model_selection import StratifiedGroupKFold

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "ml" / "data" / "raw"
OUT = ROOT / "ml" / "data" / "images"


def exif_day(path: Path) -> str | None:
    ex = Image.open(path).getexif()
    d = ex.get_ifd(0x8769).get(36867) or ex.get(306)
    return d[:10] if d else None


def sapid_rows():
    rows = []
    for cls_dir in sorted((RAW / "sapid").iterdir()):
        files = sorted(cls_dir.iterdir())
        nums = {}
        for f in files:
            m = re.search(r"IMG_(\d+)", f.name)
            if m:
                nums[f] = int(m.group(1))
        # runs of consecutive IMG numbers for photos without a capture date
        run_of, run, last = {}, 0, None
        for f in sorted(nums, key=nums.get):
            if last is not None and nums[f] - last > 5:
                run += 1
            run_of[f], last = run, nums[f]
        for f in files:
            day = exif_day(f)
            group = f"sapid:{day}" if day else f"sapid:{cls_dir.name[0]}-run{run_of.get(f, 'x')}"
            rows.append({"source": "sapid", "aqi_class": cls_dir.name, "label": "clear" if cls_dir.name.startswith("1_") else "hazy",
                         "group": group, "raw": f})
    return rows


# Commons categories also hold charts, maps, molecules and equipment photos; drop them by file title.
NOT_A_SCENE = re.compile(r"map|chart|graph|diagram|molecul|structure|satellite|nasa|modis|plot|concentration|logo|sign|poster|"
                         r"mask|sensor|monitor|station|instrument|icon|symbol|infographic|screenshot|cartoon|drawing|painting|stamp|"
                         r"spectr|model|simulation|aerosol optical|tropomi|omi_|_omi|index", re.I)


def commons_rows():
    manifest = json.loads((ROOT / "ml" / "data_manifest.json").read_text())
    review = json.loads((ROOT / "ml" / "commons_review.json").read_text())
    keep, drop = set(review["hazy_keep"]), set(review["clear_drop"])
    rows = []
    for label, items in manifest.get("commons", {}).get("files", {}).items():
        for f in items:
            p = RAW / f["file"]
            reviewed = f["title"] in keep if label == "hazy" else f["title"] not in drop
            if p.exists() and reviewed and not NOT_A_SCENE.search(f["title"]):
                rows.append({"source": "commons", "aqi_class": "", "label": label, "group": f"commons:{f['user']}", "raw": p})
    return rows


def main():
    rows = sapid_rows() + commons_rows()
    # stratify on the AQI class too, so the few SAPID sessions of each class spread over the splits
    y = np.array([f"{r['source']}-{r['aqi_class'] or r['label']}" for r in rows])
    groups = np.array([r["group"] for r in rows])
    split = np.empty(len(rows), dtype=object)
    for fold, (_, idx) in enumerate(StratifiedGroupKFold(5, shuffle=True, random_state=42).split(np.zeros(len(rows)), y, groups)):
        split[idx] = "test" if fold == 0 else "val" if fold == 1 else "train"
    OUT.mkdir(parents=True, exist_ok=True)
    with open(ROOT / "ml" / "data" / "labels.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["source", "label", "aqi_class", "group", "split", "path"])
        for r, s in zip(rows, split):
            dest = OUT / r["source"] / r["label"] / (r["raw"].stem + ".jpg")
            if not dest.exists():
                dest.parent.mkdir(parents=True, exist_ok=True)
                im = ImageOps.exif_transpose(Image.open(r["raw"])).convert("RGB")
                k = 256 / min(im.size)
                im.resize((round(im.width * k), round(im.height * k)), Image.Resampling.LANCZOS).save(dest, quality=92)
            w.writerow([r["source"], r["label"], r["aqi_class"], r["group"], s, dest.relative_to(ROOT)])
    # summary
    from collections import Counter
    c = Counter((r["source"], r["label"], s) for r, s in zip(rows, split))
    for k in sorted(c):
        print(*k, c[k])
    print("groups:", len(set(groups)))


if __name__ == "__main__":
    main()

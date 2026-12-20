"""Download everything the ML pipeline needs and check SHA-256 checksums.

  Dataset -> ml/data/raw/sapid/<class folder>/   (git-ignored, ~1.3 GB)
    Smartphone-Based Air Pollution Image Dataset (SAPID), Mendeley Data, DOI 10.17632/j654cspb6r.2,
    456 phone photos of outdoor scenes labelled with the US EPA AQI category at the time. CC BY 4.0 (Ruikuan Zhu).
  Photos -> ml/data/raw/commons/<hazy|clear>/    (git-ignored, ~60 MB)
    Wikimedia Commons photos from the smog/haze categories and the blue-sky categories, 500 px thumbnails.
    Each file keeps its own licence (CC BY, CC BY-SA, CC0 or public domain), recorded in the manifest.
    The first run walks the categories and writes the file list into the manifest; later runs download
    exactly the files listed there, so the set does not drift when Commons categories change.
  Models -> public/models/                        (committed; this just re-creates them)
    dinov2-small/  onnx-community/dinov2-small (facebook/dinov2-small, Apache-2.0), int8 ONNX
    minilm/        Xenova/all-MiniLM-L6-v2 (sentence-transformers, Apache-2.0), int8 ONNX

Every SAPID file is checked against the SHA-256 that Mendeley publishes for it.
Resumable: files that already exist with the right size are skipped.
Usage (from the repo root): ml/.venv/bin/python ml/download.py
"""
import hashlib
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "ml" / "data" / "raw" / "sapid"
MODELS = ROOT / "public" / "models"
UA = {"User-Agent": "geotrace-ml/1.0"}

SAPID_ID, SAPID_VERSION = "j654cspb6r", 2
MODEL_FILES = {
    "dinov2-small": ("onnx-community/dinov2-small", "8b1f705a3a7f6f062f6bdd21986c1583d3ef105d",
                     ["config.json", "preprocessor_config.json", "onnx/model_quantized.onnx"]),
    "minilm": ("Xenova/all-MiniLM-L6-v2", "751bff37182d3f1213fa05d7196b954e230abad9",
               ["config.json", "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json", "onnx/model_quantized.onnx"]),
}


def get_json(url: str):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.load(r)


def fetch(url: str, dest: Path, size: int | None = None):
    if dest.exists() and (size is None or dest.stat().st_size == size):
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    tmp.rename(dest)
    print("got", dest.relative_to(ROOT))


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(1 << 20):
            h.update(chunk)
    return h.hexdigest()


COMMONS_API = "https://commons.wikimedia.org/w/api.php"
COMMONS_ROOTS = {
    "hazy": ["Smog by country", "Haze by country", "Haze in Southeast Asia", "Smog"],
    "clear": ["Blue sky by city", "Blue sky by country", "Blue sky in unidentified locations", "Clouds and blue sky", "Blue sky"],
}
COMMONS_DEPTH, COMMONS_MAX, PAUSE = 2, 600, 2.0  # be gentle: Commons rate-limits fast anonymous clients
FREE = ("cc0", "cc by", "cc-by", "public domain", "pd")


def commons(**params):
    import time
    import urllib.parse
    params.update(format="json", action="query", maxlag=5)
    url = COMMONS_API + "?" + urllib.parse.urlencode(params)
    for attempt in range(8):
        time.sleep(PAUSE)
        try:
            return get_json(url)
        except Exception:
            time.sleep(30 * (attempt + 1))
    raise SystemExit("Commons API failed: " + url)


def crawl_commons(label: str):
    """Files under the label's root categories (depth-limited), JPEG photos with a free licence only."""
    import time
    seen_cats, titles, queue = set(), [], [(c, 0) for c in COMMONS_ROOTS[label]]
    skip = ("art", "painting", "map", "chart", "diagram", "spectra", "symbol", "video", "logo", "background", "moon", "tower", "instrument", "statistic", "model")
    while queue and len(titles) < COMMONS_MAX * 3:
        cat, depth = queue.pop(0)
        if cat in seen_cats or any(w in cat.lower() for w in skip):
            continue
        seen_cats.add(cat)
        cont = {}
        while True:
            r = commons(list="categorymembers", cmtitle="Category:" + cat, cmtype="file|subcat", cmlimit=500, **cont)
            for m in r["query"]["categorymembers"]:
                if m["ns"] == 14 and depth < COMMONS_DEPTH:
                    queue.append((m["title"][9:], depth + 1))
                elif m["ns"] == 6 and m["title"].lower().endswith((".jpg", ".jpeg")):
                    titles.append(m["title"])
            if "continue" not in r:
                break
            cont = {"cmcontinue": r["continue"]["cmcontinue"]}
        print(f"{label}: {len(titles)} files after {cat}", flush=True)
    titles = list(dict.fromkeys(titles))
    out = []
    for i in range(0, len(titles), 50):
        r = commons(prop="imageinfo", titles="|".join(titles[i:i + 50]), iiprop="url|user|extmetadata|size", iiurlwidth=500)
        for page in r["query"]["pages"].values():
            ii = (page.get("imageinfo") or [None])[0]
            if not ii or ii["width"] < 640:
                continue
            lic = ii.get("extmetadata", {}).get("LicenseShortName", {}).get("value", "")
            if not lic.lower().startswith(FREE):
                continue
            out.append({"title": page["title"], "user": ii["user"], "licence": lic, "url": ii["thumburl"], "page": ii["descriptionurl"]})
    out.sort(key=lambda f: f["title"])
    import random
    random.Random(42).shuffle(out)
    return sorted(out[:COMMONS_MAX], key=lambda f: f["title"])


def download_commons(manifest_old: dict) -> dict:
    import re
    import time
    listed = manifest_old.get("commons", {}).get("files")
    crawl = ROOT / "ml" / "data" / "commons_list.json"  # resume point if a later step fails
    if not listed and crawl.exists():
        listed = json.loads(crawl.read_text())
    # clear photos: every second title of the crawl (blue sky is easy to find; this halves the download time)
    files = listed or {label: crawl_commons(label)[::2 if label == "clear" else 1] for label in COMMONS_ROOTS}
    crawl.parent.mkdir(parents=True, exist_ok=True)
    crawl.write_text(json.dumps(files))
    for label, items in files.items():
        names = [re.sub(r"[^A-Za-z0-9._-]+", "_", f["title"][5:])[:120] for f in items]
        lower = [n.lower() for n in names]  # macOS and Windows file names ignore case
        for f, name in zip(items, names):
            if lower.count(name.lower()) > 1:  # non-Latin titles can sanitise to the same name: prefix a hash of the title
                name = hashlib.sha1(f["title"].encode()).hexdigest()[:8] + "_" + name
            dest = ROOT / "ml" / "data" / "raw" / "commons" / label / name
            if not dest.exists():
                for attempt in range(5):
                    try:
                        fetch(f["url"], dest)
                        break
                    except Exception:
                        time.sleep(30 * (attempt + 1))
                time.sleep(1.0)
            if not dest.exists():
                print("skipped (could not download)", f["title"], flush=True)
                continue
            f["file"] = f"commons/{label}/{name}"
            digest = sha256(dest)
            if f.get("sha256") and f["sha256"] != digest:  # Commons re-renders thumbnails now and then
                print("thumbnail changed on Commons since the manifest:", dest.name, flush=True)
            f["sha256"] = digest
    files = {label: [f for f in items if "file" in f] for label, items in files.items()}
    return {"source": "Wikimedia Commons", "roots": COMMONS_ROOTS, "files": files}


def main():
    meta = get_json(f"https://data.mendeley.com/public-api/datasets/{SAPID_ID}?version={SAPID_VERSION}")
    if meta["data_licence"]["short_name"] != "CC BY 4.0":
        raise SystemExit(f"unexpected licence: {meta['data_licence']['short_name']}")
    folders = {f["id"]: f["name"] for f in get_json(f"https://data.mendeley.com/public-api/datasets/{SAPID_ID}/folders/{SAPID_VERSION}")
               if f.get("parent_id")}  # the class folders; the root folder has no parent
    files = [f for fid in folders for f in get_json(
        f"https://data.mendeley.com/public-api/datasets/{SAPID_ID}/files?folder_id={fid}&version={SAPID_VERSION}")]

    def one(f):
        dest = RAW / folders[f["folder_id"]] / f["filename"]
        fetch(f["content_details"]["download_url"], dest, f["size"])
        digest = sha256(dest)
        if digest != f["content_details"]["sha256_hash"]:
            raise SystemExit(f"checksum mismatch: {dest}")
        return f"sapid/{folders[f['folder_id']]}/{f['filename']}", digest

    with ThreadPoolExecutor(6) as pool:
        sapid = dict(sorted(pool.map(one, files)))
    path = ROOT / "ml" / "data_manifest.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    manifest = {
        "sapid": {"doi": meta["doi"]["id"], "version": SAPID_VERSION, "licence": "CC BY 4.0",
                  "files": len(sapid), "bytes": sum(f["size"] for f in files), "sha256": sapid},
        "commons": download_commons(old),
        "models": {},
    }
    for name, (repo, rev, paths) in MODEL_FILES.items():
        for p in paths:
            dest = MODELS / name / p
            fetch(f"https://huggingface.co/{repo}/resolve/{rev}/{p}", dest)
            manifest["models"][f"{name}/{p}"] = {"repo": repo, "revision": rev, "sha256": sha256(dest)}
    path.write_text(json.dumps(manifest, indent=1) + "\n")
    print(f"wrote ml/data_manifest.json ({len(sapid)} photos)")


if __name__ == "__main__":
    main()

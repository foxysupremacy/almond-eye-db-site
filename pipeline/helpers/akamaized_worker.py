#!/usr/bin/env python3
"""
Native helper for pipeline/stages/fetch-akamaized.ts.
Invoked via:
  uv run --python 3.12 --with apsw-sqlite3mc --with UnityPy --with Pillow python3 akamaized_worker.py <subcommand>

Subcommands (JSON on stdin -> JSON on stdout):
  query-meta     Open encrypted SQLite3MultipleCiphers `meta` read-only and return matching rows.
  extract-batch  Load already-decrypted Unity AssetBundles and save Texture2D/Sprite assets directly as WebP.
"""

import json
import os
import sys
from pathlib import Path


def cmd_query_meta(payload: dict) -> dict:
    import apsw

    meta_path = payload["metaPath"]
    db_key = payload["dbKey"]
    exact_names = list(dict.fromkeys(payload.get("exactNames") or []))
    like_patterns = list(dict.fromkeys(payload.get("likePatterns") or []))

    uri = f"file:{meta_path}?hexkey={db_key}"
    db = apsw.Connection(uri, apsw.SQLITE_OPEN_URI | apsw.SQLITE_OPEN_READONLY)
    rows_by_name: dict[str, dict] = {}
    try:
        chunk_size = 500
        for i in range(0, len(exact_names), chunk_size):
            chunk = exact_names[i : i + chunk_size]
            placeholders = ",".join("?" for _ in chunk)
            sql = f"SELECT n, h, m, CAST(e AS TEXT) FROM a WHERE n IN ({placeholders})"
            for n, h, m, e in db.execute(sql, chunk):
                rows_by_name[n] = {"n": n, "h": h, "m": m, "e": str(e)}

        for pattern in like_patterns:
            sql = "SELECT n, h, m, CAST(e AS TEXT) FROM a WHERE n LIKE ?"
            for n, h, m, e in db.execute(sql, (pattern,)):
                rows_by_name[n] = {"n": n, "h": h, "m": m, "e": str(e)}
    finally:
        db.close()

    return {"rows": list(rows_by_name.values())}


def _save_webp_atomic(img, dest_path: Path, lossless: bool, quality: int) -> None:
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = dest_path.with_name(f".{dest_path.name}.tmp")
    try:
        if lossless:
            img.save(tmp_path, format="WEBP", lossless=True, method=4)
        else:
            img.save(tmp_path, format="WEBP", quality=quality, method=4)
        os.replace(tmp_path, dest_path)
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass


def cmd_extract_batch(payload: dict) -> dict:
    from PIL import Image
    import UnityPy

    tasks = payload.get("tasks") or []
    extracted: list[str] = []
    skipped: list[str] = []
    errors: list[dict] = []

    for task in tasks:
        kind = task.get("kind", "texture")
        bundle_path = task["bundlePath"]
        lossless = bool(task.get("lossless", False))
        quality = int(task.get("quality", 85))
        overwrite = bool(task.get("overwrite", True))

        try:
            env = UnityPy.load(bundle_path)
            if kind == "texture":
                dest_path = Path(task["destPath"])
                if not overwrite and dest_path.exists():
                    skipped.append(str(dest_path))
                    continue

                expected_name = task.get("expectedName")
                textures = []
                for obj in env.objects:
                    if obj.type.name == "Texture2D":
                        data = obj.read()
                        textures.append((getattr(data, "m_Name", ""), data))

                if not textures:
                    errors.append({"bundlePath": bundle_path, "error": "No Texture2D object found"})
                    continue

                chosen = None
                if expected_name:
                    for name, data in textures:
                        if name == expected_name:
                            chosen = data
                            break
                if chosen is None:
                    # Pick largest texture by pixel area when multiple exist
                    chosen = max(textures, key=lambda pair: getattr(pair[1], "m_Width", 0) * getattr(pair[1], "m_Height", 0))[1]

                img = chosen.image
                resize = task.get("resize")
                if isinstance(resize, (list, tuple)) and len(resize) == 2:
                    target_size = (int(resize[0]), int(resize[1]))
                    if target_size[0] > 0 and target_size[1] > 0 and img.size != target_size:
                        img = img.resize(target_size, Image.Resampling.LANCZOS)

                _save_webp_atomic(img, dest_path, lossless=lossless, quality=quality)
                extracted.append(str(dest_path))

            elif kind == "atlas-sprites":
                dest_dir = Path(task["destDir"])
                prefixes = tuple(task.get("prefixes") or ())
                matched_any = False

                for obj in env.objects:
                    if obj.type.name != "Sprite":
                        continue
                    data = obj.read()
                    name = getattr(data, "m_Name", "")
                    if not name:
                        continue
                    if prefixes and not name.startswith(prefixes):
                        continue
                    matched_any = True
                    dest_path = dest_dir / f"{name}.webp"
                    if not overwrite and dest_path.exists():
                        skipped.append(str(dest_path))
                        continue
                    _save_webp_atomic(data.image, dest_path, lossless=lossless, quality=quality)
                    extracted.append(str(dest_path))

                if not matched_any:
                    errors.append(
                        {
                            "bundlePath": bundle_path,
                            "error": f"No Sprite matched prefixes {list(prefixes)}",
                        }
                    )
            else:
                errors.append({"bundlePath": bundle_path, "error": f"Unknown task kind: {kind}"})
        except Exception as exc:
            errors.append({"bundlePath": bundle_path, "error": str(exc)})

    return {"extracted": extracted, "skipped": skipped, "errors": errors}


def main() -> int:
    if len(sys.argv) < 2:
        sys.stderr.write("Usage: akamaized_worker.py <query-meta|extract-batch>\n")
        return 2
    subcmd = sys.argv[1]
    raw = sys.stdin.read()
    payload = json.loads(raw) if raw.strip() else {}

    if subcmd == "query-meta":
        result = cmd_query_meta(payload)
    elif subcmd == "extract-batch":
        result = cmd_extract_batch(payload)
    else:
        sys.stderr.write(f"Unknown subcommand: {subcmd}\n")
        return 2

    sys.stdout.write(json.dumps(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

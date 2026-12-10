"""Write curation.json so a row with generated in-between takes plays in true order.

sprite-gen appends take frames after the primary strip; the atlas then plays
"8 keyframes, then 8 tweens". This script reads frames/frames-manifest.json,
maps every tween label back to its two source frames, and writes the play order
(primary frame A -> its tweens ordered by t -> primary frame B ...) through the
package's own writer so the revision stamps are correct.

Usage:
  python apply-order.py <run-dir> --state attack [--check]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from sprite_gen.curate import curation

LABEL_RE = re.compile(r"^tween_(\d+)_(\d+)_t([0-9]*\.?[0-9]+)")


def build_order(manifest: dict, state: str, primary_frames: int) -> tuple[list[int], dict]:
    rows = {r["state"]: r for r in manifest.get("rows", [])}
    row = rows.get(state)
    if row is None:
        raise SystemExit(f"no row for state {state!r} in frames-manifest.json")
    total = len(row.get("files") or [])
    labels = row.get("labels") or [""] * total
    primary = [i for i in range(min(primary_frames, total)) if not (labels[i] or "").strip()]
    if len(primary) != primary_frames:
        raise SystemExit(
            f"expected {primary_frames} primary frames for {state!r}, found {len(primary)} "
            f"(labels: {labels[:primary_frames]})"
        )

    tweens: dict[int, list[tuple[float, int]]] = {}
    unmatched: list[str] = []
    for i in range(primary_frames, total):
        m = LABEL_RE.match(labels[i] or "")
        if not m:
            unmatched.append(labels[i] or f"frame-{i}")
            continue
        a, _b, t = int(m.group(1)), int(m.group(2)), float(m.group(3))
        tweens.setdefault(a, []).append((t, i))

    order: list[int] = []
    for a in range(primary_frames):
        order.append(a)
        for _t, idx in sorted(tweens.get(a, [])):
            order.append(idx)

    info = {
        "state": state,
        "total_frames": total,
        "primary_frames": primary_frames,
        "tween_count": sum(len(v) for v in tweens.values()),
        "unmatched_takes": unmatched,
        "order": order,
    }
    if len(order) != total:
        raise SystemExit(f"order covers {len(order)} of {total} frames: {info}")
    return order, info


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("run_dir")
    ap.add_argument("--state", required=True)
    ap.add_argument("--check", action="store_true", help="print the order, write nothing")
    args = ap.parse_args()

    run = Path(args.run_dir).resolve()
    request = json.loads((run / "sprite-request.json").read_text(encoding="utf-8"))
    manifest = json.loads((run / "frames" / "frames-manifest.json").read_text(encoding="utf-8"))
    primary_frames = int(request["states"][args.state]["frames"])

    order, info = build_order(manifest, args.state, primary_frames)
    print(json.dumps(info, indent=2))
    if args.check:
        print("check only: nothing written")
        return 0

    payload = {
        "version": 1,
        "kind": "sprite-gen-curation",
        "states": {args.state: {"selected": order}},
    }
    result = curation.write_curation_atomic(run, payload)
    print(f"curation.json written: {result or 'ok'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

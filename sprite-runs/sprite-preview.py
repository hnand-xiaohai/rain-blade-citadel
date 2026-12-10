"""Build a preview page (index.html) + game-vs-new comparison sheets for a sprite-gen run.

Usage:  python sprite-preview.py <run-dir> [--game-sprites <dir>]
Reads <run-dir>/manifest.json (frame_layout) so the page always matches the
actual curated frame count and order.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

GAME_DEFAULT = Path(r"D:\game\雨夜兵城\手感原型-H5\assets\sprites")
GAME_SETS = {
    "attack": ["Q_SW1_01.png", "Q_SW1_02.png", "Q_SW1_03.png", "Q_SW1_04.png"],
    "idle": ["Q_IDLE_01.png", "Q_IDLE_02.png", "Q_IDLE_03.png", "Q_IDLE_04.png"],
}

CELL = 320
PAD = 8
LABEL_H = 26
BG = (250, 249, 246, 255)


def load_square(path: Path, cell: int) -> Image.Image:
    img = Image.open(path).convert("RGBA")
    img.thumbnail((cell, cell), Image.LANCZOS)
    canvas = Image.new("RGBA", (cell, cell), (0, 0, 0, 0))
    canvas.paste(img, ((cell - img.width) // 2, (cell - img.height) // 2), img)
    return canvas


def strip(paths: list[Path], cell: int = CELL) -> Image.Image:
    n = len(paths)
    out = Image.new("RGBA", (n * cell + (n - 1) * PAD, cell), (0, 0, 0, 0))
    for i, p in enumerate(paths):
        cell_img = load_square(p, cell)
        out.paste(cell_img, (i * (cell + PAD), 0), cell_img)
    return out


def build_compare(name: str, game_files: list[Path], run_files: list[Path], out_dir: Path) -> Path | None:
    if not game_files or not run_files:
        return None
    rows = [strip(game_files), strip(run_files)]
    width = max(r.width for r in rows) + 2 * PAD
    height = sum(r.height for r in rows) + PAD * 3 + LABEL_H * 2
    sheet = Image.new("RGBA", (width, height), BG)
    d = ImageDraw.Draw(sheet)
    y = PAD
    for label, row in (("GAME  current", rows[0]), ("SPRITE-GEN  new", rows[1])):
        d.text((PAD, y + 6), label, fill=(30, 30, 34, 255))
        y += LABEL_H
        sheet.paste(row, (PAD, y), row)
        y += row.height + PAD
    target = out_dir / f"compare-{name}.png"
    sheet.save(target)
    return target


def run_frames(run: Path, state: str, manifest: dict) -> list[Path]:
    """Frames in the order the atlas/manifest actually plays them."""
    rows = (manifest.get("animation") or {}).get("rows") or {}
    if state in rows and rows[state].get("frame_files"):
        return [run / f for f in rows[state]["frame_files"]]
    d = run / "frames" / state
    return sorted(d.glob("frame-*.png"), key=lambda p: int(p.stem.split("-")[1]))


PAGE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>雨夜兵城 · {character} · sprite-gen 序列帧预览</title>
<style>
  :root {{ color-scheme: light; }}
  * {{ box-sizing: border-box; }}
  body {{ margin:0; padding:32px 28px 64px; font-family:"Segoe UI","Microsoft YaHei",system-ui,sans-serif;
         background:#f5f4f0; color:#24242a; }}
  h1 {{ font-size:20px; font-weight:600; margin:0 0 4px; letter-spacing:.02em; }}
  .sub {{ color:#6d6d78; font-size:13px; margin-bottom:26px; }}
  h2 {{ font-size:14px; font-weight:600; margin:32px 0 12px; color:#3a3a44; }}
  .row {{ display:flex; gap:18px; flex-wrap:wrap; align-items:flex-start; }}
  .card {{ background:#fff; border:1px solid #e2e1dc; border-radius:10px; padding:14px;
           box-shadow:0 1px 2px rgba(0,0,0,.04); }}
  .card header {{ display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:10px; }}
  .tag {{ font-size:11px; letter-spacing:.08em; text-transform:uppercase; color:#8a8a94; }}
  .name {{ font-size:14px; font-weight:600; }}
  .stage {{ width:320px; height:320px; border-radius:8px; overflow:hidden; display:grid;
            place-items:center; position:relative; background:#fff; }}
  .stage.checker {{ background-image:
      linear-gradient(45deg,#e6e5e0 25%,transparent 25%),
      linear-gradient(-45deg,#e6e5e0 25%,transparent 25%),
      linear-gradient(45deg,transparent 75%,#e6e5e0 75%),
      linear-gradient(-45deg,transparent 75%,#e6e5e0 75%);
      background-size:20px 20px; background-position:0 0,0 10px,10px -10px,-10px 0; }}
  .stage.dark {{ background:#1c1c22; }}
  .stage img {{ width:320px; height:320px; object-fit:contain; }}
  .controls {{ display:flex; align-items:center; gap:8px; margin-top:10px; font-size:12px; color:#55555f; flex-wrap:wrap; }}
  button {{ font:inherit; font-size:12px; padding:4px 10px; border-radius:6px; border:1px solid #d6d5cf;
            background:#fbfbf9; color:#2c2c34; cursor:pointer; }}
  button:hover {{ background:#f0efe9; }}
  button.on {{ background:#2c2c34; color:#fff; border-color:#2c2c34; }}
  input[type=range] {{ width:96px; }}
  .frames {{ display:flex; gap:6px; margin-top:12px; flex-wrap:wrap; max-width:360px; }}
  .frames img {{ width:52px; height:52px; object-fit:contain; cursor:pointer; border-radius:5px;
                 border:1px solid #e2e1dc; background:#faf9f6; }}
  .frames img.sel {{ outline:2px solid #2c2c34; outline-offset:1px; }}
  .wide {{ width:min(100%,1100px); }}
  .wide img {{ width:100%; height:auto; display:block; border-radius:8px; }}
  .metrics {{ font-size:12px; color:#55555f; line-height:1.7; }}
  .metrics b {{ color:#24242a; font-weight:600; }}
  code {{ font-family:ui-monospace,Consolas,monospace; font-size:12px; background:#ecebe5; padding:1px 5px; border-radius:4px; }}
</style>
</head>
<body>
<h1>雨夜兵城 · {character} · sprite-gen 序列帧</h1>
<div class="sub">{subtitle}</div>

<h2>动作播放</h2>
<div class="row" id="players"></div>

<h2>整表与对比</h2>
<div class="row"><div class="card wide">
  <header><span class="name">运行时整表 sprite-sheet-alpha.png</span><span class="tag">atlas</span></header>
  <img src="../sprite-sheet-alpha.png" alt="atlas">
</div></div>
{compare_blocks}

<h2>QA</h2>
<div class="card" style="max-width:720px"><div class="metrics">{qa}</div></div>

<script>
const STATES = {states_json};

function player(spec) {{
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = `
    <header><span class="name">${{spec.label}}</span><span class="tag">${{spec.count}} frames</span></header>
    <div class="stage checker"><img alt="${{spec.key}}" src="${{spec.base}}/${{spec.files[0]}}"></div>
    <div class="controls">
      <button class="play">▶ 播放</button>
      <button class="bg on" data-bg="checker">棋盘</button>
      <button class="bg" data-bg="light">白</button>
      <button class="bg" data-bg="dark">黑</button>
      <label>fps <input type="range" min="1" max="24" step="1" value="${{spec.fps}}"><span class="fpsv">${{spec.fps}}</span></label>
    </div>
    <div class="frames"></div>`;
  const img = card.querySelector(".stage img");
  const stage = card.querySelector(".stage");
  const playBtn = card.querySelector(".play");
  const fpsInput = card.querySelector("input[type=range]");
  const fpsVal = card.querySelector(".fpsv");
  const framesBox = card.querySelector(".frames");
  const thumbs = [];
  for (let i = 0; i < spec.files.length; i++) {{
    const t = document.createElement("img");
    t.src = `${{spec.base}}/${{spec.files[i]}}`;
    t.title = `frame ${{i}}`;
    t.onclick = () => {{ stop(); show(i); }};
    framesBox.appendChild(t);
    thumbs.push(t);
  }}
  let i = 0, timer = null;
  function show(n) {{
    i = n;
    img.src = `${{spec.base}}/${{spec.files[i]}}`;
    thumbs.forEach((t, k) => t.classList.toggle("sel", k === i));
  }}
  function tick() {{
    if (!spec.loop && i >= spec.files.length - 1) {{ stop(); return; }}
    show((i + 1) % spec.files.length);
  }}
  function start() {{
    if (timer) return;
    if (!spec.loop && i >= spec.files.length - 1) show(0);
    playBtn.textContent = "⏸ 暂停"; playBtn.classList.add("on");
    timer = setInterval(tick, 1000 / Number(fpsInput.value));
  }}
  function stop() {{
    clearInterval(timer); timer = null;
    playBtn.textContent = "▶ 播放"; playBtn.classList.remove("on");
  }}
  playBtn.onclick = () => (timer ? stop() : start());
  fpsInput.oninput = () => {{ fpsVal.textContent = fpsInput.value; if (timer) {{ stop(); start(); }} }};
  card.querySelectorAll(".bg").forEach(btn => {{
    btn.onclick = () => {{
      card.querySelectorAll(".bg").forEach(b => b.classList.remove("on"));
      btn.classList.add("on");
      stage.className = "stage " + btn.dataset.bg;
    }};
  }});
  show(0);
  return card;
}}

const host = document.getElementById("players");
STATES.forEach(s => host.appendChild(player(s)));
</script>
</body>
</html>
"""


def main() -> int:
    run = Path(sys.argv[1]).resolve()
    game = GAME_DEFAULT
    if "--game-sprites" in sys.argv:
        game = Path(sys.argv[sys.argv.index("--game-sprites") + 1])

    manifest = json.loads((run / "manifest.json").read_text(encoding="utf-8"))
    request = json.loads((run / "sprite-request.json").read_text(encoding="utf-8"))
    character = request.get("character", {}).get("id", run.name)
    preview_dir = run / "preview"
    preview_dir.mkdir(exist_ok=True)

    states = []
    compare_blocks = []
    for state, spec in request["states"].items():
        files = run_frames(run, state, manifest)
        if not files:
            continue
        states.append({
            "key": state,
            "label": f"{state}  ·  {'循环' if spec.get('loop') else '一次性'}",
            "fps": spec.get("fps", 8),
            "loop": bool(spec.get("loop")),
            "count": len(files),
            "base": "../frames/" + state,
            "files": [f.name for f in files],
        })
        if state in GAME_SETS:
            game_files = [game / n for n in GAME_SETS[state] if (game / n).exists()]
            made = build_compare(state, game_files, files, preview_dir)
            if made:
                compare_blocks.append(
                    '<div class="row" style="margin-top:18px"><div class="card wide">'
                    f'<header><span class="name">{state}：游戏现有（上） vs sprite-gen 新生成（下）</span>'
                    '<span class="tag">compare</span></header>'
                    f'<img src="{made.name}" alt="compare {state}"></div></div>'
                )

    qa_path = run / "sprite-inspect.report.json"
    qa = "inspect 报告缺失"
    if qa_path.exists():
        rep = json.loads(qa_path.read_text(encoding="utf-8"))
        bits = []
        for row in rep.get("rows", []):
            m = row.get("metrics", {})
            d = m.get("dhash_similarity", {})
            bits.append(
                f"<div><b>{row['state']}</b> — 帧 {row.get('found_frames')}/{row.get('expected_frames')}"
                f" · motion {m.get('motion_presence', 0):.3f}"
                f" · dHash {d.get('min', 0):.3f}–{d.get('max', 0):.3f}</div>"
            )
        bits.append(
            f"<div style='margin-top:6px'>failed_states: <code>{rep.get('failed_states')}</code>"
            f" · errors: <code>{len(rep.get('errors', []))}</code></div>"
        )
        qa = "".join(bits)

    page = PAGE.format(
        character=character,
        subtitle=f"cell {request['cell']['width']}×{request['cell']['height']} · 状态 {len(states)} · 总帧 {sum(s['count'] for s in states)} · 抠像 {request['chroma_key']['hex']}",
        compare_blocks="".join(compare_blocks),
        qa=qa,
        states_json=json.dumps(states, ensure_ascii=False),
    )
    (preview_dir / "index.html").write_text(page, encoding="utf-8")
    print(f"preview: {preview_dir / 'index.html'}")
    for s in states:
        print(f"  {s['key']}: {s['count']} frames @ {s['fps']}fps loop={s['loop']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

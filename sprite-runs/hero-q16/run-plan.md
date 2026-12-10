# hero-q16 · 16 帧 attack 生成计划（待配额恢复后执行）

现状：`prepare` 已完成（8 格 request / prompt / layout guide 就绪），
`gen-set` 在 2026-12-10 23:11 被 codex 配额拦下：

```
You've hit your usage limit. ... try again at Dec 11th, 2026 1:08 AM
code: provider-usage-limit   retryable: false
```

配额恢复（约 01:08）或换用 OpenAI API / Grok 后按下面顺序跑。

## 1. 关键帧（1 次生成）

```powershell
$env:SPRITE_GEN_ROOT='C:\Users\10394\.codex\skills\sprite-gen-agent'
$exe = "$env:SPRITE_GEN_ROOT\.venv\Scripts\sprite-gen.exe"
& $exe gen-set --run-dir D:\game\sprite-runs\hero-q16 --provider codex --force
& $exe extract  --run-dir D:\game\sprite-runs\hero-q16
& $exe inspect  --run-dir D:\game\sprite-runs\hero-q16
```

8 个节拍（写进 request 的 action 里）：settle 站定 → 收剑蓄力 → 重心后移 → 举剑盘旋 →
上步斜斩 → 全展直刺 → 收剑 → 回位。

若 extract 报槽位塌陷/重复体（8 格单图的上限风险），先降到 6 帧再谈补间。

## 2. 补间（8 次生成，每次约 80–110s）

索引约定：primary 帧 = 0..7，take 帧按记录顺序追加为 8..15。

| take | 命令参数 | 追加索引 |
|---|---|---|
| T01 | `--between 0 1 --t 0.5` | 8 |
| T12 | `--between 1 2 --t 0.5` | 9 |
| T23 | `--between 2 3 --t 0.5` | 10 |
| T34 | `--between 3 4 --t 0.5` | 11 |
| T45a | `--between 4 5 --t 0.33` | 12 |
| T45b | `--between 4 5 --t 0.66` | 13 |
| T56 | `--between 5 6 --t 0.5` | 14 |
| T67 | `--between 6 7 --t 0.5` | 15 |

```powershell
$py = "$env:SPRITE_GEN_ROOT\.venv\Scripts\python.exe"
$script = "$env:SPRITE_GEN_ROOT\scripts\interpolate_frames.py"
$run = 'D:\game\sprite-runs\hero-q16'
foreach ($a in @(@(0,1,'0.5'), @(1,2,'0.5'), @(2,3,'0.5'), @(3,4,'0.5'),
                 @(4,5,'0.33'), @(4,5,'0.66'), @(5,6,'0.5'), @(6,7,'0.5'))) {
  & $py $script --run-dir $run --state attack --between $a[0] $a[1] --t $a[2] --provider codex
  if ($LASTEXITCODE -ne 0) { Write-Output "tween $($a) failed"; }
}
& $exe extract --run-dir $run   # 批次收尾，必要时
```

每次 `--extract` 会重跑整批提取（共享调色板），8 次串行会重算 8 遍；上面故意
不带 `--extract`，最后统一跑一次 `extract`。

## 3. 播放顺序（curation.json）

take 帧是按记录顺序追加在 primary 之后的，直接 compose 会变成「8 帧动作 + 8 帧补间」。
必须用侧车把顺序排成真实序列：

```json
states.attack.selected = [0, 8, 1, 9, 2, 10, 3, 11, 4, 12, 13, 5, 14, 6, 15, 7]
```

写入要用包内 API（revision 戳必须正确，手写会被判 stale）：

```python
import json, pathlib
from sprite_gen.curate import curation
run = pathlib.Path(r"D:\game\sprite-runs\hero-q16")
payload = {"version": 1, "kind": "sprite-gen-curation",
           "states": {"attack": {"selected": [0,8,1,9,2,10,3,11,4,12,13,5,14,6,15,7]}}}
curation.write_curation_atomic(run, payload)
```

## 4. 组合与验收

```powershell
& $exe compose-atlas --run-dir $run
& $exe preview       --run-dir $run
& $exe compose-gif   --run-dir $run --out-dir "$run\previews"
& $exe inspect       --run-dir $run
```

manifest 的 `animation.rows.attack.frames` 应变成 16，`curation_applied: true`。
预览按 12–16fps 播放；若动作读起来「滑但飘」，把 16 帧按 10fps 播，或回头补
anticipation 帧而不是继续均匀插帧。

## 风险（写在前面）

- **8 格单图**是文档里的 advanced 区间（8 帧=mascot/locomotion  эксперимент），有重复体/空帧风险；
  16 格单图不在考虑范围内（单格会掉到 ~135px）。
- **补间是生成式**（codex 重画中间姿态），不是光流插值；身份可能轻微漂移，漂了要重 roll 该 take。
- 补间不会增加「新动作」，只是把 8 个关键姿态之间填顺；要真的更丰富得加拍子（12 关键帧 + 4 补间）。

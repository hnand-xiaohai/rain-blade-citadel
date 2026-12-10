# QA notes — hero-q (sprite-gen 3.4.0, codex image rows)

Run: `D:\game\sprite-runs\hero-q` · base: `雨夜兵城/手感原型-H5/assets/sprites/Q_IDLE_01.png`
Cell 320×320 · safe margin 30 px · chroma `#00FFFF` (auto) · no pixel-unfake (painted art)

| state | frames | fps | loop | verdict | note |
|---|---|---|---|---|---|
| `idle` | 4 | 4 | yes | **pass** | 呼吸起伏 + 红发带摆动可读；四帧互不重复（dHash 0.938–0.953），脚位稳定。回路接缝无跳变。 |
| `attack` | 4 | 8 | no | **pass** | 起手(剑收左下) → 举剑蓄力 → 前刺全展 → 收势，四段姿态区分明显（dHash 0.875，质心 σx 4.7）。剑身无跨槽、无拖影、无悬空特效。 |

机械检查：`inspect` → `failed_states: []`，`errors: []`，无空帧 / 无槽位串位 / 无抠图残留告警；`extract` 无 warning。

## 与现有游戏帧的差异（供取舍参考）

- 现有 `Q_SW1_*` 是「举剑 → 突刺 → 长贯穿 → 收」四段，动作幅度更大、剑穿出画面感更强；新生成是「收剑 → 举剑 → 直刺 → 回位」，节奏更保守、更贴格子。
- 新帧的绘画更偏「赛璐璐动画」一点，笔触比现有原画略干净；色板与红发带位置一致，可辨认同一角色。
- 新帧角色在 320 格内的占比略小于现有 724 画布缩放后的占比（每帧约小 8–10%），若接入游戏需整体调 `tile`/缩放，不要逐帧手改。

## 未做 / 下一步可选

- 未接进游戏运行时（`src/renderer.js` 的帧表），本轮只做素材与预览。
- 若要走完整循环动作（walk / run），当前环境缺 `ffmpeg` / `img2webp` / RIFE，视频路线不可用；行走循环需要装好这些工具或改用行式 8 帧做实验（属 experimental，不稳）。

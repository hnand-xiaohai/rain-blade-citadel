# 《雨夜兵城》横版动作手感灰盒原型（H5 可直接运行 / Cocos 迁移版）

## 1. 如何立即运行试玩

无需安装任何依赖或构建工具：
- **方式一（最简单）**：直接在资源管理器双击打开 [index.html](file:///c:/Users/chonghai.he/Documents/ChatGPT/game/雨夜兵城/手感原型-H5/index.html) 即可在浏览器中满帧试玩。
- **方式二（手机真机局域网测手感）**：在本目录启动任意静态服务（如 `npx serve .`），手机横屏访问即可测试虚拟摇杆、长按蓄力与换兵连携触控手感。

## 2. 已实装的核心手感与玩法清单

| 模块 | 已实装内容 | 对应代码文件 |
|---|---|---|
| **固定步长 + 渲染插值** | 逻辑恒定 60 帧模拟，高刷屏 `alpha` 坐标插值防抖动 | `src/main.js` / `src/combat-core.js` |
| **丝滑操控三件套** | 9 帧输入预存（绝不吞键）、6 帧土狼时间、松键变速跳（短按小跳/长按高跳）、跑动起步与转向惯性 + 出招 0 帧瞬转 | `src/combat-core.js` |
| **打击感分级与分层音效** | 轻击/重击/处决分级顿帧、方向微震、镜头微推、受击闪白、对象池墨片飞溅；WebAudio 低频肉感+高频脆响+五声音阶连击上行 | `src/combat-core.js` / `src/audio-fx.js` |
| **暗箱偏袒机制** | 主角受击框缩小 18%、攻击框放大 14%、15% 残血减伤与锁 1 滴血防秒杀、最多 2 个近战攻击令牌（敌人让一步） | `src/combat-core.js` |
| **4 把兵器 + 6 组换兵连携** | 单手剑、拳铠、长枪、重锤完整连招/二段蓄力/空连/下落斩/处决；命中后 15 帧内换兵触发连携、完美连携慢动作、3 秒回环「双兵合击」 | `src/action-data.js` / `src/combat-core.js` |
| **5 分钟快打 & Boss 水碓木槌妖** | 完整 5 房波次推进 → 副兵器三选一 → 精英红布影 → 心法三选一 → Boss「声东击西假语音 + 地面真实槌影预警 + 卡地破绽爆发」 | `src/combat-core.js` / `src/renderer.js` |
| **实时手感调试面板** | `Tab` 键或右上角按钮呼出：实时拉滑条调顿帧/震屏/吸附/慢放/帧数、开关红绿判定框与一键连招、一键导出 JSON | `index.html` / `src/main.js` |

## 3. 迁移至 Cocos Creator 3.8（抖音小游戏）指南

本原型的逻辑层与渲染层已彻底解耦：
1. **零修改复用配置与状态机**：`src/action-data.js` 与 `src/combat-core.js` **不依赖任何浏览器 DOM 或 Canvas API**。迁入 Cocos Creator 3.8 时，直接改为 `.ts` 模块，在主场景挂载一个 `BattleManager extends Component`，在其 `update(dt)` 中跑 `FixedTicker` 即可。
2. **替换渲染层 (`renderer.js`)**：将主角与敌人的状态（`player.state`、`player.stateFrame`、`hitstop.isFrozen(player)`）绑定到 Cocos 的 `sp.Skeleton`（Spine 组件）：顿帧冻结时设 `skeleton.timeScale = 0`，解冻恢复 `1`；位置用 `Node.setPosition(lerp(prevX, x, alpha) * 64, ...)`。
3. **接入抖音小游戏 SDK**：将弹窗中的三个模拟广告按钮（`btnAdRefresh` 刷新词条、`btnAdRevive` 原地满血复活、`btnAdDouble` 结算双倍）替换为 `tt.createRewardedVideoAd` 回调；在 30 连击、处决与 Boss 击杀点调用 `tt.getGameRecorderManager()` 自动录制 15 秒高光视频即可。

/**
 * 无头验证：在 node 里直接跑 CombatWorld 的逻辑层，
 * 覆盖方向派生 / 拼刀弹反 / 停顿变招 / 连段回头。
 * 用法：node tools/verify-combat.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', '雨夜兵城', '手感原型-H5', 'src');

const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
sandbox.window = sandbox;
// 音效桩：combat-core 会越来越多地调 SoundFX，逐个列会随每次加音效而失效，
// 统一返回一个空函数。
sandbox.window.SoundFX = new Proxy({}, { get: () => () => {} });
sandbox.window.SaveSystem = null;
vm.createContext(sandbox);

for (const f of ['action-data.js', 'combat-core.js']) {
  vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), sandbox, { filename: f });
}

const { CombatWorld } = sandbox.window;

const results = [];
function check(name, fn) {
  try {
    const detail = fn();
    results.push({ name, ok: true, detail });
  } catch (e) {
    results.push({ name, ok: false, detail: e.message + '\n' + (e.stack || '').split('\n')[1] });
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

function freshWorld() {
  const w = new CombatWorld();
  w.startMode('sandbox');
  w.enemies = [];
  w.decoys = [];
  w.boss = null;
  return w;
}

// 无头推进：不渲染，只跑逻辑
function tickN(w, n) { for (let i = 0; i < n; i++) w.tick(); }

// —— 1. ↑ + J 触发挑空（launcher）——
check('↑+J 派生挑空技', () => {
  const w = freshWorld();
  w.spawnEnemy('bamboo_shadow', w.player.x + 1.2);
  w.input.held.up = true;
  w.input.press('attack');
  tickN(w, 1);
  assert(w.player.state === 'attack', '未进入攻击状态，实际: ' + w.player.state);
  assert(w.player.currentMoveKey === 'launcher',
    '应出 launcher，实际: ' + w.player.currentMoveKey);
  return w.player.currentMove.name;
});

// —— 2. 跑动 + J 触发突进（runAtk）——
check('跑动+J 派生突进技', () => {
  const w = freshWorld();
  w.input.held.right = true;
  tickN(w, 20);                       // 先跑起来
  assert(Math.abs(w.player.vx) > 2, '没跑起来，vx=' + w.player.vx);
  w.input.press('attack');
  tickN(w, 1);
  assert(w.player.currentMoveKey === 'runAtk', '应出 runAtk，实际: ' + w.player.currentMoveKey);
  return w.player.currentMove.name;
});

// —— 3. 静止 + J 仍是普通四段 ——
check('静止+J 仍出普通一段', () => {
  const w = freshWorld();
  w.input.press('attack');
  tickN(w, 1);
  assert(w.player.currentMoveKey === 'light1', '应出 light1，实际: ' + w.player.currentMoveKey);
  return w.player.currentMove.name;
});

// —— 4. 空中 ↓ + J 触发急坠（plunge）——
check('空中↓+J 派生急坠', () => {
  const w = freshWorld();
  w.input.press('jump');
  tickN(w, 6);
  assert(!w.player.onGround, '没跳起来');
  w.input.held.down = true;
  w.input.press('attack');
  tickN(w, 1);
  assert(w.player.currentMoveKey === 'plunge', '应出 plunge，实际: ' + w.player.currentMoveKey);
  return w.player.currentMove.name;
});

// —— 5. 招架键进入 parry 状态并进入冷却 ——
check('I 键招架进入 parry 状态', () => {
  const w = freshWorld();
  w.input.press('parry');
  tickN(w, 1);
  assert(w.player.state === 'parry', '未进入 parry，实际: ' + w.player.state);
  tickN(w, 40);
  assert(w.player.parryCooldown === 0, '冷却未归零: ' + w.player.parryCooldown);
  return '招架完整走完并解除冷却';
});

// —— 6. 招架成功弹反：敌在出招时按 I，敌被打断晕 ——
check('招架成功判定为弹反并硬直敌人', () => {
  const w = freshWorld();
  const e = w.spawnEnemy('dagger_thief', w.player.x + 1.1);
  e.state = 'active';
  e.stateFrame = 0;
  e.facing = -1;
  w.input.press('parry');
  tickN(w, 1);
  assert(w.player.state === 'parry', '未进入 parry');
  // 下一帧招架判定应命中
  tickN(w, 1);
  assert(e.state === 'stun', '敌人应被打入硬直，实际: ' + e.state);
  return '弹反成立，敌人硬直 ' + e.stunDuration + ' 帧';
});

// —— 7. 迎面出刀自动拼刀 ——
check('迎面出刀自动拼刀', () => {
  const w = freshWorld();
  const e = w.spawnEnemy('dagger_thief', w.player.x + 1.0);
  // 敌在起手末段（真·迎面对拼的瞬间），若放在 active 早段，
  // 玩家 5 帧前摇还没到判定，敌已经收回去了
  e.state = 'startup';
  e.stateFrame = e.cfg.startup - 2;
  e.facing = -1;
  w.input.press('attack');
  tickN(w, 1);
  w.input.release('attack');
  tickN(w, 8);                 // 走完 player 前摇 + 判定
  assert(e.state === 'stun', '拼刀后敌人应硬直，实际: ' + e.state);
  return '拼刀成立，敌人硬直 ' + e.stunDuration + ' 帧';
});

// —— 8. 停顿变招：第一段释放后会有装填 ——
check('停顿变招窗口被装填', () => {
  const w = freshWorld();
  w.input.press('attack');
  tickN(w, 1);
  assert(w.player.currentMoveKey === 'light1', '应为 light1');
  w.input.release('attack');           // 点按，别按住触发蓄力
  // 走完一段的判定与连段窗口，进入装填区
  tickN(w, 22);
  assert(w.player.delayFinisherArmed === true,
    '应装填停顿变招，实际 armed=' + w.player.delayFinisherArmed +
    ' moveKey=' + w.player.currentMoveKey + ' state=' + w.player.state);
  return 'armed=' + w.player.delayFinisherArmed + ' timer=' + w.player.delayFinisherTimer;
});

// —— 9. 停顿变招真正触发 ——
check('停半拍后按 J 出破甲终结', () => {
  const w = freshWorld();
  w.input.press('attack');
  tickN(w, 1);
  w.input.release('attack');
  tickN(w, 22);                        // 等一段收招、进入装填
  assert(w.player.delayFinisherArmed, '未装填，前置失败');
  w.input.press('attack');             // 此时已松手，重新按下＝短按
  tickN(w, 1);
  assert(w.player.currentMoveKey === 'delayFinisher',
    '应出 delayFinisher，实际: ' + w.player.currentMoveKey);
  return w.player.currentMove.name;
});

// —— 10. 四把兵器都有四套派生 ——
check('四把兵器派生招式齐全', () => {
  const { WEAPONS } = sandbox.window.GameData;
  const need = ['launcher', 'runAtk', 'backturn', 'delayFinisher'];
  const missing = [];
  for (const id of ['sword', 'fist', 'spear', 'hammer']) {
    for (const k of need) {
      if (!WEAPONS[id].moves[k]) missing.push(id + '.' + k);
    }
  }
  assert(missing.length === 0, '缺招式: ' + missing.join(', '));
  return '4 兵器 × 4 派生 = 16 招齐全';
});

// —— 11. 短打影贼群狼包抄：多只时副手绕到玩家背后 ——
check('短打影贼群狼包抄绕后', () => {
  const w = freshWorld();
  const a = w.spawnEnemy('dagger_thief', w.player.x + 1.2);   // 拿到进攻权的正面怪
  const b = w.spawnEnemy('dagger_thief', w.player.x + 1.5);   // 副手
  a.hasToken = true;
  w.player.facing = 1;
  let flanked = false;
  for (let i = 0; i < 120; i++) {
    w.tick();
    // 副手跑到了玩家背后（玩家朝右，背后即 x < 玩家 x）
    if (b.x < w.player.x - 0.5) { flanked = true; break; }
  }
  assert(flanked, '副手应绕到玩家背后，实际 x=' + b.x.toFixed(2) + ' 玩家 x=' + w.player.x.toFixed(2));
  return '副手绕后到 x=' + b.x.toFixed(2) + '（玩家 x=' + w.player.x.toFixed(2) + '）';
});

// —— 12. 铁盾刀客贪刀反撞：正面连砍够次数触发顶盾猛撞 ——
check('铁盾刀客贪刀反撞', () => {
  const w = freshWorld();
  const e = w.spawnEnemy('iron_shield', w.player.x + 1.3);
  e.facing = -1;
  e.shieldHits = 99;           // 相当于已经砍了很多刀
  e.hasToken = false;          // 反撞不需要进攻权
  let rushed = false;
  for (let i = 0; i < 60; i++) {
    w.tick();
    if (e.counterRush && e.state === 'startup') { rushed = true; break; }
  }
  assert(rushed, '铁盾刀客应触发顶盾反撞，实际 state=' + e.state + ' counterRush=' + e.counterRush);
  return '顶盾反撞已触发（霸体推撞）';
});

// —— 13. 机关火鸢低空俯冲 ——
check('机关火鸢低空俯冲', () => {
  const w = freshWorld();
  const e = w.spawnEnemy('fire_kite', w.player.x + 3.0);
  e.hasToken = true;
  e.blinkCd = 0;
  let swooped = false;
  for (let i = 0; i < 60; i++) {
    w.tick();
    if (e.state === 'startup' && e.attackKind === 'swoop') { swooped = true; break; }
  }
  assert(swooped, '机关火鸢应择机低空俯冲，实际 state=' + e.state + ' kind=' + e.attackKind);
  return '低空俯冲已起飞';
});

// —— 14. 普通克制 / 噩梦全开 的进攻名额不同 ——
check('难度分层：噩梦同时进攻名额更多', () => {
  const { FEEL_CONFIG } = sandbox.window.GameData;
  assert(FEEL_CONFIG.maxMeleeTokensNightmare > FEEL_CONFIG.maxMeleeTokens,
    '噩梦名额应大于普通，实际 ' + FEEL_CONFIG.maxMeleeTokensNightmare + ' vs ' + FEEL_CONFIG.maxMeleeTokens);
  return '普通 ' + FEEL_CONFIG.maxMeleeTokens + ' 只 / 噩梦 ' + FEEL_CONFIG.maxMeleeTokensNightmare + ' 只';
});

// —— 15. 红衣女鬼：弹反长水袖把她拽到身前打出大硬直 ——
check('弹反长水袖拽至身前', () => {
  const w = freshWorld();
  w.spawnBoss();
  const b = w.boss;
  b.x = w.player.x + 4.6;
  b.state = 'sleeve_whip_warn'; b.stateFrame = 22;
  w.input.press('parry');
  tickN(w, 2);
  assert(b.state === 'stun', '弹反长袖后 Boss 应硬直，实际 ' + b.state);
  assert(Math.abs(b.x - w.player.x) < 2.2, '应被顺着红袖拽到身前，实际距离 ' + Math.abs(b.x - w.player.x).toFixed(2));
  assert(b.stunDuration >= 40, '应为大硬直，实际 ' + b.stunDuration + ' 帧');
  return '拽至 ' + Math.abs(b.x - w.player.x).toFixed(2) + ' 身位，硬直 ' + b.stunDuration + ' 帧';
});

// —— 16. 二阶段幽步影舞：闪现贴身，且第 3 段错位 ——
check('二阶段幽步三连影舞', () => {
  const w = freshWorld();
  w.spawnBoss();
  const b = w.boss;
  b.phase = 2;
  const before = b.x;
  b.shadowStep = 1;
  w._startBossShadowStep(b);
  assert(b.state === 'shadow_dance_warn', '应进入影舞起手，实际 ' + b.state);
  assert(Math.abs(b.x - before) > 1.0, '应闪现换位，位移仅 ' + Math.abs(b.x - before).toFixed(2));
  assert(Math.abs(b.x - w.player.x) < 4.0, '应闪到玩家近身，实际 ' + Math.abs(b.x - w.player.x).toFixed(2));
  return '从 ' + before.toFixed(2) + ' 闪现至 ' + b.x.toFixed(2);
});

// —— 17. 二阶段满堂红袖阵：升空并落袖阵区域 ——
check('二阶段满堂红袖阵', () => {
  const w = freshWorld();
  w.spawnBoss();
  const b = w.boss;
  b.phase = 2;
  b.state = 'sleeve_array'; b.stateFrame = 0; b.arrayBeat = 0;
  const y0 = b.y;
  for (let i = 0; i < 90; i++) w.tick();
  assert(b.y > y0 + 1.0, '应升空布阵，实际 y=' + b.y.toFixed(2));
  assert(w.hazards.some(h => h.kind === 'sleeve_zone'), '应落下袖阵区域');
  return '升空至 y=' + b.y.toFixed(2) + '，落下 ' + b.arrayBeat + ' 道袖阵';
});

// —— 输出 ——
let failed = 0;
console.log('\n=== 战斗逻辑验证 ===\n');
for (const r of results) {
  console.log((r.ok ? '  PASS  ' : '  FAIL  ') + r.name);
  if (!r.ok) { failed++; console.log('        ' + r.detail.replace(/\n/g, '\n        ')); }
  else if (process.argv.includes('-v')) console.log('        ' + r.detail);
}
console.log('\n' + (results.length - failed) + '/' + results.length + ' 通过\n');
process.exit(failed ? 1 : 0);
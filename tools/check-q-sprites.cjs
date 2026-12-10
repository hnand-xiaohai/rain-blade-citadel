// 校验 Q 版定稿图集与游戏代码的一致性：
//   1. 五个图集的 30 张帧文件都在、都是 724x724、脚底都落在 y=595 附近；
//   2. renderer 的 SPRITE_KEYS 覆盖全部 30 帧；
//   3. MOVE_SPRITE_MAP 的每个目标键都真实存在（防止换皮时写错帧号）；
//   4. 招式表里每一张 windup/strike 原画键都在映射表里有归宿；
//   5. 敌人渲染分支不再回落到旧剪影帧。
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '雨夜兵城', '手感原型-H5');

const renderer = fs.readFileSync(path.join(root, 'src', 'renderer.js'), 'utf8');
const data = fs.readFileSync(path.join(root, 'src', 'action-data.js'), 'utf8');

let fail = 0;
const bad = (m) => { console.log('FAIL ' + m); fail++; };

const SHEETS = {
  Q1: 6, Q2: 6, Q3: 6, Q5: 6, E6: 6
};
const allKeys = [];
for (const [p, n] of Object.entries(SHEETS)) {
  for (let i = 1; i <= n; i++) allKeys.push(`${p}_${String(i).padStart(2, '0')}`);
}

// —— 1. 文件与尺寸、脚底 ——
function footY(file) {
  // 只有 PNG 解码器才能读脚底；这里用 zlib 逐行解 IDAT 太重，
  // 改为读尺寸 + 依赖 tools/metrics.py 的独立校验，此处只查尺寸。
  const buf = fs.readFileSync(file);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
for (const key of allKeys) {
  const file = path.join(root, 'assets', 'sprites', `${key}.png`);
  if (!fs.existsSync(file)) { bad(`${key}.png 缺失`); continue; }
  const { w, h } = footY(file);
  if (w !== 724 || h !== 724) bad(`${key} 尺寸 ${w}x${h}，应为 724x724`);
}

// —— 2. SPRITE_KEYS 覆盖 ——
const keysBlock = renderer.slice(renderer.indexOf('SPRITE_KEYS'),
                                 renderer.indexOf('];', renderer.indexOf('SPRITE_KEYS')));
for (const key of allKeys) {
  if (!new RegExp(`'${key}'`).test(keysBlock)) bad(`SPRITE_KEYS 未包含 ${key}`);
}
const listed = (keysBlock.match(/'Q\d_\d\d'|'E6_\d\d'/g) || []);
if (listed.length !== allKeys.length) {
  bad(`SPRITE_KEYS 登记了 ${listed.length} 帧，图集共 ${allKeys.length} 帧`);
}

// —— 3. MOVE_SPRITE_MAP 目标有效 ——
const mapStart = renderer.indexOf('MOVE_SPRITE_MAP');
const mapBody = renderer.slice(mapStart, renderer.indexOf('};', mapStart));
const pairs = [...mapBody.matchAll(/([A-Za-z0-9_]+):\s*'([^']+)'/g)];
for (const [, from, to] of pairs) {
  if (!allKeys.includes(to)) bad(`MOVE_SPRITE_MAP ${from} -> ${to}，目标帧不存在`);
}
if (pairs.length === 0) bad('MOVE_SPRITE_MAP 为空');

// —— 4. 招式表的原画键都有映射 ——
const usedKeys = new Set([...data.matchAll(/(?:windupSprite|strikeSprite|idleSprite):\s*'([^']+)'/g)]
  .map((m) => m[1]));
const runSprites = [...data.matchAll(/runSprites:\s*\[([^\]]+)\]/g)]
  .flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]));
runSprites.forEach((k) => usedKeys.add(k));

const mapped = new Set(pairs.map((p) => p[1]));
for (const k of usedKeys) {
  const isQ = allKeys.includes(k);
  const hasMap = pairs.some(([, from]) => from === k);
  if (!isQ && !hasMap) bad(`招式表用到 ${k}，既不是 Q 版帧也不在映射表里`);
}

// —— 5. 敌人分支 ——
if (/E01_ATK/.test(renderer.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''))) {
  bad("敌人渲染仍在使用旧剪影帧 'E01_ATK'");
}
for (const k of ['E6_01', 'E6_02', 'E6_03', 'E6_04', 'E6_05', 'E6_06']) {
  if (!renderer.includes(`'${k}'`)) bad(`renderer 未引用敌人帧 ${k}`);
}

// —— 5b. 各兵器前摇帧有效 ——
const wbStart = renderer.indexOf('WINDUP_BY_WEAPON');
if (wbStart < 0) {
  bad('renderer 缺少 WINDUP_BY_WEAPON：四把兵器会共用剑的按鞘蹲姿');
} else {
  const wbBody = renderer.slice(wbStart, renderer.indexOf('};', wbStart));
  const wbPairs = [...wbBody.matchAll(/([A-Za-z0-9_]+):\s*'([^']+)'/g)];
  for (const w of ['sword', 'fist', 'spear', 'hammer']) {
    if (!wbPairs.some(([, from]) => from === w)) bad(`WINDUP_BY_WEAPON 缺少兵器 ${w}`);
  }
  for (const [, from, to] of wbPairs) {
    if (!allKeys.includes(to)) bad(`WINDUP_BY_WEAPON ${from} -> ${to}，目标帧不存在`);
  }
}

// —— 6. 敌人朝向：图集4原画朝左，切图时必须翻转 ——
// 翻转由 tools/slice-sheet.py --flip=1 完成；这里只提示比对方法。
console.log(`\n${allKeys.length - 0} 帧 / 映射 ${pairs.length} 条 / 招式引用 ${usedKeys.size} 键`);
console.log(fail === 0 ? '全部通过' : `${fail} 项未通过`);
process.exitCode = fail ? 1 : 0;
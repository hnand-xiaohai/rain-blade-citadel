// ponytail: 一条断言，保证主角上挑招指向的原画确实存在、被加载、尺寸正确。
// 招式表给的是旧剪影键（S_LAUNCH），renderer 的 MOVE_SPRITE_MAP 把它映射到 Q 版帧，
// 所以这条断言要顺着映射表找真正的文件，而不是直接找 S_LAUNCH.png。
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '雨夜兵城', '手感原型-H5');

const data = fs.readFileSync(path.join(root, 'src', 'action-data.js'), 'utf8');
const m = data.match(/launcher:\s*\{[^}]*strikeSprite:\s*'([^']+)'/);
if (!m) throw new Error('找不到 sword launcher 的 strikeSprite');
const moveKey = m[1];

const renderer = fs.readFileSync(path.join(root, 'src', 'renderer.js'), 'utf8');
const keysBlock = renderer.slice(renderer.indexOf('SPRITE_KEYS'), renderer.indexOf('];', renderer.indexOf('SPRITE_KEYS')));

// MOVE_SPRITE_MAP 里 moveKey: 'Qx_xx' 这一项
const mapBody = renderer.slice(renderer.indexOf('MOVE_SPRITE_MAP'),
                              renderer.indexOf('};', renderer.indexOf('MOVE_SPRITE_MAP')));
const mapHit = mapBody.match(new RegExp(`${moveKey}:\\s*'([^']+)'`));
if (!mapHit) throw new Error(`MOVE_SPRITE_MAP 缺少 ${moveKey} 的映射`);
const key = mapHit[1];

if (!keysBlock.includes(`'${key}'`)) throw new Error(`SPRITE_KEYS 未包含 ${key}`);

const file = path.join(root, 'assets', 'sprites', `${key}.png`);
if (!fs.existsSync(file)) throw new Error(`缺少文件 ${key}.png`);
const buf = fs.readFileSync(file);
// PNG IHDR: 8字节签名 + 4长度 + 4类型 + 4宽 + 4高
const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
if (w !== 724 || h !== 724) throw new Error(`${key} 尺寸 ${w}x${h}，应为 724x724`);

console.log(`PASS ${moveKey} -> ${key}: 存在、在 SPRITE_KEYS 中、尺寸 ${w}x${h}`);
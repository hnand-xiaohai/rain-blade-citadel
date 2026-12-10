import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

// 精灵帧与兵器图标是在运行时按路径字符串加载的（`./assets/sprites/${key}.png`），
// Vite 静态分析看不到这类引用，打包时它们会被直接丢掉 —— 于是 dist 里一个角色图都没有。
// 这个插件在打包后把这些目录原样搬到 dist/，相对路径 `./assets/...` 保持不变。
// 逐个 copyFileSync：fs.cpSync 递归复制这棵 20MB 的图库时会在 Windows 上把进程带崩。
function copyTree(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

function copyRuntimeAssets(dirs, files = []) {
  let srcRoot = '';
  let outDir = '';

  return {
    name: 'copy-runtime-assets',
    apply: 'build',
    configResolved(cfg) {
      srcRoot = cfg.root;
      outDir = path.resolve(cfg.root, cfg.build.outDir);
    },
    closeBundle() {
      for (const dir of dirs) {
        const from = path.resolve(srcRoot, dir);
        if (fs.existsSync(from)) copyTree(from, path.join(outDir, dir));
      }
      for (const file of files) {
        const from = path.resolve(srcRoot, file);
        if (fs.existsSync(from)) fs.copyFileSync(from, path.join(outDir, file));
      }
    }
  };
}

// ponytail: 原型目录自成一体，构建根就指到那里；base 用相对路径，放到哪都能跑
export default defineConfig({
  root: '雨夜兵城/手感原型-H5',
  base: './',
  // index.html 用经典 <script src="src/*.js"> 引入，Vite 不打包这些文件，
  // 所以 src 也要原样搬到 dist，否则发布后整个页面白屏。
  // tuning.json 是运行时 fetch 的，同样要搬过去。
  plugins: [copyRuntimeAssets(['assets', 'src'], ['tuning.json'])],
  build: {
    outDir: '../../dist',
    emptyOutDir: true
  },
  server: { host: true }
});
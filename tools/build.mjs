import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const toolsDir = dirname(fileURLToPath(import.meta.url));
const root = join(toolsDir, '..');
const srcDir = join(root, 'src');
const threeDir = join(root, 'vendor', 'three');

const head = readFileSync(join(srcDir, '00_head.html'), 'utf8');
const jsFiles = readdirSync(srcDir).filter(f => /^[0-9]+[a-z]*_.*\.js$/.test(f)).sort();
const js = jsFiles.map(f => `\n/* ===== FILE: ${f} ===== */\n` + readFileSync(join(srcDir, f), 'utf8')).join('\n');

// Bundle the game + vendored Three.js (0.170.0, see vendor/three) into one
// self-contained script, so index.html needs no network access at all.
const result = await build({
  stdin: { contents: js, resolveDir: srcDir, loader: 'js', sourcefile: 'game.js' },
  bundle: true,
  write: false,
  format: 'esm',
  target: ['es2020'],
  legalComments: 'inline',
  plugins: [{
    name: 'vendored-three',
    setup(b) {
      b.onResolve({ filter: /^three$/ }, () => ({ path: join(threeDir, 'build', 'three.module.js') }));
      b.onResolve({ filter: /^three\/addons\// }, args => ({
        path: resolve(threeDir, 'examples', 'jsm', args.path.slice('three/addons/'.length)),
      }));
    },
  }],
});
const bundled = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const script = `<script type="module">\n${bundled}\n</script>\n`;
const out = head.replace('</body>', () => script + '</body>');
writeFileSync(join(root, 'index.html'), out, 'utf8');
console.log('Built index.html', out.length, 'chars,', out.split('\n').length, 'lines from', jsFiles.length, 'JS files (Three.js bundled inline)');

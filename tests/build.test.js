import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { build } from '../tools/build.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'naramky-'));
test.after(() => rmSync(temp, { recursive: true, force: true }));

test('the published page finds every file it asks for, all in the folder of its version', () => {
  const out = join(temp, 'web');
  const version = build({ out });
  assert.deepEqual(readdirSync(out).sort(), ['assets', 'index.html', 'v'], 'nothing else gets published');
  assert.deepEqual(readdirSync(join(out, 'v')), [version]);
  const page = readFileSync(join(out, 'index.html'), 'utf8');
  assert.ok(!page.includes('content="dev"'));
  assert.ok(!/["'](\.\/)?(js|css|fonts|vendor)\//.test(page), 'an address without a version would come from an old cache');

  const code = join(out, 'v', version);
  for (const file of readdirSync(join(code, 'js'), { recursive: true }).filter((f) => f.endsWith('.js'))) {
    const from = join(code, 'js', file);
    for (const [, target] of readFileSync(from, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) {
      assert.ok(existsSync(join(dirname(from), target)), `${file} imports ${target}`);
    }
  }
  for (const [, target] of readFileSync(join(code, 'css/app.css'), 'utf8').matchAll(/url\(["']?(\.[^"')]+)/g)) {
    assert.ok(existsSync(join(code, 'css', target)), `app.css wants ${target}`);
  }
});

test('the version follows the content: same files, same version', () => {
  const copy = join(temp, 'zdroj');
  for (const part of ['index.html', 'assets', 'js', 'css', 'fonts', 'vendor']) cpSync(join(root, part), join(copy, part), { recursive: true });
  const first = build({ root: copy });
  assert.equal(build({ root: copy }), first);
  writeFileSync(join(copy, 'js/app.js'), `${readFileSync(join(copy, 'js/app.js'), 'utf8')}\n// změna\n`);
  const second = build({ root: copy });
  assert.notEqual(second, first);
  assert.deepEqual(readdirSync(join(copy, 'dist/v')), [second], 'the old version does not pile up');
});

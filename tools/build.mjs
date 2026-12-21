// Puts together what gets published, in dist/: index.html, and everything it loads in a folder
// named after the version. A new version has new addresses, so nothing that keeps files on the
// way, in the browser or at the host, can hand out old code or a mix of two versions.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VERSIONED = ['js', 'css', 'fonts', 'vendor'];
const FIXED = ['assets']; // the icon and the picture for link previews keep their address

export function build({ root = ROOT, out = join(root, 'dist') } = {}) {
  const files = [...VERSIONED, ...FIXED].flatMap((dir) => readdirSync(join(root, dir), { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile() && f.name !== '.DS_Store')
    .map((f) => relative(root, join(f.parentPath, f.name)).split(sep).join('/')).sort();
  // The version comes from the content, so publishing the same thing again changes nothing.
  const hash = createHash('sha256');
  for (const file of ['index.html', ...files]) hash.update(`${file}\0`).update(readFileSync(join(root, file)));
  const version = hash.digest('hex').slice(0, 10);
  const address = (file) => (VERSIONED.includes(file.split('/')[0]) ? `v/${version}/${file}` : file);

  const page = readFileSync(join(root, 'index.html'), 'utf8')
    .replace('<meta name="version" content="dev">', `<meta name="version" content="${version}">`)
    .replace(new RegExp(`(["'])(\\./)?(?=(?:${VERSIONED.join('|')})/)`, 'g'), `$1$2v/${version}/`);
  if (!page.includes(`content="${version}"`)) throw new Error('V index.html chybí značka verze.');

  rmSync(out, { recursive: true, force: true });
  for (const file of files) {
    const target = join(out, address(file));
    mkdirSync(join(target, '..'), { recursive: true });
    cpSync(join(root, file), target);
  }
  writeFileSync(join(out, 'index.html'), page);
  for (const [, link] of page.matchAll(/["']((?:\.\/)?(?:v|assets)\/[^"']+)["']/g)) {
    if (!existsSync(join(out, link))) throw new Error(`index.html odkazuje na ${link}, ale ten soubor neexistuje.`);
  }
  return version;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Verze ${build()} je ve složce dist.`);

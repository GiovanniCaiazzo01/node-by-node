// Check every relative link and heading anchor in the repository's Markdown files.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';

const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' })
  .split('\n').filter((file) => file.endsWith('.md') && existsSync(file));

const withoutFences = (text) => text.replace(/^\s*```[\s\S]*?^\s*```/gm, '');
const cache = new Map();

function anchors(file) {
  if (!cache.has(file)) {
    const seen = new Map();
    const found = new Set();
    for (const [, heading] of withoutFences(readFileSync(file, 'utf8')).matchAll(/^#{1,6} (.+)$/gm)) {
      const slug = heading.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim().toLowerCase()
        .replace(/[^\p{L}\p{N}_\- ]/gu, '').replaceAll(' ', '-');
      const count = seen.get(slug) ?? 0;
      seen.set(slug, count + 1);
      found.add(count ? `${slug}-${count}` : slug);
    }
    cache.set(file, found);
  }
  return cache.get(file);
}

let checked = 0;
const broken = [];
for (const file of files) {
  for (const [, href] of withoutFences(readFileSync(file, 'utf8')).matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/i.test(href)) continue;
    checked++;
    const [path, anchor] = href.split('#');
    const target = path ? posix.join(posix.dirname(file), path) : file;
    if (!existsSync(target)) broken.push(`${file}: missing ${href}`);
    else if (anchor && target.endsWith('.md') && !anchors(target).has(anchor)) broken.push(`${file}: no heading for ${href}`);
  }
}
for (const problem of broken) console.error(problem);
console.log(`${checked} local links in ${files.length} files, ${broken.length} broken`);
process.exitCode = broken.length ? 1 : 0;

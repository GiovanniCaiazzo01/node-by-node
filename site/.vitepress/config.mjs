import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitepress';

const repo = 'https://github.com/GiovanniCaiazzo01/node-by-node';
const root = fileURLToPath(new URL('../../', import.meta.url));

// The sidebar comes from CONTENTS.md, so the site and the repository never disagree.
function sidebar() {
  const parts = [];
  for (const line of readFileSync(root + 'CONTENTS.md', 'utf8').split('\n')) {
    const part = line.match(/^## (Part .+)$/);
    if (part) parts.push({ text: part[1], collapsed: parts.length > 0, items: [] });
    const chapter = line.match(/^(\d+)\. \*\*\[(.+?)\]\(chapters\/(.+?)\/README\.md\)/);
    if (chapter) {
      const [, number, title, dir] = chapter;
      parts.at(-1).items.push({ text: `${number}. ${title}`, link: `/chapters/${dir}/` });
    }
  }
  const count = parts.reduce((sum, part) => sum + part.items.length, 0);
  if (count !== 88) throw new Error(`Expected 88 chapters in CONTENTS.md, found ${count}`);
  return [{ text: 'Contents', link: '/CONTENTS' }, ...parts,
    { text: 'Capstone', items: [
      { text: 'Support Desk', link: '/capstone/' },
      { text: 'Load exercise', link: '/capstone/LOAD' },
      { text: 'Container deployment', link: '/capstone/DEPLOY' },
      { text: 'Backup and restore', link: '/capstone/RESTORE' },
    ] }];
}

export default defineConfig({
  title: 'node-by-node',
  description: 'A hands-on Node.js book, from your first script to a backend you can measure, scale and operate.',
  lang: 'en',
  srcDir: '..',
  base: process.env.SITE_BASE ?? '/node-by-node/',
  srcExclude: ['**/node_modules/**', 'site/**', 'AGENTS.md', '.agents/**', '.github/**'],
  rewrites: (id) => id.replace(/README\.md$/, 'index.md'),
  markdown: {
    config(md) {
      const fence = md.renderer.rules.fence;
      md.renderer.rules.fence = (tokens, index, ...rest) => tokens[index].info.trim() === 'mermaid'
        ? `<MermaidDiagram code="${encodeURIComponent(tokens[index].content)}" />`
        : fence(tokens, index, ...rest);
      // Lessons link to runnable source files. Those are not pages, so open them on GitHub.
      md.core.ruler.push('source-links', (state) => {
        const from = posix.dirname(state.env.relativePath.replace(/index\.md$/, 'README.md'));
        for (const token of state.tokens.flatMap((block) => block.children ?? [])) {
          const href = token.type === 'link_open' ? token.attrGet('href') : null;
          if (!href || /^(?:[a-z]+:|#|\/)/i.test(href)) continue;
          const [path, hash] = href.split('#');
          if (path.endsWith('.md') && !/^(AGENTS|\.agents)/.test(posix.join(from, path))) continue;
          token.attrSet('href', `${repo}/blob/main/${posix.join(from, path)}${hash ? `#${hash}` : ''}`);
        }
      });
    },
  },
  vite: {
    publicDir: false,
    build: { chunkSizeWarningLimit: 4000 },
    plugins: [{
      // The Markdown lives outside site/, so resolve Vue from here.
      name: 'resolve-vue-from-site',
      enforce: 'pre',
      resolveId(id, importer) {
        if (/^vue(\/|$)/.test(id) && importer && !importer.startsWith(root + 'site/')) {
          return this.resolve(id, fileURLToPath(import.meta.url), { skipSelf: true });
        }
      },
    }],
  },
  themeConfig: {
    nav: [
      { text: 'Start', link: '/chapters/01-nodejs-and-runtime/' },
      { text: 'Contents', link: '/CONTENTS' },
      { text: 'Capstone', link: '/capstone/' },
    ],
    sidebar: sidebar(),
    outline: [2, 3],
    search: {
      provider: 'local',
      options: {
        // Test logs would drown the lessons in search results.
        _render: (source, env, md) => env.relativePath.startsWith('docs/') ? '' : md.render(source, env),
      },
    },
    socialLinks: [{ icon: 'github', link: repo }],
    editLink: { pattern: `${repo}/edit/main/:path` },
    footer: { message: 'Code: MIT. Text: CC BY 4.0.' },
  },
});

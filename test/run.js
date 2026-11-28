// Plain-Node smoke tests: parser + preview plugin (vscode module mocked).
const assert = require('assert');
const Module = require('module');
const path = require('path');
const fs = require('fs');
const { parseNote, splitWikiTarget, slugify } = require('../out/parser');

const n = parseNote([
  '---', 'title: [[not a link]]', '---',
  '# Title', 'See [[Setup Guide#Install|install]] and ![[diagram.png]].',
  'Code `[[ignored]]` and [rel](../api/README.md#auth) and [web](https://x.y).',
  '```', '[[in fence]]', '```', '- [ ] task #todo',
].join('\n'));
assert.deepStrictEqual(n.links.map(l => [l.kind, l.target, l.heading, l.alias, l.embed]), [
  ['wiki', 'Setup Guide', 'Install', 'install', false],
  ['wiki', 'diagram.png', undefined, undefined, true],
  ['markdown', '../api/README.md', 'auth', 'rel', false],
]);
const l0 = n.links[0];
assert.strictEqual('See [[Setup Guide#Install|install]]'.slice(l0.targetStart, l0.targetEnd), 'Setup Guide');
assert.deepStrictEqual(n.headings.map(h => h.text), ['Title']);
assert.deepStrictEqual(n.tags, ['todo']);
assert.deepStrictEqual(splitWikiTarget('a/b#c|d'), { target: 'a/b', heading: 'c', alias: 'd', aliasOffset: 6 });
assert.strictEqual(slugify('Install & Run!'), 'install--run');

// Wikilink autocomplete helpers
const wc = require('../out/shared/wikiComplete');
assert.deepStrictEqual(wc.wikiContext('see [['), { kind: 'file', query: '', typed: 0 });
assert.deepStrictEqual(wc.wikiContext('see ![[Arch'), { kind: 'file', query: 'Arch', typed: 4 });
assert.deepStrictEqual(wc.wikiContext('[[Storage#Mi'), { kind: 'heading', target: 'Storage', query: 'Mi', typed: 2 });
assert.deepStrictEqual(wc.wikiContext('[[#'), { kind: 'heading', target: '', query: '', typed: 0 });
assert.strictEqual(wc.wikiContext('[[done]] and'), undefined);
assert.strictEqual(wc.wikiContext('[[note|ali'), undefined);
assert.strictEqual(wc.fuzzyMatch('xyz', 'Getting Started'), undefined);
assert.deepStrictEqual(wc.fuzzyMatch('gs', 'Getting Started').matched, [0, 8]);
assert.deepStrictEqual(wc.fuzzyMatch('start', 'Getting Started').matched, [8, 9, 10, 11, 12]);
const files = [
  { text: 'Getting Started', path: 'docs/Getting Started.md', md: true },
  { text: 'API Design', path: 'docs/architecture/API Design.md', md: true },
  { text: 'api-client.ts', path: 'src/api-client.ts', md: false },
  { text: 'schema.sql', path: 'database/schema.sql', md: false },
];
assert.deepStrictEqual(wc.rankFiles(files, 'api').map(r => r.entry.text), ['API Design', 'api-client.ts']);
assert.deepStrictEqual(wc.rankFiles(files, 'gtst').map(r => r.entry.text), ['Getting Started']);
assert.deepStrictEqual(wc.rankFiles(files, 'database').map(r => r.entry.text), ['schema.sql']); // matches by path
assert.strictEqual(wc.rankFiles(files, '').length, 4);

// Minimap settings and geometry
const mm = require('../out/shared/minimap');
assert.deepStrictEqual(mm.normalizeMinimap(undefined), mm.MINIMAP_DEFAULTS);
assert.deepStrictEqual(mm.normalizeMinimap({ side: 'left', maxColumn: 80, scale: 9, showSlider: 'x', enabled: false }),
  { enabled: false, side: 'left', renderCharacters: true, maxColumn: 80, showSlider: 'mouseover', size: 'proportional', scale: 3 });
assert.strictEqual(mm.minimapRatio('proportional', 1, 20, 800, 5000), 0.1); // one 2px row per 20px line
assert.strictEqual(mm.minimapRatio('fill', 1, 20, 800, 2000), 0.4);
assert.strictEqual(mm.minimapRatio('fit', 1, 20, 800, 20000), 0.04);
assert.strictEqual(mm.minimapRatio('fit', 1, 20, 800, 2000), 0.1);
{
  // Short document: the minimap shows all of it and the slider moves at the minimap's own scale.
  let g = mm.minimapGeometry(100, 800, 2000, 0.1);
  assert.deepStrictEqual([g.offset, g.sliderTop, g.sliderH, g.maxScroll], [0, 10, 80, 1200]);
  assert.strictEqual(mm.scrollForSliderTop(10, g, 800), 100);
  // Tall document: the minimap content scrolls with the editor; slider spans [0, viewH - sliderH].
  g = mm.minimapGeometry(0, 800, 20000, 0.1);
  assert.deepStrictEqual([g.offset, g.sliderTop], [0, 0]);
  g = mm.minimapGeometry(19200, 800, 20000, 0.1);
  assert.deepStrictEqual([g.offset, g.sliderTop, g.sliderH], [1200, 720, 80]);
  for (const st of [0, 5000, 12345, 19200]) {
    const t = mm.minimapGeometry(st, 800, 20000, 0.1);
    assert.ok(Math.abs(mm.scrollForSliderTop(t.sliderTop, t, 800) - st) < 1e-6);
  }
  assert.strictEqual(mm.scrollForSliderTop(-50, g, 800), 0);
  assert.strictEqual(mm.scrollForSliderTop(5000, g, 800), 19200);
}

// Emoji shortcodes
const em = require('../out/shared/emoji');
assert.strictEqual(em.emojiForName('smile'), '😄');
assert.strictEqual(em.emojiForName('nope_not_real'), undefined);
assert.strictEqual(em.replaceShortcodes('hi :rocket: at 12:30:45 and :nope: a:smile:b'), 'hi 🚀 at 12:30:45 and :nope: a:smile:b');
assert.strictEqual(em.searchEmoji('rocket')[0].emoji, '🚀');
assert.ok(em.searchEmoji('happy').length > 3);
assert.strictEqual(em.searchEmoji('zzzzqq').length, 0);

// Slash menu
const slash = require('../out/shared/slash');
assert.deepStrictEqual(slash.slashContext('/'), { query: '', typed: 1 });
assert.deepStrictEqual(slash.slashContext('  /h2'), { query: 'h2', typed: 3 });
assert.deepStrictEqual(slash.slashContext('- /tab'), { query: 'tab', typed: 4 });
assert.deepStrictEqual(slash.slashContext('> /co'), { query: 'co', typed: 3 });
assert.deepStrictEqual(slash.slashContext('text /code bl'), { query: 'code bl', typed: 8 });
assert.strictEqual(slash.slashContext('http://x'), undefined);
assert.strictEqual(slash.slashContext('and/or'), undefined);
assert.strictEqual(slash.slashContext('a / b'), undefined);
assert.strictEqual(slash.filterSlash('').length, slash.SLASH_ITEMS.length);
assert.strictEqual(slash.filterSlash('h2')[0].title, 'Heading 2');
assert.strictEqual(slash.filterSlash('tab')[0].title, 'Table');
assert.strictEqual(slash.filterSlash('todo')[0].title, 'To-do list');
assert.strictEqual(slash.filterSlash('usr').length, 0);

// Graph node labels
const nl = require('../out/shared/nodeLabel');
assert.strictEqual(nl.nodeLabel('title', { path: 'guides/setup.md', isMarkdown: true, heading: 'Setting up' }), 'Setting up');
assert.strictEqual(nl.nodeLabel('title', { path: 'guides/setup.md', isMarkdown: true }), 'guides/setup');
assert.strictEqual(nl.nodeLabel('title', { path: 'a/b/guides/setup.md', isMarkdown: true }), 'guides/setup');
assert.strictEqual(nl.nodeLabel('title', { path: 'README.md', isMarkdown: true }), 'README');
assert.strictEqual(nl.nodeLabel('title', { path: 'img/logo.png', isMarkdown: false, heading: 'ignored' }), 'img/logo.png');
assert.strictEqual(nl.nodeLabel('title', { path: 'x.sql', isMarkdown: false }), 'x.sql');
assert.strictEqual(nl.nodeLabel('title', { path: 'a/b.md', isMarkdown: true, heading: '  **`  `**  ' }), 'a/b');
assert.strictEqual(nl.nodeLabel('title', { path: 'a/b.md', isMarkdown: true, heading: 'The *[[API]]* and [docs](x.md)' }), 'The API and docs');
assert.strictEqual(nl.nodeLabel('fileName', { path: 'guides/setup.md', isMarkdown: true, heading: 'Setting up' }), 'setup');
assert.strictEqual(nl.nodeLabel('fileName', { path: 'img/logo.png', isMarkdown: false }), 'logo.png');
assert.strictEqual(nl.parseNodeLabelMode('fileName'), 'fileName');
assert.strictEqual(nl.parseNodeLabelMode('bogus'), 'title');
assert.strictEqual(nl.parseNodeLabelMode(undefined), 'title');
// The first level-1 heading (after front matter) is what titles come from.
assert.strictEqual(parseNote('---\n# not this\n---\n## Sub\n# Real title\n').headings.find(h => h.level === 1).text, 'Real title');

// Preview plugin with a fake vscode + index
const fakeUri = p => ({ path: p, fsPath: p, scheme: 'file', toString: () => 'file://' + p });
const origLoad = Module._load;
Module._load = function (req, ...rest) { return req === 'vscode' ? {} : origLoad.call(this, req, ...rest); };
const { diamondMarkdownIt } = require('../out/preview');
const index = {
  resolve: (link) => ({ 'Setup Guide': fakeUri('/v/docs/Setup Guide.md'), 'logo.png': fakeUri('/v/img/logo.png') })[link.target],
  relativePath: u => u.path.slice(3),
};
const md = diamondMarkdownIt(require('markdown-it')(), index);
const html = md.render('[[Setup Guide#Install|install]] ==hot== [[Missing]] ![[logo.png|120]]\n\n- [x] done\n- [ ] todo', { currentDocument: fakeUri('/v/notes/a.md') });
assert.match(html, /href="..\/docs\/Setup%20Guide.md#install"[^>]*>install<\/a>/);
assert.match(html, /<mark>hot<\/mark>/);
assert.match(html, /diamond-unresolved" href="Missing.md"/);
assert.match(html, /<img class="diamond-embed-img" src="..\/img\/logo.png" alt="logo.png" width="120">/);
assert.match(html, /class="diamond-task-item done"><input type="checkbox" class="diamond-task" disabled checked> done/);


// Shared formatting logic (used by both editors)
const fmt = require('../out/shared/format');
const apply = (text, r) => [...r.changes].sort((a, b) => b.from - a.from).reduce((t, c) => t.slice(0, c.from) + c.insert + t.slice(c.to), text);
let r = fmt.toggleWrap('hello world', [{ anchor: 0, head: 5 }], '**');
assert.strictEqual(apply('hello world', r), '**hello** world');
assert.deepStrictEqual(r.selections, [{ anchor: 2, head: 7 }]);
r = fmt.toggleWrap('**hello** world', r.selections, '**');
assert.strictEqual(apply('**hello** world', r), 'hello world');
r = fmt.toggleWrap('a b', [{ anchor: 0, head: 0 }, { anchor: 2, head: 2 }], '==');
assert.strictEqual(apply('a b', r), '==a== ==b==');
r = fmt.transformLines('one\ntwo', [{ anchor: 1, head: 6 }], fmt.LINE_OPS.checkbox);
assert.strictEqual(apply('one\ntwo', r), '- [ ] one\n- [ ] two');
r = fmt.transformLines('- [ ] one', [{ anchor: 9, head: 9 }], fmt.LINE_OPS.checkbox);
assert.strictEqual(apply('- [ ] one', r), '- [x] one');
assert.strictEqual(r.selections[0].head, 9);
r = fmt.transformLines('a\nb', [{ anchor: 0, head: 3 }], fmt.LINE_OPS.numbered);
assert.strictEqual(apply('a\nb', r), '1. a\n2. b');
r = fmt.codeBlock('x', [{ anchor: 0, head: 1 }], 'sql');
assert.strictEqual(apply('x', r), '```sql\nx\n```');
r = fmt.formatTable('|a|bb|\n|-|-|\n|ccc|d|', 0);
assert.strictEqual(apply('|a|bb|\n|-|-|\n|ccc|d|', r), '| a   | bb  |\n| --- | --- |\n| ccc | d   |');

// Graph colour config
const colors = require('../out/shared/colors');
const cfg = colors.parseColorConfig(fs.readFileSync(path.join(__dirname, '../sample-docs/.diamond/graph.yml'), 'utf8'));
assert.deepStrictEqual(cfg.errors, []);
assert.strictEqual(colors.colorFor(cfg, 'docs/Getting Started.md', 'note'), '#4f9dff');
assert.strictEqual(colors.colorFor(cfg, 'docs/architecture/Storage.md', 'note'), '#a371f7'); // deepest folder wins
assert.strictEqual(colors.colorFor(cfg, 'database/schema.sql', 'file'), '#3fb950');
assert.strictEqual(colors.colorFor(cfg, 'docs/logo.svg', 'file'), '#db61a2');            // pattern beats folder
assert.strictEqual(colors.colorFor(cfg, 'README.md', 'note'), '#9da5b4');                 // default
assert.strictEqual(colors.colorFor(cfg, 'x', 'ghost'), '#6e7681');
assert.strictEqual(colors.parseColorConfig('{"folders": {"src": "red"}}').rules[0].color, 'red'); // JSON works too
assert.ok(colors.parseColorConfig('folders: [').errors.length > 0);
const { globToRegExp } = require('../out/shared/glob');
assert.ok(globToRegExp('**/*.sql').test('a/b/c.sql') && globToRegExp('**/*.sql').test('c.sql'));

// Word / character counts ignore Markdown syntax
const stats = require('../out/shared/stats');
assert.deepStrictEqual(stats.textStats('# Hello **world**'), { words: 2, chars: 11 });
assert.strictEqual(stats.textStats('- [ ] Buy [[Milk Store|milk]] and [eggs](x.md)').words, 4);
assert.strictEqual(stats.textStats('---\ntitle: x\n---\nOne two').words, 2);
assert.strictEqual(stats.textStats('| a | b |\n| --- | --- |\n| c | d |').words, 4);
assert.strictEqual(stats.textStats("it's v1.2 ok").words, 3);
assert.strictEqual(fmt.setHeadingLine('## Title', 0), 'Title');
assert.strictEqual(fmt.setHeadingLine('Title', 3), '### Title');

// Small YAML reader used for .diamond/graph.yml
const { parseYaml } = require('../out/shared/miniYaml');
assert.deepStrictEqual(parseYaml('folders:\n  docs: "#4f9dff"  # blue\n  "docs/a b": { color: "#fff", label: "A, B" }\npatterns:\n  # none\ndefaults:\n  files: \'#d29922\''),
  { folders: { docs: '#4f9dff', 'docs/a b': { color: '#fff', label: 'A, B' } }, patterns: {}, defaults: { files: '#d29922' } });
assert.throws(() => parseYaml('folders:\n\tdocs: x'), /tabs/);
assert.throws(() => parseYaml('just text'), /key: value/);
assert.deepStrictEqual(parseYaml('{"folders":{"x":"red"}}'), { folders: { x: 'red' } });
assert.match(colors.parseColorConfig('folders:\n  docs: #4f9dff').errors[0], /in quotes/); // unquoted # starts a comment

// Notes only signal a change when links or tags change, not plain text
const { noteSignature, parseNote: parse } = require('../out/parser');
assert.strictEqual(noteSignature(parse('a [[x]] #t')), noteSignature(parse('b c [[x]] d #t')));
assert.notStrictEqual(noteSignature(parse('[[x]]')), noteSignature(parse('[[y]]')));

require('./mdTools.test.js');
console.log('all tests passed');

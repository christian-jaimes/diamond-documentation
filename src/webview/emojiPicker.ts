// Emoji support for the live editor: a picker popup (toolbar button) and `:name` autocomplete.
// Emoji are stored as GitHub-style shortcodes (:smile:) so the Markdown stays plain text and
// renders on GitHub; the live editor and the Markdown preview show the emoji itself.
import { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { CATEGORIES, EMOJI, EmojiEntry, searchEmoji } from '../shared/emoji';

// ---------------------------------------------------------------- autocomplete
const emojiOf = new WeakMap<Completion, string>();

/** Emoji shown at the start of each suggestion. */
export function emojiOption(c: Completion): HTMLElement | null {
  const e = emojiOf.get(c);
  if (!e) { return null; }
  const s = document.createElement('span');
  s.className = 'cm-d-emoji-opt';
  s.textContent = e;
  return s;
}

/** Suggests emoji after `:` and two characters (`:smi`), inserting the `:smile:` shortcode. */
export function emojiSource(ctx: CompletionContext): CompletionResult | null {
  const line = ctx.state.doc.lineAt(ctx.pos);
  const before = ctx.state.sliceDoc(line.from, ctx.pos);
  const m = /(^|[^\w:]):([\w+-]{2,})$/.exec(before);
  if (!m) { return null; }
  for (let n: { name: string; parent: any } | null = syntaxTree(ctx.state).resolveInner(ctx.pos, -1); n; n = n.parent) {
    if (n.name === 'FencedCode' || n.name === 'CodeBlock' || n.name === 'InlineCode') { return null; }
  }
  const found = searchEmoji(m[2], 30);
  if (!found.length) { return null; }
  const from = ctx.pos - m[2].length - 1;
  return {
    from,
    filter: false,
    options: found.map((e, i): Completion => {
      const option: Completion = {
        label: ':' + e.name + ':',
        detail: e.description,
        type: 'emoji',
        boost: -i,
        apply: (view, _c, f, t) => view.dispatch({
          changes: { from: f, to: view.state.sliceDoc(t, t + 1) === ':' ? t + 1 : t, insert: ':' + e.name + ':' },
          selection: { anchor: f + e.name.length + 2 },
          userEvent: 'input.complete',
        }),
      };
      emojiOf.set(option, e.emoji);
      return option;
    }),
  };
}

// ---------------------------------------------------------------- picker popup
export interface EmojiPicker { toggle(anchor: HTMLElement): void; close(): void; }

export function createEmojiPicker(onPick: (shortcode: string) => void): EmojiPicker {
  let panel: HTMLElement | undefined;
  let outside: ((e: MouseEvent) => void) | undefined;
  let keys: ((e: KeyboardEvent) => void) | undefined;

  function close() {
    panel?.remove(); panel = undefined;
    if (outside) { document.removeEventListener('mousedown', outside, true); outside = undefined; }
    if (keys) { document.removeEventListener('keydown', keys, true); keys = undefined; }
  }

  function open(anchor: HTMLElement) {
    const root = document.createElement('div');
    panel = root;
    root.className = 'emoji-picker';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Emoji');

    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'emoji-search';
    search.placeholder = 'Search emoji…';
    search.setAttribute('aria-label', 'Search emoji');

    const tabs = document.createElement('div');
    tabs.className = 'emoji-tabs';
    const grid = document.createElement('div');
    grid.className = 'emoji-grid';
    const status = document.createElement('div');
    status.className = 'emoji-status';
    status.textContent = ' ';

    const cell = (e: EmojiEntry) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'emoji-cell';
      b.textContent = e.emoji;
      b.title = ':' + e.name + ':';
      const describe = () => { status.textContent = ':' + e.name + ':  ' + e.description; };
      b.addEventListener('mouseenter', describe);
      b.addEventListener('focus', describe);
      b.addEventListener('click', () => { close(); onPick(':' + e.name + ':'); });
      return b;
    };

    const sections: HTMLElement[] = [];
    const showAll = () => {
      grid.replaceChildren();
      sections.length = 0;
      CATEGORIES.forEach((name, i) => {
        const h = document.createElement('div');
        h.className = 'emoji-heading';
        h.textContent = name;
        grid.appendChild(h);
        sections.push(h);
        const row = document.createElement('div');
        row.className = 'emoji-row';
        EMOJI.filter(e => e.category === i).forEach(e => row.appendChild(cell(e)));
        grid.appendChild(row);
      });
      grid.scrollTop = 0;
    };
    const showFound = (q: string) => {
      grid.replaceChildren();
      const found = searchEmoji(q, 120);
      if (!found.length) {
        const n = document.createElement('div');
        n.className = 'emoji-none';
        n.textContent = 'No emoji found';
        grid.appendChild(n);
        return;
      }
      const row = document.createElement('div');
      row.className = 'emoji-row';
      found.forEach(e => row.appendChild(cell(e)));
      grid.appendChild(row);
    };

    // One tab per category: jumps to its section.
    CATEGORIES.forEach((name, i) => {
      const t = document.createElement('button');
      t.type = 'button';
      t.className = 'emoji-tab';
      t.title = name;
      t.textContent = EMOJI.find(e => e.category === i)!.emoji;
      t.addEventListener('click', () => {
        search.value = '';
        showAll();
        grid.scrollTop = sections[i].offsetTop - grid.offsetTop;
      });
      tabs.appendChild(t);
    });

    search.addEventListener('input', () => { const q = search.value.trim(); if (q) { showFound(q); } else { showAll(); } });
    search.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const c = grid.querySelector<HTMLElement>('.emoji-cell');
        if (c) { e.preventDefault(); c.click(); }
      }
    });

    root.append(search, tabs, grid, status);
    document.body.appendChild(root);
    showAll();

    const r = anchor.getBoundingClientRect();
    root.style.left = Math.max(4, Math.min(r.left, window.innerWidth - root.offsetWidth - 4)) + 'px';
    root.style.top = r.bottom + 4 + 'px';
    root.style.maxHeight = Math.max(160, window.innerHeight - r.bottom - 12) + 'px';

    outside = e => { if (!root.contains(e.target as Node) && !anchor.contains(e.target as Node)) { close(); } };
    keys = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('mousedown', outside, true);
    document.addEventListener('keydown', keys, true);
    search.focus();
  }

  return { toggle: anchor => { if (panel) { close(); } else { open(anchor); } }, close };
}

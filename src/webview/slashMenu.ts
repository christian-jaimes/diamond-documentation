// Slash menu for the live editor: type "/" at the start of a line (or after a space) to insert
// headings, lists, tables, code blocks and more, and keep typing to filter ("/h2", "/table").
import { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { EditorView } from '@codemirror/view';
import { syntaxTree } from '@codemirror/language';
import { filterSlash, slashContext } from '../shared/slash';

export interface SlashHost {
  /** Run a formatting operation on the document (the same messages the toolbar sends). */
  format(view: EditorView, msg: Record<string, unknown>): void;
  /** Run a VS Code command (for actions that need a picker). */
  command(id: string): void;
}

let host: SlashHost | undefined;
export function setSlashHost(h: SlashHost) { host = h; }

const badges = new WeakMap<Completion, string>();

/** Symbol shown before each slash menu entry. */
export function slashBadge(c: Completion): HTMLElement | null {
  const b = badges.get(c);
  if (b === undefined) { return null; }
  const s = document.createElement('span');
  s.className = 'cm-d-slash-badge';
  s.textContent = b;
  return s;
}

/** Completion source: suggests the blocks after a "/". */
export function slashSource(ctx: CompletionContext): CompletionResult | null {
  const line = ctx.state.doc.lineAt(ctx.pos);
  const s = slashContext(ctx.state.sliceDoc(line.from, ctx.pos));
  if (!s) { return null; }
  for (let n: { name: string; parent: any } | null = syntaxTree(ctx.state).resolveInner(ctx.pos, -1); n; n = n.parent) {
    if (n.name === 'FencedCode' || n.name === 'CodeBlock' || n.name === 'InlineCode' || n.name === 'Table') { return null; }
  }
  const items = filterSlash(s.query);
  if (!items.length) { return null; }
  return {
    from: ctx.pos - s.typed,
    filter: false,
    options: items.map((item, i): Completion => {
      const option: Completion = {
        label: '/' + item.title,
        detail: item.detail,
        type: 'slash',
        boost: -i,
        apply: (view, _c, from, to) => {
          if (item.action) {
            view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from }, userEvent: 'input.complete' });
            if (item.action === 'toc') { host?.format(view, { op: 'toc' }); } else { host?.command('diamond.insertLink'); }
            return;
          }
          const text = item.text ?? '';
          view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + (item.cursor ?? text.length) }, userEvent: 'input.complete', scrollIntoView: true });
        },
      };
      badges.set(option, item.badge);
      return option;
    }),
  };
}

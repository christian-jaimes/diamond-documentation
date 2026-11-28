// Slash menu entries and matching, shared with the unit tests (the menu itself is src/webview/slashMenu.ts).
import { tableText } from './format';

export interface SlashItem {
  title: string;
  /** Short symbol shown before the title. */
  badge: string;
  detail: string;
  /** Extra words that also match. */
  keywords: string;
  /** Replaces the typed "/query". `cursor` is the caret offset inside `text` (default: the end). */
  text?: string;
  cursor?: number;
  /** Needs the editor host instead of plain text. */
  action?: 'toc' | 'link';
}

const table = tableText(3, 2);

export const SLASH_ITEMS: SlashItem[] = [
  { title: 'Heading 1', badge: 'H1', detail: 'Big section heading', keywords: 'h1 title #', text: '# ' },
  { title: 'Heading 2', badge: 'H2', detail: 'Medium section heading', keywords: 'h2 subtitle ##', text: '## ' },
  { title: 'Heading 3', badge: 'H3', detail: 'Small section heading', keywords: 'h3 ###', text: '### ' },
  { title: 'Bulleted list', badge: '•', detail: 'A simple list', keywords: 'bullet unordered ul list -', text: '- ' },
  { title: 'Numbered list', badge: '1.', detail: 'A list with numbering', keywords: 'ordered ol list number', text: '1. ' },
  { title: 'To-do list', badge: '☐', detail: 'Track tasks with checkboxes', keywords: 'task checkbox checklist todo', text: '- [ ] ' },
  { title: 'Quote', badge: '❝', detail: 'Capture a quote', keywords: 'blockquote citation >', text: '> ' },
  { title: 'Code block', badge: '</>', detail: 'A fenced block of code', keywords: 'code snippet fence ```', text: '```\n\n```', cursor: 4 },
  { title: 'Table', badge: '▦', detail: 'A 3 x 2 table', keywords: 'grid rows columns', text: table.text.trimEnd(), cursor: table.selFrom },
  { title: 'Divider', badge: '―', detail: 'A horizontal rule', keywords: 'hr rule line separator ---', text: '---\n' },
  { title: 'Table of contents', badge: '≡', detail: 'Links to every heading, kept up to date', keywords: 'toc contents index', action: 'toc' },
  { title: 'Link to a file', badge: '🔗', detail: 'Pick a note or file to link to', keywords: 'wikilink wiki link note', action: 'link' },
  { title: 'Diagram', badge: '◇', detail: 'A Mermaid diagram', keywords: 'mermaid flowchart graph chart', text: '```mermaid\ngraph TD\n  A[Start] --> B[End]\n```', cursor: 11 },
  { title: 'Math block', badge: '∑', detail: 'A LaTeX formula', keywords: 'latex equation formula katex $$', text: '$$\n\n$$', cursor: 3 },
  { title: 'Callout', badge: '💡', detail: 'Highlight a note in a quote', keywords: 'note tip info admonition', text: '> **Note**\n> ', cursor: 14 },
];

/** "/query" at the start of a line (after indent, quote or list marker) or after a space. */
const SLASH = /(?:^[ \t]*(?:>[ \t]*)*(?:(?:[-*+]|\d+[.)])[ \t]+)?|[ \t])\/((?:[A-Za-z0-9][A-Za-z0-9 ]{0,23})?)$/;

/** What was typed after the "/" and how many characters (including the slash) to replace. */
export function slashContext(before: string): { query: string; typed: number } | undefined {
  const m = SLASH.exec(before);
  return m ? { query: m[1], typed: m[1].length + 1 } : undefined;
}

function score(item: SlashItem, q: string): number {
  if (!q) { return 1; }
  const title = item.title.toLowerCase();
  if (title.startsWith(q)) { return 100 - title.length; }
  if (title.split(/\s+/).some(w => w.startsWith(q))) { return 60; }
  if (item.keywords.split(/\s+/).some(w => w.startsWith(q))) { return 50; }
  if (title.includes(q) || item.keywords.includes(q)) { return 20; }
  return 0;
}

/** Entries matching `query`, best first (all of them for an empty query). */
export function filterSlash(query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  return SLASH_ITEMS.map(item => ({ item, s: score(item, q) })).filter(r => r.s > 0)
    .sort((a, b) => b.s - a.s || SLASH_ITEMS.indexOf(a.item) - SLASH_ITEMS.indexOf(b.item)).map(r => r.item);
}

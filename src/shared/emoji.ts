// Emoji shortcodes (:smile:) shared by the live editor, its picker and the Markdown preview.
import { EMOJI_CATEGORIES, EMOJI_ROWS } from './emojiData';

export interface EmojiEntry { emoji: string; name: string; names: string[]; tags: string[]; description: string; category: number; }

export const CATEGORIES = EMOJI_CATEGORIES;

export const EMOJI: EmojiEntry[] = EMOJI_ROWS.map(([emoji, names, tags, category, description]) => {
  const list = names.split(' ');
  return { emoji, name: list[0], names: list, tags: tags ? tags.split(' ') : [], description, category };
});

let byName: Map<string, string> | undefined;

/** The emoji for a shortcode name such as `smile` (without the colons). */
export function emojiForName(name: string): string | undefined {
  if (!byName) {
    byName = new Map();
    for (const e of EMOJI) { for (const n of e.names) { byName.set(n, e.emoji); } }
  }
  return byName.get(name);
}

/** Replaces every `:name:` with its emoji; unknown names are left alone. */
export function replaceShortcodes(text: string): string {
  return text.replace(/(^|[^\w:]):([\w+-]+):(?![\w:])/g, (m, pre: string, name: string) => {
    const e = emojiForName(name);
    return e ? pre + e : m;
  });
}

/** Emoji whose shortcode, tags or description match `query` (best matches first). */
export function searchEmoji(query: string, limit = 80): EmojiEntry[] {
  const q = query.trim().toLowerCase().replace(/^:|:$/g, '').replace(/\s+/g, '_');
  if (!q) { return EMOJI.slice(0, limit); }
  const scored: { e: EmojiEntry; score: number }[] = [];
  for (const e of EMOJI) {
    let score = 0;
    for (const n of e.names) {
      if (n === q) { score = Math.max(score, 100); }
      else if (n.startsWith(q)) { score = Math.max(score, 80 - Math.min(n.length - q.length, 30)); }
      else if (n.includes(q)) { score = Math.max(score, 50); }
    }
    if (!score) {
      if (e.tags.some(t => t === q)) { score = 40; }
      else if (e.tags.some(t => t.startsWith(q))) { score = 30; }
      else if (e.description.toLowerCase().replace(/\s+/g, '_').includes(q)) { score = 20; }
    }
    if (score) { scored.push({ e, score }); }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map(s => s.e);
}

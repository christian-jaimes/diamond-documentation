// Separate bundle (dist/mermaid.js): loaded on demand by the live editor and, as a preview script,
// by VS Code's Markdown preview. It is kept out of the live editor bundle because mermaid is large.
import mermaid from 'mermaid';

interface DiamondMermaid { render(code: string): Promise<string>; }

const isDark = () => !document.body.classList.contains('vscode-light') && !document.body.classList.contains('vscode-high-contrast-light');
let counter = 0;
let theme: string | undefined;

async function render(code: string): Promise<string> {
  const want = isDark() ? 'dark' : 'default';
  if (theme !== want) {
    theme = want;
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: want, fontFamily: 'var(--vscode-font-family, sans-serif)' });
  }
  const id = 'diamond-mermaid-' + (++counter);
  try {
    const { svg } = await mermaid.render(id, code);
    return svg;
  } finally {
    // mermaid leaves a temporary element behind when a diagram has an error
    document.getElementById(id)?.remove();
    document.getElementById('d' + id)?.remove();
  }
}

(window as unknown as { diamondMermaid: DiamondMermaid }).diamondMermaid = { render };

// In VS Code's Markdown preview: turn <pre class="mermaid"> blocks into diagrams.
async function renderPreview() {
  if (document.getElementById('editor')) { return; } // the live editor draws its own diagrams
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('pre.mermaid:not([data-processed])'))) {
    el.setAttribute('data-processed', 'true');
    const code = el.textContent ?? '';
    try { el.innerHTML = await render(code); el.classList.add('diamond-mermaid-done'); }
    catch (e) { el.classList.add('diamond-mermaid-error'); el.textContent = String((e as Error).message ?? e).split('\n')[0] + '\n\n' + code; }
  }
}
window.addEventListener('vscode.markdown.updateContent', () => void renderPreview());
if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', () => void renderPreview()); } else { void renderPreview(); }

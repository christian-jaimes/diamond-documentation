// LaTeX math rendered to MathML with KaTeX: native in VS Code's Chromium, so no CSS or fonts to ship.
import katex from 'katex';

export interface MathResult { html?: string; error?: string; }

export function renderMath(tex: string, display: boolean): MathResult {
  try {
    return { html: katex.renderToString(tex, { displayMode: display, output: 'mathml', throwOnError: true, strict: 'ignore', trust: false }) };
  } catch (e) {
    return { error: String((e as Error).message ?? e).replace(/^KaTeX parse error:\s*/, '') };
  }
}

/** Inline `$x^2$`: the opening `$` is followed and the closing `$` preceded by non-space, and the closing one is not followed by a digit. */
export const INLINE_MATH = /^\$(?![\s$])((?:\\.|[^$\\\n])+?)(?<![\s\\])\$(?!\d)/;

import { Marked, type Tokens } from 'marked';
import DOMPurify from 'dompurify';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeDisplayUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const markdownEngine = new Marked({
  breaks: true,
  gfm: true,
  renderer: {
    code({ text, lang }: Tokens.Code): string {
      const safeLang =
        (lang || 'text').trim().replace(/[^a-zA-Z0-9_+#.-]/g, '') || 'text';
      const escaped = escapeHtml(text || '');
      return (
        `<div class="code-block">` +
        `<div class="code-header">` +
        `<span class="code-lang">${escapeHtml(safeLang)}</span>` +
        `<button type="button" class="copy-code-btn" data-copy-code="true" aria-label="Copy code block">Copy</button>` +
        `</div>` +
        `<pre><code class="language-${escapeHtml(safeLang)}">${escaped}</code></pre>` +
        `</div>`
      );
    },
    link({ href, title, tokens, text }: Tokens.Link): string {
      const inner = this.parser?.parseInline
        ? this.parser.parseInline(tokens)
        : escapeHtml(text || href || '');
      const safeHref = sanitizeDisplayUrl(href);
      if (!safeHref) {
        return inner;
      }
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
      return `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer"${titleAttr}>${inner}</a>`;
    },
  },
});

export function renderMarkdownHtml(markdown: string): string {
  try {
    const rawHtml = markdownEngine.parse(String(markdown || '')) as string;
    return DOMPurify.sanitize(rawHtml, {
      ADD_ATTR: ['target', 'rel', 'data-copy-code', 'aria-label', 'type'],
      ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
    });
  } catch {
    return `<p>${escapeHtml(String(markdown || ''))}</p>`;
  }
}

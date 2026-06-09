/**
 * Sehr simpler Markdown-to-HTML-Konverter für die Hilfeseite.
 *
 * Unterstützt:
 *   - Headers (# / ## / ###)
 *   - Listen (- item)
 *   - Bold (**text**)
 *   - Italic (*text*)
 *   - Inline-Code (`code`)
 *   - Code-Blocks (```)
 *   - Paragraph
 *
 * Bewusst KEIN dependency-haltiges Markdown-Lib. Wenn du ASP-Style mit
 * Tabellen oder Bilder brauchst, ist react-markdown der richtige Schritt.
 */

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderInline(text: string): string {
  let out = escapeHtml(text);
  // inline code first so we don't mangle markers inside
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  // bold
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  // italic
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  return out;
}

export function renderMarkdown(md: string): string {
  const lines = md.split("\n");
  const out: string[] = [];
  let i = 0;
  let inList = false;
  let inCode = false;
  let para: string[] = [];

  function flushPara() {
    if (para.length > 0) {
      out.push(`<p>${renderInline(para.join(" "))}</p>`);
      para = [];
    }
  }

  function flushList() {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  }

  while (i < lines.length) {
    const line = lines[i];

    if (inCode) {
      if (line.trim() === "```") {
        out.push("</code></pre>");
        inCode = false;
      } else {
        out.push(escapeHtml(line));
      }
      i++;
      continue;
    }

    // Code block start
    if (line.trim().startsWith("```")) {
      flushPara();
      flushList();
      out.push("<pre><code>");
      inCode = true;
      i++;
      continue;
    }

    // Headers
    const h = line.match(/^(#{1,3})\s+(.+)$/);
    if (h) {
      flushPara();
      flushList();
      const level = h[1].length;
      out.push(`<h${level}>${renderInline(h[2])}</h${level}>`);
      i++;
      continue;
    }

    // List items
    const li = line.match(/^[-*]\s+(.+)$/);
    if (li) {
      flushPara();
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${renderInline(li[1])}</li>`);
      i++;
      continue;
    }

    // Blank line: ends paragraph and list
    if (line.trim() === "") {
      flushPara();
      flushList();
      i++;
      continue;
    }

    // Otherwise: paragraph line
    flushList();
    para.push(line);
    i++;
  }

  flushPara();
  flushList();
  if (inCode) out.push("</code></pre>");

  return out.join("\n");
}

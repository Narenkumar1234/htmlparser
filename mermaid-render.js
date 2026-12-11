(function (globalScope) {
  const MAX_CACHE_ENTRIES = 100;
  const resultCache = new Map();
  let idCounter = 0;
  let initializedMermaid = null;

  const MERMAID_CSS = `
    .mermaid-diagram {
      display: flex;
      justify-content: center;
      overflow-x: auto;
      margin: 0 0 1.25rem 0;
    }

    .mermaid-diagram svg {
      max-width: 100%;
      height: auto;
      flex-shrink: 0;
    }

    .mermaid-error {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      text-align: left;
      border: 1.5px solid #ef4444;
      background-color: #fef2f2;
      border-radius: 8px;
      padding: 12px 16px;
      margin: 0 0 1.25rem 0;
    }

    .mermaid-error-title {
      font-weight: 700;
      color: #b91c1c;
      margin-bottom: 4px;
    }

    .mermaid-error-message {
      color: #7f1d1d;
      font-size: 0.9em;
      white-space: pre-wrap;
      margin-bottom: 10px;
    }

    .mermaid-error pre {
      margin: 0;
    }
  `;

  function hasMermaidBlock(html) {
    if (typeof html !== "string") {
      return false;
    }
    return /<code\b[^>]*class\s*=\s*["'][^"']*\blanguage-mermaid\b/i.test(html);
  }

  function formatErrorMessage(err) {
    const raw = err && err.message ? String(err.message) : String(err || "Unknown Mermaid error");
    const lines = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (lines.length === 0) {
      return "Invalid Mermaid diagram syntax.";
    }
    return lines.slice(0, 2).join("\n").slice(0, 300);
  }

  function cleanupMermaidLeftovers(uniqueId) {
    if (typeof document === "undefined" || !document.body) {
      return;
    }
    if (uniqueId) {
      const specific = document.getElementById(`d${uniqueId}`);
      if (specific) {
        specific.remove();
      }
      const specificSvg = document.getElementById(uniqueId);
      if (specificSvg && specificSvg.parentElement === document.body) {
        specificSvg.remove();
      }
    }
    const leftovers = document.body.querySelectorAll(
      '[id^="dmermaid"], body > svg[id^="mermaid"], body > div[id^="dmermaid"]'
    );
    for (const el of leftovers) {
      el.remove();
    }
  }

  function setCache(src, value) {
    if (resultCache.has(src)) {
      resultCache.delete(src);
    } else if (resultCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = resultCache.keys().next().value;
      resultCache.delete(oldestKey);
    }
    resultCache.set(src, value);
  }

  async function renderSource(src, loadMermaid) {
    const sourceText = typeof src === "string" ? src : "";
    if (resultCache.has(sourceText)) {
      return resultCache.get(sourceText);
    }

    const uniqueId = `mmd-${++idCounter}`;
    let outcome;

    try {
      const mermaidApi = await loadMermaid();
      if (!mermaidApi) {
        throw new Error("Mermaid library failed to load.");
      }

      if (initializedMermaid !== mermaidApi) {
        mermaidApi.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "default"
        });
        initializedMermaid = mermaidApi;
      }

      await mermaidApi.parse(sourceText, { suppressErrors: false });
      const rendered = await mermaidApi.render(uniqueId, sourceText);
      const svg = typeof rendered === "string"
        ? rendered
        : (rendered && typeof rendered.svg === "string" ? rendered.svg : "");

      if (!svg) {
        throw new Error("Mermaid returned empty SVG output.");
      }

      outcome = { svg };
    } catch (err) {
      outcome = {
        error: formatErrorMessage(err),
        source: sourceText
      };
    } finally {
      cleanupMermaidLeftovers(uniqueId);
    }

    setCache(sourceText, outcome);
    return outcome;
  }

  function createErrorElement(doc, errorMessage, sourceText) {
    const wrapper = doc.createElement("div");
    wrapper.className = "mermaid-diagram mermaid-error";

    const titleEl = doc.createElement("div");
    titleEl.className = "mermaid-error-title";
    titleEl.textContent = "Mermaid diagram error";

    const msgEl = doc.createElement("div");
    msgEl.className = "mermaid-error-message";
    msgEl.textContent = errorMessage;

    const preEl = doc.createElement("pre");
    const codeEl = doc.createElement("code");
    codeEl.textContent = sourceText;
    preEl.appendChild(codeEl);

    wrapper.appendChild(titleEl);
    wrapper.appendChild(msgEl);
    wrapper.appendChild(preEl);
    return wrapper;
  }

  async function renderMermaidInHtml(html, loadMermaid) {
    if (!hasMermaidBlock(html)) {
      return html;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const codeBlocks = Array.from(doc.querySelectorAll("pre > code.language-mermaid"));

    if (codeBlocks.length === 0) {
      return html;
    }

    for (const codeEl of codeBlocks) {
      const preEl = codeEl.parentElement;
      if (!preEl) {
        continue;
      }
      const sourceText = codeEl.textContent || "";
      const result = await renderSource(sourceText, loadMermaid);

      if (result.svg) {
        const container = doc.createElement("div");
        container.className = "mermaid-diagram";
        container.innerHTML = result.svg;
        preEl.replaceWith(container);
      } else {
        const errorEl = createErrorElement(doc, result.error, result.source);
        preEl.replaceWith(errorEl);
      }
    }

    const isFullDoc = /^\s*(?:<!doctype\b|<html\b)/i.test(html);
    return isFullDoc
      ? `<!doctype html>\n${doc.documentElement.outerHTML}`
      : doc.body.innerHTML;
  }

  globalScope.MermaidRender = {
    css: MERMAID_CSS,
    hasMermaidBlock,
    renderSource,
    renderMermaidInHtml
  };
})(typeof globalThis !== "undefined" ? globalThis : window);

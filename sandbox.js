const runtimeFrame = document.getElementById("runtimeFrame");
const urlParams = new URLSearchParams(window.location.search);
const sessionToken = urlParams.get("token") || "";
let latestHtml = "";
let renderSeq = 0;
let mermaidLoadPromise = null;

function loadMermaid() {
  if (globalThis.mermaid) {
    return Promise.resolve(globalThis.mermaid);
  }
  if (mermaidLoadPromise) {
    return mermaidLoadPromise;
  }
  mermaidLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "mermaid.min.js";
    script.onload = () => {
      if (globalThis.mermaid) {
        resolve(globalThis.mermaid);
      } else {
        mermaidLoadPromise = null;
        reject(new Error("Mermaid global not found after script load."));
      }
    };
    script.onerror = () => {
      mermaidLoadPromise = null;
      reject(new Error("Failed to load mermaid.min.js."));
    };
    document.head.appendChild(script);
  });
  return mermaidLoadPromise;
}

function renderToFrame() {
  runtimeFrame.srcdoc = latestHtml;
}

window.addEventListener("message", async (event) => {
  if (event.source !== window.parent) {
    return;
  }
  if (!event.data) {
    return;
  }
  if (!sessionToken || event.data.token !== sessionToken) {
    return;
  }

  if (event.data.type === "render-html") {
    const seq = ++renderSeq;
    const rawHtml = typeof event.data.html === "string" ? event.data.html : "";
    const isMarkdown = event.data.markdown === true;

    if (
      isMarkdown &&
      typeof MermaidRender !== "undefined" &&
      MermaidRender.hasMermaidBlock(rawHtml)
    ) {
      let renderedHtml = rawHtml;
      try {
        renderedHtml = await MermaidRender.renderMermaidInHtml(rawHtml, loadMermaid);
      } catch (err) {
        renderedHtml = rawHtml;
      }
      if (seq !== renderSeq) {
        return;
      }
      latestHtml = renderedHtml;
      renderToFrame();
    } else {
      latestHtml = rawHtml;
      renderToFrame();
    }
  } else if (event.data.type === "scroll-to-percent") {
    if (runtimeFrame && runtimeFrame.contentWindow) {
      runtimeFrame.contentWindow.postMessage(
        { type: "scroll-to-percent", percent: event.data.percent },
        "*"
      );
    }
  }
});

window.parent.postMessage({ type: "sandbox-ready", token: sessionToken }, "*");

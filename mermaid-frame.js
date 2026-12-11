(function () {
  const urlParams = new URLSearchParams(window.location.search);
  const frameToken = urlParams.get("token") || "";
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

  window.addEventListener("message", async (event) => {
    if (!event.source || !event.data || event.data.type !== "render-mermaid") {
      return;
    }
    if (frameToken && event.data.token !== frameToken) {
      return;
    }
    if (!Array.isArray(event.data.sources) || typeof event.data.token !== "string") {
      return;
    }

    const results = [];
    for (const src of event.data.sources) {
      const res = await MermaidRender.renderSource(src, loadMermaid);
      results.push(res);
    }

    event.source.postMessage(
      {
        type: "mermaid-result",
        token: event.data.token,
        results
      },
      "*"
    );
  });

  if (frameToken && window.parent) {
    window.parent.postMessage(
      { type: "mermaid-frame-ready", token: frameToken },
      "*"
    );
  }
})();

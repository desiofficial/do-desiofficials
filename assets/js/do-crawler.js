/* DO CRAWLER — discovery results from the configured search provider. */
(() => {
  "use strict";
  const root = document.getElementById("do-crawler");
  if (!root) return;
  const grid = root.querySelector("[data-crawler-results]");
  const state = root.querySelector("[data-crawler-state]");
  const refresh = root.querySelector("[data-crawler-refresh]");
  let loading = false;

  function card(item) {
    const article = document.createElement("article");
    article.className = "do-crawler-card";
    const source = document.createElement("small");
    source.textContent = item.displayLink || "DISCOVERED SOURCE";
    const link = document.createElement("a");
    link.href = item.link;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = item.title || "Open discovery";
    const summary = document.createElement("p");
    summary.textContent = item.snippet || "Open the source to explore more.";
    article.append(source, link, summary);
    return article;
  }

  async function discover() {
    if (loading) return;
    loading = true;
    refresh.disabled = true;
    state.textContent = "SEARCHING THE OPEN WEB";
    grid.replaceChildren();
    const loadingNote = document.createElement("div");
    loadingNote.className = "do-crawler-empty";
    loadingNote.textContent = "DO is scanning fashion discovery results. Sources open on their original websites.";
    grid.append(loadingNote);
    try {
      const response = await fetch("/api/discovery", {
        headers: { Accept: "application/json" },
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Discovery is not configured yet.");
      const items = Array.isArray(data.items) ? data.items : [];
      grid.replaceChildren();
      if (!items.length) {
        const empty = document.createElement("div");
        empty.className = "do-crawler-empty";
        empty.textContent = "No discovery results were returned. Try again later.";
        grid.append(empty);
      } else {
        items.forEach(item => {
          try {
            const url = new URL(item.link);
            if (url.protocol === "https:") grid.append(card(item));
          } catch {}
        });
      }
      state.textContent = items.length ? "DISCOVERY NETWORK · " + items.length + " SOURCES" : "NO SOURCES FOUND";
    } catch (error) {
      grid.replaceChildren();
      const empty = document.createElement("div");
      empty.className = "do-crawler-empty";
      empty.textContent = error.message === "Failed to fetch"
        ? "The discovery network is temporarily unavailable."
        : error.message;
      grid.append(empty);
      state.textContent = "DISCOVERY CONNECTION PENDING";
    } finally {
      loading = false;
      refresh.disabled = false;
    }
  }

  refresh.addEventListener("click", discover);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        discover();
      }
    }, { rootMargin: "160px" });
    observer.observe(root);
  } else {
    discover();
  }
})();

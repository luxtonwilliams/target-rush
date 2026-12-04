(() => {
  const names = {
    "Target Rush": "Target Blitz",
    "Bike Rush": "Ramp Riders",
    "Basketball Rush": "Hoop Havoc",
    "Castle Rush": "Castle Siege",
    "Fishing Rush": "Fishing Cove",
    "Mining Rush": "Deep Mine",
    "Space Rush": "Space Squadron",
    "Golf Rush": "Mini Golf Tour",
    "Crab Rush": "Crab Coast",
    "Zombie Rush": "Zombie Outpost"
  };

  const lookup = Object.fromEntries(
    Object.entries(names).map(([old, name]) =>
      [old.toLowerCase(), name])
  );

  const pattern = new RegExp(
    "\\b(" + Object.keys(names).join("|") + ")\\b", "gi"
  );

  function rename(text) {
    return text.replace(pattern, old => {
      const name = lookup[old.toLowerCase()];
      return old === old.toUpperCase()
        ? name.toUpperCase()
        : name;
    });
  }

  function textNode(node) {
    if (node.parentElement?.closest(
      "script, style, textarea, code, pre"
    )) return;

    const next = rename(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
  }

  function update(root) {
    if (root.nodeType === 3) return textNode(root);
    if (root.nodeType !== 1) return;

    const walker = document.createTreeWalker(
      root, NodeFilter.SHOW_TEXT
    );

    while (walker.nextNode()) {
      textNode(walker.currentNode);
    }

    for (const el of [
      root, ...root.querySelectorAll("[aria-label], [title]")
    ]) {
      for (const attr of ["aria-label", "title"]) {
        if (!el.hasAttribute(attr)) continue;
        const old = el.getAttribute(attr);
        const next = rename(old);
        if (next !== old) el.setAttribute(attr, next);
      }
    }
  }

  function start() {
    const title = document.querySelector("h1 > span");

    const secondWords = {
      "target-rush": "BLITZ",
      "space-rush": "SQUADRON",
      "zombie-rush": "OUTPOST"
    };

    const id = location.pathname
      .match(/\/games\/([^/]+)/)?.[1];

    if (title?.textContent.trim() === "RUSH" &&
        secondWords[id]) {
      title.textContent = secondWords[id];
    }

    document.title = rename(document.title);
    update(document.body);

    document.querySelectorAll(".game-card").forEach(card => {
      const name = card.querySelector("h3")?.textContent || "";
      card.dataset.search =
        (card.dataset.search || "") + " " + name;
    });

    new MutationObserver(changes => {
      for (const change of changes) {
        if (change.type === "characterData") {
          textNode(change.target);
        } else {
          change.addedNodes.forEach(update);
        }
      }
    }).observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start,
      {once: true});
  } else {
    start();
  }
})();

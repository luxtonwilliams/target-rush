/* LUXTON ARCADE — NOTIFICATIONS V1 */
(() => {
  "use strict";

  const API = "https://luxarcade.pythonanywhere.com";
  const KEY = "luxton_arcade_online_player_v1";

  async function request(path, auth, body) {
    const options = {
      headers: { Authorization: auth },
      credentials: "omit",
      cache: "no-store"
    };

    if (body !== undefined) {
      options.method = "POST";
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }

    const r = await fetch(API + path, options);
    const data = await r.json();

    if (!r.ok) {
      throw Error(data.error || "Connection failed");
    }

    return data;
  }

  // ADMIN NOTIFICATION CENTER

  window.lxRenderNotifications = function(view) {
    view.innerHTML = `
      <section class="panel" id="lx-notice-admin">
        <h2>🔔 Send a Notification</h2>

        <p>Server admin password</p>
        <input class="input" id="ntPass"
          type="password" autocomplete="current-password">

        <button class="btn" id="ntConnect">
          Connect to database
        </button>

        <p>Recipient</p>
        <select class="input" id="ntPlayer"></select>

        <p>Notification type</p>
        <select class="input" id="ntKind">
          <option value="rank">👑 #1 Player</option>
          <option value="achievement">🏆 Achievement</option>
          <option value="reward">🎁 Reward</option>
          <option value="game">🎮 Game announcement</option>
          <option value="seasonal">🎄 Seasonal update</option>
          <option value="general">📢 General message</option>
        </select>

        <p>Message</p>
        <textarea class="input" id="ntMessage"
          maxlength="300" rows="4"
          placeholder="Enter your announcement"></textarea>

        <p id="ntHint"></p>

        <button class="btn" id="ntSend" disabled>
          🔔 SEND NOTIFICATION
        </button>

        <p id="ntStatus" role="status">Not connected.</p>
      </section>

      <section class="panel">
        <h2>📬 Notification History</h2>
        <button class="btn alt" id="ntRefresh" disabled>
          ↻ Refresh status
        </button>
        <div id="ntHistory"></div>
      </section>
    `;

    const $ = id => view.querySelector("#" + id);
    const panel = $("lx-notice-admin");
    let auth = "";

    const active = () =>
      panel.isConnected &&
      !document.getElementById("app").hidden;

    function updateType() {
      const rank = $("ntKind").value === "rank";

      $("ntMessage").disabled = rank;
      $("ntHint").textContent = rank
        ? "The server verifies that this player is #1 by recorded playtime."
        : "Use a friendly message. Do not include personal information.";
    }

    $("ntKind").onchange = updateType;
    updateType();

    async function history() {
      if (!auth || !active()) return;

      const data = await request(
        "/admin/notifications", auth
      );

      if (!active()) return;

      const box = $("ntHistory");
      box.replaceChildren();

      for (const n of data.notifications) {
        const row = document.createElement("p");
        row.style.cssText =
          "padding:12px;border-bottom:1px solid #456785";

        row.textContent =
          (n.seen ? "✅ READ" : "📩 UNREAD") +
          " · " + n.username +
          " · " + n.title +
          " · " + n.message +
          " · " + n.created_at + " UTC";

        box.append(row);
      }

      if (!data.notifications.length) {
        box.textContent = "No notifications sent yet.";
      }
    }

    $("ntConnect").onclick = async () => {
      $("ntConnect").disabled = true;
      $("ntSend").disabled = true;
      $("ntRefresh").disabled = true;

      try {
        auth = "Basic " + btoa(String.fromCharCode(
          ...new TextEncoder().encode(
            "admin:" + $("ntPass").value
          )
        ));

        $("ntPass").value = "";

        const data = await request("/admin/users", auth);

        if (!active()) return;

        const select = $("ntPlayer");
        select.replaceChildren();

        select.append(new Option("Everyone", "*"));

        for (const p of data.players) {
          select.append(new Option(p.username, p.username));
        }

        if (select.options.length > 1) {
          select.selectedIndex = 1;
        }

        $("ntStatus").textContent = "Connected!";
        $("ntSend").disabled = false;
        $("ntRefresh").disabled = false;

        await history();

      } catch (err) {
        auth = "";

        if (active()) {
          $("ntStatus").textContent = err.message;
          $("ntSend").disabled = true;
          $("ntRefresh").disabled = true;
        }
      } finally {
        if (active()) $("ntConnect").disabled = false;
      }
    };

    $("ntSend").onclick = async () => {
      if (!auth || !active()) return;

      const payload = {
        username: $("ntPlayer").value,
        kind: $("ntKind").value,
        message: $("ntMessage").value.trim()
      };

      if (payload.username === "*" &&
          payload.kind === "rank") {
        $("ntStatus").textContent =
          "Choose an individual player for a #1 notice.";
        return;
      }

      if (payload.username === "*" &&
          !confirm("Send this notification to everyone?")) {
        return;
      }

      $("ntSend").disabled = true;

      try {
        const result = await request(
          "/admin/notifications", auth, payload
        );

        if (!active()) return;

        $("ntStatus").textContent =
          "✅ Sent to " + result.sent + " player(s)!";

        $("ntMessage").value = "";

        try {
          await history();
        } catch {
          if (active()) {
            $("ntStatus").textContent +=
              " History refresh failed.";
          }
        }

      } catch (err) {
        if (active()) {
          $("ntStatus").textContent = err.message;
        }
      } finally {
        if (active()) $("ntSend").disabled = false;
      }
    };

    $("ntRefresh").onclick = () => {
      history().catch(err => {
        if (active()) $("ntStatus").textContent = err.message;
      });
    };

    const observer = new MutationObserver(() => {
      if (!active()) {
        auth = "";
        observer.disconnect();
      }
    });

    observer.observe(view, {childList: true});
    observer.observe(document.getElementById("app"), {
      attributes: true,
      attributeFilter: ["hidden"]
    });
  };

  // PLAYER INBOX V2

  if (document.getElementById("app") &&
      document.getElementById("view")) return;

  if (document.getElementById("lx-inbox-btn")) return;

  function player() {
    try {
      const p = JSON.parse(localStorage.getItem(KEY));
      return p && /^[A-Za-z0-9_-]{43}$/.test(p.token)
        ? p : null;
    } catch {
      return null;
    }
  }

  const css = document.createElement("style");

  css.textContent = `
    #lx-inbox-btn {
      min-height:56px;
      padding:12px 20px;
      border:2px solid #91edff;
      border-radius:12px;
      background:#193e5a;
      color:white;
      font:800 16px system-ui;
      cursor:pointer;
      margin:8px;
    }

    #lx-inbox-btn.lx-new-mail {
      background:#ffe29a;
      color:#192c42;
      border-color:#ffe29a;
    }

    #lx-inbox {
      width:min(650px,92vw);
      max-height:85vh;
      padding:22px;
      border:2px solid #91edff;
      border-radius:20px;
      background:#10263e;
      color:white;
      font:16px system-ui;
      box-sizing:border-box;
      overflow:auto;
    }

    #lx-inbox::backdrop {
      background:#000a;
    }

    #lx-inbox h2 {
      margin:0 0 14px;
      color:#91edff;
    }

    #lx-inbox button {
      min-height:56px;
      border:1px solid #91edff;
      background:#21496f;
      color:white;
      border-radius:10px;
      padding:12px 18px;
      font:800 16px system-ui;
      cursor:pointer;
    }

    #lx-inbox button:focus-visible {
      outline:4px solid #ffe082;
      outline-offset:3px;
    }

    #lx-inbox button:disabled {
      opacity:.6;
      cursor:default;
    }

    #lx-inbox button[aria-pressed="true"] {
      background:#91edff;
      color:#10263e;
    }

    .lx-inbox-toolbar {
      display:flex;
      flex-wrap:wrap;
      gap:12px;
      margin-bottom:18px;
    }

    .lx-mail {
      padding:20px;
      margin:12px 0;
      border:1px solid #527e9d;
      border-radius:14px;
      background:#1b3955;
      overflow-wrap:anywhere;
    }

    .lx-mail.unread {
      border:2px solid #ffe29a;
    }

    .lx-mail h3 {
      color:#ffe29a;
      margin:0 0 10px;
    }

    .lx-mail small {
      color:#c3d9eb;
    }

    .lx-mail button {
      width:100%;
      margin-top:12px;
    }

    #lx-inbox-close,
    #lx-inbox-more {
      width:100%;
      margin-top:12px;
    }
  `;

  document.head.append(css);

  // INBOX BUTTON

  const inbox = document.createElement("button");
  inbox.id = "lx-inbox-btn";
  inbox.type = "button";
  inbox.textContent = "📬 My Inbox";
  inbox.setAttribute("aria-haspopup", "dialog");

  const gaze = document.getElementById("lx-gaze-toggle");

  if (gaze) {
    gaze.after(inbox);
  } else {
    document.body.prepend(inbox);
  }

  // INBOX WINDOW

  const dialog = document.createElement("dialog");
  dialog.id = "lx-inbox";
  dialog.setAttribute("aria-labelledby", "lx-inbox-title");

  dialog.innerHTML = `
    <h2 id="lx-inbox-title">📬 My Inbox</h2>

    <p id="lx-inbox-status" role="status">
      Your personal messages
    </p>

    <div class="lx-inbox-toolbar">
      <button id="lx-mail-all"
        aria-pressed="true">All messages</button>

      <button id="lx-mail-unread"
        aria-pressed="false">Unread</button>

      <button id="lx-mail-refresh">↻ Refresh</button>
    </div>

    <div id="lx-mail-list"></div>

    <button id="lx-inbox-more" hidden>
      Load older messages
    </button>

    <button id="lx-inbox-close">
      ✕ Close Inbox
    </button>
  `;

  document.body.append(dialog);

  const $ = id => dialog.querySelector("#" + id);

  let unreadOnly = false;
  let loading = false;
  let cursor = null;

  function updateBadge(count) {
    count = Number(count) || 0;

    inbox.textContent = count
      ? "📬 My Inbox (" + count + " new)"
      : "📬 My Inbox";

    inbox.classList.toggle("lx-new-mail", count > 0);
  }

  // CHECK FOR NEW MESSAGES

  async function checkInbox() {
    if (document.hidden) return;

    const p = player();

    if (!p) {
      updateBadge(0);
      return;
    }

    try {
      const data = await request(
        "/public/notifications?inbox=1&count=1",
        "Bearer " + p.token
      );

      if (player()?.token === p.token) {
        updateBadge(data.unread);
      }

    } catch {
      // Try again on the next refresh.
    }
  }

  // DISPLAY A MESSAGE

  function showMessage(n, token) {
    const card = document.createElement("article");
    card.className = "lx-mail";

    if (!n.seen) card.classList.add("unread");

    const title = document.createElement("h3");
    title.textContent = n.title;

    const date = document.createElement("small");
    date.textContent = n.created_at + " UTC";

    const message = document.createElement("p");
    message.textContent = n.message;

    const read = document.createElement("button");
    read.type = "button";

    read.textContent = n.seen
      ? "✓ Read"
      : "Mark as read";

    read.disabled = Boolean(n.seen);

    read.onclick = async () => {
      if (player()?.token !== token) return;

      read.disabled = true;

      try {
        await request(
          "/public/notifications",
          "Bearer " + token,
          {id:n.id}
        );

        card.classList.remove("unread");
        read.textContent = "✓ Read";

        await checkInbox();

      } catch {
        read.disabled = false;
        read.textContent = "Try again";
      }
    };

    card.append(title, date, message, read);

    $("lx-mail-list").append(card);
  }

  // LOAD MESSAGE HISTORY

  async function loadInbox(older = false) {
    if (loading) return;

    const p = player();

    if (!older) {
      cursor = null;
      $("lx-mail-list").replaceChildren();
    }

    if (!p) {
      $("lx-inbox-status").textContent =
        "Choose a username by playing a game first.";
      $("lx-inbox-more").hidden = true;
      return;
    }

    loading = true;

    $("lx-inbox-status").textContent =
      "Loading your messages...";

    $("lx-mail-all").disabled = true;
    $("lx-mail-unread").disabled = true;
    $("lx-mail-refresh").disabled = true;
    $("lx-inbox-more").disabled = true;

    try {
      let url = "/public/notifications?inbox=1";

      if (unreadOnly) url += "&unread=1";

      if (older && cursor !== null) {
        url += "&before=" + cursor;
      }

      const data = await request(
        url,
        "Bearer " + p.token
      );

      if (player()?.token !== p.token) return;

      updateBadge(data.unread);

      $("lx-inbox-status").textContent =
        p.username + " · " +
        data.unread + " unread message(s)";

      for (const n of data.notifications) {
        showMessage(n, p.token);
        cursor = n.id;
      }

      $("lx-inbox-more").hidden = !data.has_more;

      if (!older && !data.notifications.length) {
        $("lx-mail-list").textContent = unreadOnly
          ? "You're all caught up!"
          : "Your inbox is empty.";
      }

    } catch {
      $("lx-inbox-status").textContent =
        "Could not load your inbox. Press Refresh.";
    } finally {
      loading = false;

      $("lx-mail-all").disabled = false;
      $("lx-mail-unread").disabled = false;
      $("lx-mail-refresh").disabled = false;
      $("lx-inbox-more").disabled = false;
    }
  }

  function setFilter(value) {
    if (loading) return;

    unreadOnly = value;

    $("lx-mail-all").setAttribute(
      "aria-pressed", String(!value)
    );

    $("lx-mail-unread").setAttribute(
      "aria-pressed", String(value)
    );

    loadInbox();
  }

  inbox.onclick = () => {
    if (!dialog.open) dialog.showModal();
    loadInbox();
  };

  $("lx-mail-all").onclick = () => setFilter(false);
  $("lx-mail-unread").onclick = () => setFilter(true);
  $("lx-mail-refresh").onclick = () => loadInbox();
  $("lx-inbox-more").onclick = () => loadInbox(true);
  $("lx-inbox-close").onclick = () => dialog.close();

  dialog.addEventListener("close", () => {
    $("lx-mail-list").replaceChildren();
    checkInbox();
  });

  setInterval(checkInbox, 30000);

  window.addEventListener("focus", checkInbox);

  document.addEventListener(
    "luxton:username-saved", checkInbox
  );

  checkInbox();
})();

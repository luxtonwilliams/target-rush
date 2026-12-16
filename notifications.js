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

  // PLAYER NOTIFICATIONS

  if (document.getElementById("app") &&
      document.getElementById("view")) return;

  let busy = false;

  function player() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "null");
    } catch {
      return null;
    }
  }

  async function poll() {
    if (busy || document.hidden ||
        document.fullscreenElement ||
        document.getElementById("lxa-play-shell") ||
        document.getElementById("lx-identity-modal") ||
        document.getElementById("lx-player-notification")) return;

    const p = player();

    if (!p || !/^[A-Za-z0-9_-]{43}$/.test(p.token)) return;

    busy = true;

    try {
      const auth = "Bearer " + p.token;
      const data = await request("/public/notifications", auth);
      const n = data.notifications[0];

      if (!n || document.hidden ||
          document.fullscreenElement ||
          document.getElementById("lxa-play-shell") ||
          document.getElementById("lx-identity-modal")) return;

      const notice = document.createElement("aside");
      notice.id = "lx-player-notification";
      notice.setAttribute("role", "region");
      notice.setAttribute("aria-label", "Arcade notification");
      notice.setAttribute("aria-live", "polite");

      notice.style.cssText = `
        position:fixed;
        bottom:16px;
        left:16px;
        width:min(340px,calc(100% - 32px));
        max-height:70vh;
        overflow:auto;
        padding:20px;
        border:2px solid #ffe09b;
        border-radius:18px;
        color:white;
        background:#142e4b;
        box-shadow:0 8px 40px #0008;
        z-index:2147482900;
        font:16px system-ui;
        text-align:center;
        box-sizing:border-box;
      `;

      const title = document.createElement("h2");
      title.textContent = n.title;
      title.style.cssText = "color:#ffe09b;margin:0 0 12px";

      const message = document.createElement("p");
      message.textContent = n.message;

      const okay = document.createElement("button");
      okay.type = "button";
      okay.textContent = "✓ GOT IT!";
      okay.style.cssText = `
        width:100%;
        min-height:56px;
        padding:12px;
        border:0;
        border-radius:10px;
        background:#83ebcc;
        color:#12354b;
        font:900 16px system-ui;
        cursor:pointer;
      `;

      okay.onclick = async () => {
        okay.disabled = true;

        try {
          await request("/public/notifications", auth, {
            id: n.id
          });

          notice.remove();
          poll();

        } catch {
          okay.disabled = false;
          okay.textContent = "TRY AGAIN";
        }
      };

      notice.append(title, message, okay);
      document.body.append(notice);

    } catch {
      // Retry during the next notification check.
    } finally {
      busy = false;
    }
  }

  setInterval(poll, 30000);
  window.addEventListener("focus", poll);
  document.addEventListener("luxton:username-saved", poll);
  document.addEventListener("fullscreenchange", poll);
  poll();
})();

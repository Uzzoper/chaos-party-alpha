// Script local, sem terceiros nem analytics.
// Detecta sistema, destaca download e mostra tutorial de instalação adequado.
(function () {
  var DOWNLOADS = {
    android: { label: "Baixar para Android", href: "https://github.com/Uzzoper/chaos-party-alpha/releases/latest/download/chaos-party.apk" },
    windows: { label: "Baixar para Windows", href: "https://github.com/Uzzoper/chaos-party-alpha/releases/latest/download/chaos-party-windows-x86_64.zip" },
    linux: { label: "Baixar para Linux", href: "https://github.com/Uzzoper/chaos-party-alpha/releases/latest/download/chaos-party-linux-x86_64.zip" }
  };

  function detectPlatform() {
    var ua = navigator.userAgent || "";
    if (/Android/i.test(ua)) return "android";
    if (/iPhone|iPad|iPod/i.test(ua)) return "android"; // sem build iOS: oferece Android/web
    if (/Win/i.test(ua)) return "windows";
    if (/Linux/i.test(ua)) return "linux";
    if (/Mac/i.test(ua)) return "windows"; // sem build mac: sugestão neutra
    return "android";
  }

  function platformLabel(platform) {
    if (platform === "windows") return "Windows";
    if (platform === "linux") return "Linux";
    return "Android";
  }

  function applyPlatform(platform) {
    var target = DOWNLOADS[platform] || DOWNLOADS.android;
    document.querySelectorAll("[data-download-picker]").forEach(function (picker) {
      var primary = picker.querySelector("[data-primary-download]");
      var toggle = picker.querySelector("[data-platform-toggle]");
      var menu = picker.querySelector("[data-platform-menu]");
      if (primary) {
        primary.textContent = target.label;
        primary.href = target.href;
        primary.setAttribute("data-platform-download", platform);
      }
      if (menu) {
        menu.hidden = true;
        menu.querySelectorAll("[data-platform-download]").forEach(function (opt) {
          var isCurrent = opt.getAttribute("data-platform-download") === platform;
          opt.classList.toggle("is-current", isCurrent);
        });
      }
      if (toggle) {
        toggle.setAttribute("aria-expanded", "false");
        toggle.onclick = function () {
          var open = menu && menu.hidden;
          if (menu) menu.hidden = !open;
          toggle.setAttribute("aria-expanded", open ? "true" : "false");
        };
      }
    });

    // fecha ao clicar fora
    document.addEventListener("click", function (e) {
      document.querySelectorAll("[data-download-picker]").forEach(function (picker) {
        var toggle = picker.querySelector("[data-platform-toggle]");
        var menu = picker.querySelector("[data-platform-menu]");
        if (!menu || menu.hidden) return;
        if (picker.contains(e.target)) return;
        menu.hidden = true;
        if (toggle) toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  function applyInstall(platform) {
    var blocks = document.querySelectorAll("[data-install-platform]");
    if (!blocks.length) return;
    var found = false;
    blocks.forEach(function (block) {
      var match = block.getAttribute("data-install-platform") === platform;
      block.style.display = match ? "" : "none";
      if (match) found = true;
    });
    if (!found) {
      blocks.forEach(function (block) { block.style.display = ""; });
    }
    var label = document.getElementById("install-platform-label");
    if (label) label.textContent = platformLabel(platform);

    var switches = document.querySelectorAll("[data-install-switch]");
    switches.forEach(function (btn) {
      var active = btn.getAttribute("data-install-switch") === platform;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function updateMeta() {
    var meta = document.getElementById("download-meta");
    if (!meta || !window.fetch) return;
    var repo = meta.dataset.repo;
    var assetName = meta.dataset.asset;
    if (!repo || !assetName) return;
    fetch("https://api.github.com/repos/" + repo + "/releases/latest", { headers: { Accept: "application/vnd.github+json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data) return;
        var asset = null;
        (data.assets || []).forEach(function (a) { if (a.name === assetName) asset = a; });
        var tag = String(data.tag_name || "").replace(/^v/, "");
        var parts = ["Alpha"];
        if (tag) parts.push(tag.replace(/-alpha$/, ""));
        parts.push("Android · Windows · Linux");
        if (asset && asset.size) parts.push("APK " + (asset.size / 1048576).toFixed(1) + " MB");
        meta.textContent = parts.join(" · ");
      })
      .catch(function () { /* mantém o fallback estático */ });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    document.querySelectorAll("[data-download-picker]").forEach(function (picker) {
      var menu = picker.querySelector("[data-platform-menu]");
      var toggle = picker.querySelector("[data-platform-toggle]");
      if (!menu || menu.hidden || !toggle) return;
      menu.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      toggle.focus();
    });
  });

  var platform = detectPlatform();
  applyPlatform(platform);
  applyInstall(platform);

  document.querySelectorAll("[data-install-switch]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyInstall(btn.getAttribute("data-install-switch"));
    });
  });

  updateMeta();
})();

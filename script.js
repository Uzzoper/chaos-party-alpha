// Script local, sem terceiros nem analytics.
// Preenche versão/tamanho do APK e destaca o download do sistema da pessoa.
(function () {
  function detectPlatform() {
    var ua = navigator.userAgent || "";
    if (/Android/i.test(ua)) return "android";
    if (/iPhone|iPad|iPod/i.test(ua)) return "android"; // sem build iOS: oferece Android/web
    if (/Win/i.test(ua)) return "windows";
    if (/Linux/i.test(ua)) return "linux";
    if (/Mac/i.test(ua)) return "windows"; // sem build mac: sugestão neutra via Windows/PC
    return "android";
  }

  function platformLabel(platform) {
    if (platform === "windows") return "Windows";
    if (platform === "linux") return "Linux";
    return "Android";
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

  function applyPlatform(platform) {
    var groups = document.querySelectorAll("[data-download-group]");
    groups.forEach(function (group) {
      var links = Array.prototype.slice.call(group.querySelectorAll("[data-platform-download]"));
      if (!links.length) return;
      var primary = null;
      links.forEach(function (link) {
        var match = link.getAttribute("data-platform-download") === platform;
        link.classList.toggle("cta-secondary", !match);
        if (match && !primary) primary = link;
      });
      if (primary) {
        group.insertBefore(primary, group.firstChild);
      }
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

// Script local, sem terceiros nem analytics.
// Detecta sistema e destaca o download/tuto do sistema da pessoa.
(function () {
  function detectPlatform() {
    var ua = navigator.userAgent || "";
    if (/Android/i.test(ua)) return "android";
    if (/iPhone|iPad|iPod/i.test(ua)) return "android";
    if (/Win/i.test(ua)) return "windows";
    if (/Linux/i.test(ua)) return "linux";
    return "android";
  }

  function applyDownloads(platform) {
    document.querySelectorAll("[data-download-group]").forEach(function (group) {
      var links = Array.prototype.slice.call(group.querySelectorAll("[data-platform-download]"));
      links.forEach(function (link) {
        var match = link.getAttribute("data-platform-download") === platform;
        link.classList.toggle("is-hidden-platform", !match);
        link.classList.toggle("cta-secondary", !match);
        link.classList.toggle("cta", true);
      });
      // garante o do sistema como principal visual
      links.forEach(function (link) {
        var match = link.getAttribute("data-platform-download") === platform;
        if (match) { link.classList.remove("cta-secondary"); }
      });
      var toggle = group.nextElementSibling;
      if (toggle && toggle.hasAttribute("data-other-systems-toggle")) {
        toggle.hidden = false;
        toggle.setAttribute("aria-expanded", "false");
        toggle.textContent = "Outro sistema ▾";
        toggle.onclick = function () {
          var expanded = toggle.getAttribute("aria-expanded") === "true";
          toggle.setAttribute("aria-expanded", expanded ? "false" : "true");
          toggle.textContent = expanded ? "Outro sistema ▾" : "Mostrar só o meu sistema ▴";
          links.forEach(function (link) {
            var match = link.getAttribute("data-platform-download") === platform;
            if (!match) link.classList.toggle("is-hidden-platform", expanded);
          });
        };
      }
    });
  }

  var meta = document.getElementById("download-meta");
  if (meta && window.fetch) {
    var repo = meta.dataset.repo;
    var assetName = meta.dataset.asset;
    if (repo && assetName) {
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
  }

  applyDownloads(detectPlatform());
})();

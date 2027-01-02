// Script local: UI da LP (plataforma/download/novidades) + eventos anônimos no Vercel Web Analytics.
// Sem cookies de rastreamento; métricas agregadas.
(function () {
  function detectPlatform() {
    var ua = navigator.userAgent || "";
    var isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (/Android/i.test(ua)) return "android";
    if (isIOS) return "ios";
    if (/Win/i.test(ua)) return "windows";
    if (/Linux/i.test(ua)) return "linux";
    return "desktop";
  }

  function applyPlatformClasses(platform) {
    var root = document.documentElement;
    root.classList.add("platform-" + platform);
    var browserFirst = platform === "ios" || platform === "windows" || platform === "linux" || platform === "desktop";
    root.classList.add(browserFirst ? "is-browser-first" : "is-download-first");
  }

  function applyDownloads(platform) {
    document.querySelectorAll("[data-download-group]").forEach(function (group) {
      var links = Array.prototype.slice.call(group.querySelectorAll("[data-platform-download]"));
      var hasMatch = false;
      links.forEach(function (link) {
        var match = link.getAttribute("data-platform-download") === platform;
        if (match) hasMatch = true;
        link.classList.toggle("is-hidden-platform", !match);
        link.classList.toggle("cta-secondary", !match);
        link.classList.toggle("cta", true);
      });
      // Sem match (ex.: iOS): esconde downloads por padrão; "Outro sistema" revela.
      // Desktop desconhecido: mostra todos como secundários.
      if (!hasMatch && platform !== "ios") {
        links.forEach(function (link) { link.classList.remove("is-hidden-platform"); });
      }
      var label = group.previousElementSibling;
      var hasDownloadLabel = !!(label && label.classList && label.classList.contains("hero-download-label"));
      if (hasDownloadLabel) {
        label.classList.toggle("is-hidden-platform", !hasMatch && platform === "ios");
      }
      // garante o do sistema como principal visual
      links.forEach(function (link) {
        var match = link.getAttribute("data-platform-download") === platform;
        if (match) { link.classList.remove("cta-secondary"); }
      });
      var toggle = group.nextElementSibling;
      if (toggle && toggle.hasAttribute("data-other-systems-toggle")) {
        toggle.hidden = false;
        toggle.setAttribute("aria-expanded", "false");
        toggle.textContent = hasMatch ? "Outro sistema ▾" : "Mostrar downloads ▾";
        toggle.onclick = function () {
          var expanded = toggle.getAttribute("aria-expanded") === "true";
          toggle.setAttribute("aria-expanded", expanded ? "false" : "true");
          if (hasMatch) {
            toggle.textContent = expanded ? "Outro sistema ▾" : "Mostrar só o meu sistema ▴";
            links.forEach(function (link) {
              var match = link.getAttribute("data-platform-download") === platform;
              if (!match) link.classList.toggle("is-hidden-platform", expanded);
            });
          } else {
            toggle.textContent = expanded ? "Mostrar downloads ▾" : "Ocultar downloads ▴";
            links.forEach(function (link) {
              link.classList.toggle("is-hidden-platform", expanded);
            });
            if (hasDownloadLabel) {
              label.classList.toggle("is-hidden-platform", expanded);
            }
          }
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
          parts.push("Web, Android e PC");
          if (asset && asset.size) parts.push("APK " + (asset.size / 1048576).toFixed(1) + " MB");
          meta.textContent = parts.join(" · ");
          var versionTargets = document.querySelectorAll("[data-release-version]");
          if (tag && versionTargets.length) {
            versionTargets.forEach(function (el) { el.textContent = "Alpha " + tag.replace(/-alpha$/, ""); });
          }
        })
        .catch(function () { /* mantém o fallback estático */ });
    }
  }

  function setupReleasesToggle() {
    var btn = document.querySelector("[data-releases-toggle]");
    var older = document.getElementById("releases-older");
    if (!btn || !older) return;
    btn.onclick = function () {
      var expanded = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", expanded ? "false" : "true");
      btn.textContent = expanded ? "Ver todas (6)" : "Mostrar menos";
      older.classList.toggle("is-hidden-release", expanded);
      older.setAttribute("aria-hidden", expanded ? "true" : "false");
    };
  }

  function track(name, props) {
    try {
      if (window.va) window.va("event", { name: name, data: props || {} });
    } catch (e) { /* noop */ }
  }

  function setupAnalyticsClicks() {
    document.addEventListener("click", function (e) {
      var link = e.target && e.target.closest ? e.target.closest("a, button") : null;
      if (!link) return;
      if (link.matches("[data-platform-download]")) {
        track("download_click", {
          platform: link.getAttribute("data-platform-download") || "unknown",
          location: link.closest(".hero") ? "hero" : (link.closest("#download") ? "download_section" : "page"),
        });
        return;
      }
      var href = link.getAttribute("href") || "";
      if (href.indexOf("/play/") !== -1) {
        var location = "page";
        if (link.closest(".hero")) location = "hero";
        else if (link.closest(".play-now-card")) location = "gameplay";
        else if (link.closest("[data-sticky-play]")) location = "sticky";
        else if (link.closest("#download")) location = "download_section";
        track("play_click", { location: location });
        return;
      }
      if (link.matches("[data-other-systems-toggle]")) {
        track("other_systems_toggle", {
          location: link.closest(".hero") ? "hero" : "download_section",
        });
      }
    }, { passive: true });
  }

  setupReleasesToggle();
  setupAnalyticsClicks();

  var platform = detectPlatform();
  applyPlatformClasses(platform);
  applyDownloads(platform);
})();

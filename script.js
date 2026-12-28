// Script local, sem terceiros nem analytics.
// Preenche versão e tamanho do APK a partir da Release mais recente do GitHub.
(function () {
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
      parts.push("Android");
      if (asset && asset.size) parts.push((asset.size / 1048576).toFixed(1) + " MB");
      meta.textContent = parts.join(" · ");
    })
    .catch(function () { /* mantém o fallback estático */ });
})();

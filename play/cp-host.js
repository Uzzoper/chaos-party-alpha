/*
 * cp-host.js - lado do JOGO (TV/PC no navegador) do controle do Chaos Party.
 *
 * Cria um overlay DOM com botao CELULAR + QR code + codigo da sala, conecta
 * ao relay (sinalizacao + fallback) e estabelece WebRTC direto quando possivel.
 * Escreve o estado do controle em window.__cpPhone, consumido pelo
 * WebPhoneInput.gd via JavaScriptBridge.
 *
 * Parametros de URL opcionais (teste/dev):
 *   ?room=CODIGO          fixa a sala (senao gera uma)
 *   ?relay=https://host   troca o relay
 */
(function () {
  'use strict';

  if (window.__CP_HOST_LOADED__) return;
  window.__CP_HOST_LOADED__ = true;

  // Nao mostra o botao de controle externo em celulares jogando o jogo web
  // (eles ja usam tilt/toque). TVs/PCs tem largura grande.
  try {
    if (window.matchMedia && window.matchMedia('(max-width: 900px) and (pointer: coarse)').matches) {
      return;
    }
  } catch (e) {}

  var params = new URLSearchParams(location.search);
  var RELAY_HTTP = params.get('relay') || 'https://chaos-party-relay.onrender.com';
  var ROOM = (params.get('room') || '').trim().toUpperCase() || generateRoom();

  window.__CP_ROOM__ = ROOM;
  window.__cpRtcOpen = false;

  // Objeto estavel lido pelo Godot (WebPhoneInput.gd).
  window.__cpPhone = {
    connected: false,
    steer: 0,
    throttle: 0,
    brake: 0,
    drift: false,
    pauseSeq: 0,
    at: 0,
  };

  function generateRoom() {
    var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O/1/I
    var out = '';
    var buf = new Uint32Array(6);
    crypto.getRandomValues(buf);
    for (var i = 0; i < 6; i++) out += alphabet[buf[i] % alphabet.length];
    return out;
  }

  // ---------- DOM ----------
  var style = document.createElement('style');
  style.textContent = [
    '#cpFab{position:fixed;left:16px;bottom:16px;z-index:999990;',
    'font:700 13px/1 system-ui,sans-serif;letter-spacing:.6px;color:#ffd98a;',
    'background:rgba(18,25,34,.42);border:1px solid rgba(255,171,56,.38);border-radius:999px;',
    'padding:9px 15px;cursor:pointer;-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);',
    'opacity:.5;transition:opacity .25s ease,background .2s ease,color .2s ease,border-color .2s ease,transform .1s ease;',
    'box-shadow:0 4px 14px rgba(0,0,0,.22);touch-action:manipulation;}',
    '#cpFab:hover,#cpFab:focus-visible{opacity:1;color:#1a1408;background:rgba(255,171,56,.95);border-color:transparent;outline:none;}',
    '#cpFab:active{transform:scale(.96);opacity:.9;}',
    '#cpPanel{position:fixed;left:18px;bottom:86px;z-index:999991;width:300px;max-width:calc(100vw - 36px);',
    'background:#141b24;color:#e6e5de;border:1px solid #2b3541;border-radius:18px;padding:16px;',
    'box-shadow:0 18px 50px rgba(0,0,0,.6);font-family:system-ui,sans-serif;display:none;}',
    '#cpPanel.open{display:block;}',
    '#cpPanel.hero{left:auto;bottom:auto;right:26px;top:50%;transform:translateY(-50%);width:332px;padding:20px;}',
    '#cpPanel.hero h3{font-size:21px;text-align:center;}',
    '#cpPanel.hero #cpRoom{font-size:34px;margin:8px 0 12px;}',
    '#cpPanel.hero #cpQr{width:190px;height:190px;}',
    '.cp-sub{font-size:12.5px;color:#aeb7c2;text-align:center;margin:0 0 12px;}',
    '@media (max-height:780px){#cpPanel.hero{padding:16px;}#cpPanel.hero #cpQr{width:158px;height:158px;}#cpPanel.hero #cpRoom{font-size:28px;margin:6px 0 8px;}}',
    '@media (max-width:1180px){#cpPanel.hero{width:300px;right:14px;}#cpPanel.hero #cpQr{width:168px;height:168px;}}',
    '#cpPanel h3{margin:0 0 4px;color:#ffab38;font-size:18px;letter-spacing:1px;}',
    '#cpRoom{font-size:30px;font-weight:800;letter-spacing:6px;text-align:center;margin:6px 0 10px;',
    'font-variant-numeric:tabular-nums;color:#fff;}',
    '#cpQr{background:#fff;border-radius:12px;padding:10px;width:200px;height:200px;margin:0 auto 10px;',
    'display:flex;align-items:center;justify-content:center;}',
    '#cpQr svg{width:100%;height:100%;display:block;}',
    '#cpUrl{font-size:11px;color:#9aa6b2;text-align:center;word-break:break-all;margin:0 0 10px;}',
    '#cpStatus{font-size:13px;font-weight:700;text-align:center;padding:8px 10px;border-radius:999px;',
    'background:#3a2f17;color:#ffd98a;margin-bottom:10px;}',
    '#cpStatus.ok{background:#1f5a3a;color:#bff0d0;}',
    '#cpStatus.bad{background:#5a2a24;color:#ffd2cc;}',
    '#cpRow{display:flex;gap:8px;}',
    '#cpRow button{flex:1;font:700 13px system-ui;padding:10px 8px;border-radius:10px;border:1px solid #44505d;',
    'background:#222b36;color:#e6e5de;cursor:pointer;}',
    '#cpClose{position:absolute;top:8px;right:10px;background:none;border:none;color:#9aa6b2;font-size:20px;cursor:pointer;}',
  ].join('\n');
  document.documentElement.appendChild(style);

  var fab = document.createElement('button');
  fab.id = 'cpFab';
  fab.type = 'button';
  fab.textContent = 'CELULAR';

  var panel = document.createElement('div');
  panel.id = 'cpPanel';
  panel.innerHTML =
    '<button id="cpClose" type="button" aria-label="Fechar">&times;</button>' +
    '<h3>CONTROLE PELO CELULAR</h3>' +
    '<div class="cp-sub">Escaneie e use o celular como volante</div>' +
    '<div id="cpRoom"></div>' +
    '<div id="cpQr"></div>' +
    '<p id="cpUrl"></p>' +
    '<div id="cpStatus">Conectando...</div>' +
    '<div id="cpIce" style="font-size:11px;color:#8fa0af;text-align:center;margin:-4px 0 8px;min-height:14px;"></div>' +
    '<div id="cpRow"><button id="cpCopy" type="button">Copiar link</button>' +
    '<button id="cpToggle" type="button">Esconder</button></div>';

  function mount() {
    if (!document.body) { setTimeout(mount, 50); return; }
    document.body.appendChild(fab);
    document.body.appendChild(panel);
    wireUi();
  }

  function controllerUrl() {
    var u = new URL('controller.html', location.href);
    u.searchParams.set('room', ROOM);
    return u.href;
  }

  function renderQr() {
    var box = panel.querySelector('#cpQr');
    try {
      if (window.qrcode) {
        var qr = window.qrcode(0, 'M');
        qr.addData(controllerUrl());
        qr.make();
        box.innerHTML = qr.createSvgTag(6, 2);
      } else {
        box.innerHTML = '<div style="color:#111;font-size:12px;text-align:center">QR indisponivel<br>use o codigo</div>';
      }
    } catch (e) {
      box.innerHTML = '<div style="color:#111;font-size:12px">QR erro</div>';
    }
    panel.querySelector('#cpRoom').textContent = ROOM;
    panel.querySelector('#cpUrl').textContent = controllerUrl();
  }

  function setStatus(kind, text) {
    var el = panel.querySelector('#cpStatus');
    if (!el) return;
    el.textContent = text;
    el.className = kind === 'ok' ? 'ok' : kind === 'bad' ? 'bad' : '';
  }

  var heroTimer = null;
  function collapseHero() {
    if (heroTimer) { clearTimeout(heroTimer); heroTimer = null; }
    panel.classList.remove('hero', 'open');
  }
  function scheduleHeroCollapse(delay) {
    // So age no card de destaque do menu; o popup aberto pelo FAB na corrida fica.
    if (!panel.classList.contains('hero')) return;
    if (heroTimer) clearTimeout(heroTimer);
    heroTimer = setTimeout(collapseHero, delay);
  }

  function wireUi() {
    renderQr();
    // No menu o QR ja aparece em destaque; o FAB reabre o popup normal durante o jogo.
    panel.classList.add('open', 'hero');
    fab.addEventListener('click', function () {
      panel.classList.remove('hero');
      panel.classList.add('open');
    });
    panel.querySelector('#cpClose').addEventListener('click', collapseHero);
    panel.querySelector('#cpToggle').addEventListener('click', collapseHero);
    // Clique no canvas do Godot (botoes do menu / Jogar): recolhe o card.
    window.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.tagName === 'CANVAS') collapseHero();
    }, true);
    panel.querySelector('#cpCopy').addEventListener('click', function () {
      var btn = this;
      var done = function () { btn.textContent = 'Copiado!'; setTimeout(function () { btn.textContent = 'Copiar link'; }, 1400); };
      var url = controllerUrl();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(function () { fallbackCopy(url, done); });
      } else {
        fallbackCopy(url, done);
      }
    });
  }

  function fallbackCopy(text, cb) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      cb();
    } catch (e) {}
  }

  // ---------- Transporte ----------
  function applyInput(o) {
    var p = window.__cpPhone;
    if (!p || !o || typeof o !== 'object') return;
    p.connected = true;
    p.at = Date.now();
    if (typeof o.steer === 'number') p.steer = Math.max(-1, Math.min(1, o.steer));
    if (typeof o.throttle === 'number') p.throttle = Math.max(0, Math.min(1, o.throttle));
    if (typeof o.brake === 'number') p.brake = Math.max(0, Math.min(1, o.brake));
    if (typeof o.drift !== 'undefined') p.drift = !!o.drift;
    if (o.pause) p.pauseSeq = (p.pauseSeq || 0) + 1;
  }

  var room = window.CPRTC.createRoom({
    room: ROOM,
    role: 'host',
    relayHttp: RELAY_HTTP,
    onInput: applyInput,
    onWs: function (open) {
      if (!open) {
        window.__cpPhone.connected = false;
        setStatus('bad', 'Desconectado do servidor...');
      } else {
        setStatus('', 'Conectando...');
      }
    },
    onPresence: function (n) {
      var hasController = (n || 0) >= 2;
      window.__cpPhone.connected = hasController;
      if (!window.__cpRtcOpen) {
        setStatus(hasController ? 'ok' : '', hasController ? 'Celular conectado (servidor)' : 'Aguardando celular...');
      }
      // Pareou o celular: mostra o "conectado" e recolhe o card de menu.
      if (hasController) scheduleHeroCollapse(3000);
    },
    onRtc: function (open) {
      window.__cpRtcOpen = !!open;
      if (open) {
        setStatus('ok', 'Celular conectado (direto)');
        scheduleHeroCollapse(1800);
      }
    },
    onIceState: function (s) {
      var el = panel.querySelector('#cpIce');
      if (el) el.textContent = s ? ('P2P: ' + s) : '';
    },
  });

  mount();
})();

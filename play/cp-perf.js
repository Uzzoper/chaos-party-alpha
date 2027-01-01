/*
 * cp-perf.js - perfil de desempenho do host web (TVs/APUs fracas).
 *
 * Carregado antes do index.js do Godot. Em TVs/navegadores fracos, limita a
 * resolucao do canvas (backing store) e o DPR antes de o motor calcular o
 * tamanho da tela. O Godot continua recebendo eventos e coordenadas corretas
 * porque o canvas e esticado por CSS e o proprio motor converte as
 * coordenadas pelo bounding rect.
 *
 * Parametros de URL (suporte/teste):
 *   ?perf=tv      forca o perfil de TV (canvas longo em 1280, DPR 1)
 *   ?perf=low     alias de TV para maquinas fracas
 *   ?perf=high    desativa o limite automatico
 *   ?perf=auto    usa apenas a deteccao automatica
 *
 * A GDScript consulta window.__cpPerf.tier e pode chamar setRenderCap()
 * quando o usuario troca o preset grafico ou quando um governor adaptativo
 * precisa reduzir mais a resolucao.
 */
(function () {
  'use strict';

  if (window.__CP_PERF_LOADED__) return;
  window.__CP_PERF_LOADED__ = true;

  var params = new URLSearchParams(location.search);
  var forced = String(params.get('perf') || '').toLowerCase();
  var ua = navigator.userAgent || '';

  // Marcadores comuns de navegador de TV / console / dongle. Nao inclui
  // marcas de celular (Samsung/Google) para nao rebaixar phones por engano.
  var TV_RE = /(Android TV|GoogleTV|SmartTV|SMART-TV|Smart-TV|CrKey|AFT[A-Za-z0-9]?|BRAVIA|Viera|NetCast|Tizen|Web0S|webOS|Roku|Opera TV|HbbTV|VIDAA|PlayStation|Xbox|Silk)/i;
  var tvByUa = TV_RE.test(ua);
  // Android sem "Mobile" costuma ser TV box/dongle (ex.: Fire/Android TV
  // generico). Nao pega PCs desktop (UA sem "Android") nem celulares ("Mobile").
  var androidTvLike = /Android/i.test(ua) && !/Mobile/i.test(ua);

  var coarse = false;
  try {
    coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  } catch (e) {}

  var cores = navigator.hardwareConcurrency || 8;
  var memory = navigator.deviceMemory || 4;

  var tier = 'auto';
  if (forced === 'tv') {
    tier = 'tv';
  } else if (forced === 'low') {
    tier = 'low';
  } else if (forced === 'high' || forced === 'off') {
    tier = 'high';
  } else if (forced === 'auto') {
    tier = tvByUa ? 'tv' : (androidTvLike ? 'low' : 'auto');
  } else if (tvByUa) {
    tier = 'tv';
  } else if (androidTvLike) {
    // Conservador: so Android nao-mobile; evita falso positivo em PC.
    tier = 'low';
  }
  // Sem heuristica por CPU/RAM para nao rebaixar PCs fracos por engano.
  // O governor adaptativo (FPS real) cuida do caso de maquina lenta.

  var initialLongEdge = 0;
  var initialDprCap = 0;
  if (tier === 'tv') {
    initialLongEdge = 1280;
    initialDprCap = 1;
  } else if (tier === 'low') {
    initialLongEdge = 1440;
    initialDprCap = 1.25;
  }

  function descriptorFor(obj, prop) {
    var cur = obj;
    while (cur) {
      var desc = Object.getOwnPropertyDescriptor(cur, prop);
      if (desc) return desc;
      cur = Object.getPrototypeOf(cur);
    }
    return null;
  }

  var widthDesc = descriptorFor(window, 'innerWidth');
  var heightDesc = descriptorFor(window, 'innerHeight');
  var dprDesc = descriptorFor(window, 'devicePixelRatio');

  function nativeWidth() {
    return widthDesc && widthDesc.get ? widthDesc.get.call(window) : window.innerWidth;
  }

  function nativeHeight() {
    return heightDesc && heightDesc.get ? heightDesc.get.call(window) : window.innerHeight;
  }

  function nativeDpr() {
    return dprDesc && dprDesc.get ? dprDesc.get.call(window) : (window.devicePixelRatio || 1);
  }

  var cap = null;
  var styleEl = null;

  function ensureStyle() {
    if (styleEl) return;
    styleEl = document.createElement('style');
    styleEl.id = 'cp-perf-style';
    // !important sobrepoe o width/height inline que o Godot escreve no canvas.
    styleEl.textContent = '#canvas{width:100vw!important;height:100vh!important;}';
    (document.head || document.documentElement).appendChild(styleEl);
  }

  function removeStyle() {
    if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
    styleEl = null;
  }

  function makeCap(longEdge, dprCap) {
    var w = nativeWidth();
    var h = nativeHeight();
    if (!w || !h || w <= 0 || h <= 0) return null;

    var scale = 1;
    longEdge = Number(longEdge) || 0;
    if (longEdge > 0) {
      var longest = Math.max(w, h);
      if (longest > longEdge) scale = longEdge / longest;
    }

    return {
      w: Math.max(320, Math.round(w * scale)),
      h: Math.max(180, Math.round(h * scale)),
      longEdge: longEdge,
      dprCap: Number(dprCap) || 0
    };
  }

  function installGetters() {
    try {
      if (widthDesc && widthDesc.configurable !== false) {
        Object.defineProperty(window, 'innerWidth', {
          configurable: true,
          get: function () { return cap ? cap.w : nativeWidth(); }
        });
      }
      if (heightDesc && heightDesc.configurable !== false) {
        Object.defineProperty(window, 'innerHeight', {
          configurable: true,
          get: function () { return cap ? cap.h : nativeHeight(); }
        });
      }
      if (dprDesc && dprDesc.configurable !== false) {
        Object.defineProperty(window, 'devicePixelRatio', {
          configurable: true,
          get: function () {
            var real = nativeDpr();
            return cap && cap.dprCap > 0 ? Math.min(real, cap.dprCap) : real;
          }
        });
      }
    } catch (e) {
      // Se um navegador travar as propriedades, o jogo ainda abre; apenas o
      // limite de resolucao deixa de ser aplicado.
      console.warn('[cp-perf] nao foi possivel limitar a resolucao:', e);
    }
  }

  function scheduleResize() {
    // Assincrono para nao chamar o callback de resize do Godot durante uma
    // avaliacao JS vinda do GDScript (reentrancia no WASM).
    setTimeout(function () {
      try {
        window.dispatchEvent(new Event('resize'));
      } catch (e) {
        var ev = document.createEvent('Event');
        ev.initEvent('resize', false, false);
        window.dispatchEvent(ev);
      }
    }, 30);
  }

  function snapshot() {
    return {
      tier: tier,
      tv: tvByUa,
      coarse: coarse,
      cores: cores,
      memory: memory,
      forced: forced || null,
      cap: cap ? { w: cap.w, h: cap.h, longEdge: cap.longEdge, dprCap: cap.dprCap } : null,
      native: { w: nativeWidth(), h: nativeHeight(), dpr: nativeDpr() }
    };
  }

  function setRenderCap(longEdge, dprCap) {
    longEdge = Number(longEdge) || 0;
    dprCap = Number(dprCap) || 0;

    if (longEdge <= 0 && dprCap <= 0) {
      cap = null;
      removeStyle();
    } else {
      cap = makeCap(longEdge, dprCap);
      if (cap) ensureStyle();
    }
    scheduleResize();
    return snapshot();
  }

  var LOWER_LEVELS = [1600, 1280, 1024, 896];

  function lowerRenderCap() {
    var currentLong = cap && cap.longEdge ? cap.longEdge : 99999;
    var next = 0;
    for (var i = 0; i < LOWER_LEVELS.length; i++) {
      if (LOWER_LEVELS[i] < currentLong) {
        next = LOWER_LEVELS[i];
        break;
      }
    }
    if (next > 0) setRenderCap(next, 1);
    return snapshot();
  }

  if (initialLongEdge > 0 || initialDprCap > 0) {
    cap = makeCap(initialLongEdge, initialDprCap);
    if (cap) ensureStyle();
  }
  installGetters();

  window.__cpPerf = {
    tier: tier,
    isTV: tvByUa,
    forced: forced || null,
    setRenderCap: setRenderCap,
    lowerRenderCap: lowerRenderCap,
    snapshot: snapshot
  };

  try {
    console.info('[cp-perf]', JSON.stringify(snapshot()));
  } catch (e) {}
})();

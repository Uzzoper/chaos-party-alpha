/*
 * Adaptadores de transporte do controle do Chaos Party.
 *
 * A UI (controller_app.js) depende apenas de:
 *   transport.sendState(obj)
 *   transport.sendReliable(obj)
 *   transport.close()
 *
 * - createLan: WebSocket direto no PhoneControllerServer do desktop.
 * - createRoom: CPRTC (WebRTC direto + relay WS) da versao web.
 */
(function (global) {
  'use strict';

  function createLan(hooks) {
    hooks = hooks || {};
    var ws = null;
    var reconnectTimer = null;
    var closed = false;

    function emitStatus(level, text) {
      if (typeof hooks.onStatus === 'function') hooks.onStatus({ level: level, text: text, transport: 'lan' });
    }

    function scheduleReconnect() {
      if (reconnectTimer || closed) return;
      reconnectTimer = setTimeout(function () {
        reconnectTimer = null;
        connect();
      }, 1000);
    }

    function connect() {
      if (closed) return;
      var proto = (location.protocol === 'https:') ? 'wss' : 'ws';
      var url = proto + '://' + location.host + '/';
      emitStatus('warn', 'Conectando ao PC...');
      try {
        ws = new WebSocket(url);
      } catch (e) {
        emitStatus('bad', 'Erro ao conectar');
        scheduleReconnect();
        return;
      }

      ws.onopen = function () {
        emitStatus('ok', 'Conectado (Wi-Fi direto)');
      };
      ws.onclose = function () {
        emitStatus('bad', 'Desconectado');
        scheduleReconnect();
      };
      ws.onerror = function () {
        try { if (ws) ws.close(); } catch (e) {}
      };
      ws.onmessage = function (ev) {
        if (typeof hooks.onMessage !== 'function') return;
        try { hooks.onMessage(JSON.parse(ev.data)); } catch (e) {}
      };
    }

    connect();

    return {
      kind: 'lan',
      sendState: function (obj) {
        if (ws && ws.readyState === 1) {
          try { ws.send(JSON.stringify(obj)); } catch (e) {}
        }
      },
      sendReliable: function (obj) {
        // No transporte LAN o proprio WebSocket ja e confiavel/ordenado.
        this.sendState(obj);
      },
      close: function () {
        closed = true;
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
        try { if (ws) ws.close(); } catch (e) {}
      }
    };
  }

  global.CPControllerTransport = {
    createLan: createLan,
    createRoom: function (opts) {
      if (!global.CPRTC) throw new Error('CPRTC nao carregado');
      return global.CPRTC.createRoom(opts);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);

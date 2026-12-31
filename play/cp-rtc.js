/*
 * CPTransport - sala + transporte do controle web do Chaos Party.
 *
 * Duas camadas:
 *   1) WebSocket no relay (sinalizacao + fallback de input), sempre ligado.
 *   2) WebRTC DataChannel direto entre celular e PC/TV na mesma rede
 *      (baixa latencia). O relay so troca SDP/ICE no inicio.
 *
 * Uso:
 *   const room = CPTransport.createRoom({
 *     room: 'ABC123', role: 'controller' | 'host',
 *     relayHttp: 'https://chaos-party-relay.onrender.com',
 *     onInput: (obj) => { ... },      // apenas host recebe
 *     onPresence: (n) => {},
 *     onWs: (open) => {},
 *     onRtc: (open) => {},
 *   });
 *   room.sendState({steer, throttle, ...}); // DC se aberto, senao WS
 *   room.sendReliable({pause:1});           // sempre WS (TCP, confiavel)
 */
(function (global) {
  'use strict';

  var DEFAULT_RELAY = 'https://chaos-party-relay.onrender.com';
  var ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];

  function relayBase(http) {
    return String(http || DEFAULT_RELAY).replace(/\/+$/, '');
  }
  function wsUrl(http, room) {
    return relayBase(http).replace(/^http/, 'ws') + '/ws?room=' + encodeURIComponent(room);
  }

  function createRoom(opts) {
    opts = opts || {};
    var roomCode = String(opts.room || '').trim().toUpperCase();
    var role = opts.role === 'host' ? 'host' : 'controller';

    var ws = null;
    var reconnectTimer = null;
    var readyTimer = null;
    var closed = false;

    var pc = null;
    var dc = null;
    var rtcOpen = false;
    var iceQueue = [];

    function emit(name, arg) {
      try {
        if (typeof opts[name] === 'function') opts[name](arg);
      } catch (e) { /* nao deixa a UI quebrar */ }
    }

    function wsSend(obj) {
      if (ws && ws.readyState === 1) {
        try { ws.send(JSON.stringify(obj)); } catch (e) {}
      }
    }

    function sendSignal(data) {
      wsSend({ type: 'signal', from: role, data: data });
    }

    function stopReady() {
      if (readyTimer) { clearInterval(readyTimer); readyTimer = null; }
    }
    function startReady() {
      stopReady();
      var ping = function () { if (!rtcOpen) sendSignal({ kind: 'ready' }); };
      ping();
      readyTimer = setInterval(ping, 1200);
    }

    function scheduleReconnect() {
      if (reconnectTimer || closed) return;
      reconnectTimer = setTimeout(function () {
        reconnectTimer = null;
        connectWs();
      }, 1200);
    }

    // ---------- WebRTC ----------
    function flushIce() {
      while (iceQueue.length && pc && pc.remoteDescription) {
        var c = iceQueue.shift();
        pc.addIceCandidate(c).catch(function () {});
      }
    }

    function wireCommonPeer(newPc) {
      newPc.onicecandidate = function (ev) {
        if (ev.candidate) sendSignal({ kind: 'ice', candidate: ev.candidate });
      };
      newPc.onconnectionstatechange = function () {
        var st = newPc.connectionState;
        emit('onState', st);
        if (st === 'failed' || st === 'closed') {
          rtcOpen = false;
          emit('onRtc', false);
        }
      };
      newPc.oniceconnectionstatechange = function () {
        emit('onIceState', newPc.iceConnectionState);
      };
    }

    // HOST cria o DataChannel e a offer quando o controller aparece.
    function hostEnsure() {
      if (pc) return; // um controller por sala no v1
      try {
        pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        wireCommonPeer(pc);
        dc = pc.createDataChannel('state', { ordered: false, maxRetransmits: 0 });
        dc.onopen = function () {
          rtcOpen = true;
          stopReady();
          emit('onRtc', true);
        };
        dc.onclose = function () {
          rtcOpen = false;
          emit('onRtc', false);
        };
        dc.onmessage = function (ev) {
          var o;
          try { o = JSON.parse(ev.data); } catch (e) { return; }
          if (role === 'host') emit('onInput', o);
        };
        pc.createOffer()
          .then(function (offer) { return pc.setLocalDescription(offer); })
          .then(function () { sendSignal({ kind: 'offer', sdp: pc.localDescription.sdp }); })
          .catch(function (e) { console.warn('[CPRTC] offer falhou', e); });
      } catch (e) { console.warn('[CPRTC] hostEnsure erro', e); }
    }

    // CONTROLLER responde a offer e recebe o canal.
    function controllerAnswer(sdp) {
      if (pc) return Promise.resolve(); // offer duplicada
      try {
        pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        wireCommonPeer(pc);
        pc.ondatachannel = function (ev) {
          dc = ev.channel;
          dc.onopen = function () {
            rtcOpen = true;
            stopReady();
            emit('onRtc', true);
          };
          dc.onclose = function () {
            rtcOpen = false;
            emit('onRtc', false);
          };
        };
        return pc.setRemoteDescription({ type: 'offer', sdp: sdp })
          .then(function () { return flushIce(); })
          .then(function () { return pc.createAnswer(); })
          .then(function (ans) { return pc.setLocalDescription(ans); })
          .then(function () { sendSignal({ kind: 'answer', sdp: pc.localDescription.sdp }); })
          .catch(function (e) { console.warn('[CPRTC] answer falhou', e); });
      } catch (e) {
        console.warn('[CPRTC] controllerAnswer erro', e);
        return Promise.resolve();
      }
    }

    function handleSignal(m) {
      if (m.from === role) return;
      var d = m.data || {};
      if (d.kind === 'ready') {
        if (role === 'host') hostEnsure();
      } else if (d.kind === 'offer' && role === 'controller') {
        controllerAnswer(d.sdp);
      } else if (d.kind === 'answer' && role === 'host') {
        if (pc && !pc.remoteDescription) {
          pc.setRemoteDescription({ type: 'answer', sdp: d.sdp })
            .then(flushIce)
            .catch(function () {});
        }
      } else if (d.kind === 'ice') {
        if (pc && pc.remoteDescription) {
          pc.addIceCandidate(d.candidate).catch(function () {});
        } else {
          iceQueue.push(d.candidate);
        }
      }
    }

    // ---------- WS ----------
    function connectWs() {
      if (closed) return;
      emit('onWs', false);
      try {
        ws = new WebSocket(wsUrl(opts.relayHttp, roomCode));
      } catch (e) {
        scheduleReconnect();
        return;
      }
      ws.onopen = function () {
        emit('onWs', true);
        startReady();
      };
      ws.onclose = function () {
        rtcOpen = false;
        emit('onRtc', false);
        emit('onWs', false);
        scheduleReconnect();
      };
      ws.onerror = function () {
        try { ws.close(); } catch (e) {}
      };
      ws.onmessage = function (ev) {
        var m;
        try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (!m || typeof m !== 'object') return;
        if (m.type === 'presence') {
          emit('onPresence', m.clients || 0);
          return;
        }
        if (m.type === 'signal') {
          handleSignal(m);
          return;
        }
        // Input que chega pelo WS (fallback) — apenas o host consome.
        if (role === 'host') emit('onInput', m);
      };
    }

    connectWs();

    return {
      room: roomCode,
      isRtc: function () { return rtcOpen; },
      sendState: function (obj) {
        var text = JSON.stringify(obj);
        if (rtcOpen && dc && dc.readyState === 'open') {
          try { dc.send(text); return 'rtc'; } catch (e) {}
        }
        wsSend(obj);
        return 'ws';
      },
      sendReliable: function (obj) {
        // Eventos discretos (pausa) vao sempre pelo WS confiavel.
        wsSend(obj);
      },
      close: function () {
        closed = true;
        stopReady();
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
        try { if (dc) dc.close(); } catch (e) {}
        try { if (pc) pc.close(); } catch (e) {}
        try { if (ws) ws.close(); } catch (e) {}
      },
    };
  }

  global.CPRTC = { createRoom: createRoom, wsUrl: wsUrl, relayBase: relayBase };
})(typeof window !== 'undefined' ? window : globalThis);

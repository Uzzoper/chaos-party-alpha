/*
 * Controller do Chaos Party - UI/sensores compartilhados entre:
 * - desktop nativo (PhoneControllerServer + LanTransport)
 * - web (CPRTC/RTC + RoomTransport)
 */
(() => {
  'use strict';

  const statusEl = document.getElementById('status');
  const sensorEl = document.getElementById('sensorStatus');
  const dbgEl = document.getElementById('dbg');
  const tiltValueEl = document.getElementById('tiltValue');
  const tiltBar = document.getElementById('tiltBar');
  const calibrateBtn = document.getElementById('calibrate');
  const invertBtn = document.getElementById('invertBtn');
  const btnThrottle = document.getElementById('btnThrottle');
  const btnBrake = document.getElementById('btnBrake');
  const btnDrift = document.getElementById('btnDrift');
  const btnPause = document.getElementById('btnPause');
  const hintEl = document.getElementById('hint');

  let throttle = 0;
  let brake = 0;
  let drift = 0;
  let sensorTarget = 0;
  let sensorSmooth = 0;
  let steer = 0;

  let invert = 1;
  try { if (localStorage.getItem('cp_invert') === '-1') invert = -1; } catch (e) {}

  let neutralGravity = 0;
  let neutralAngle = 0;
  let lastSx = 0;
  let lastAngleRaw = 0;
  let lastAngle = 0;
  let motionCount = 0;
  let orientCount = 0;
  let lastMotionAt = 0;
  let lastOrientAt = 0;
  let lastInputAt = 0;
  // Só cai para orientação se a gravidade realmente parar (evita briga entre sensores).
  const MOTION_FRESH_MS = 1000;
  const SENSOR_TIMEOUT_MS = 1000;
  let listenersAdded = false;

  const qs = new URLSearchParams(location.search);
  const CONFIG = window.CP_CONTROLLER_CONFIG || {};
  const MODE = String(qs.get('mode') || CONFIG.mode || 'room').toLowerCase();
  const DEFAULT_RELAY = CONFIG.defaultRelay || 'https://chaos-party-relay.onrender.com';
  let ROOM = (qs.get('room') || '').trim().toUpperCase();
  const RELAY_HTTP = (qs.get('relay') || DEFAULT_RELAY).replace(/\/+$/, '');

  let hostPresent = false;
  let rtcDirect = false;
  let iceState = '';
  let transport = null;

  const secure = (typeof window.isSecureContext === 'boolean')
    ? window.isSecureContext
    : (location.protocol === 'https:');

  function setConn(kind, text) {
    statusEl.textContent = text;
    statusEl.className = (kind === true || kind === 'ok') ? 'ok' : (kind === 'warn' ? 'warn' : 'bad');
  }

  function setSensor(text, cls) {
    sensorEl.textContent = text;
    sensorEl.className = 'pill ' + (cls || '');
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const entryEl = document.getElementById('roomEntry');
  const codeInput = document.getElementById('roomCodeInput');
  const codeBtn = document.getElementById('roomCodeBtn');
  const codeErr = document.getElementById('roomCodeErr');

  function setHint(text) {
    if (hintEl) hintEl.textContent = text;
  }

  function startLan() {
    if (entryEl) entryEl.style.display = 'none';
    setHint('Mantenha esta pagina aberta. PC e celular na mesma rede. O aviso de certificado e normal (local).');
    transport = window.CPControllerTransport.createLan({
      onStatus: (s) => {
        const kind = s.level === 'ok' ? true : (s.level === 'warn' ? 'warn' : false);
        setConn(kind, s.text);
      }
    });
  }

  function startRoom(code) {
    ROOM = String(code || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(ROOM)) {
      if (codeErr) codeErr.textContent = 'Codigo invalido.';
      return false;
    }
    if (entryEl) entryEl.style.display = 'none';
    setHint('Mantenha esta pagina aberta. Se o jogo reiniciar, escaneie o QR novo na tela.');

    transport = window.CPControllerTransport.createRoom({
      room: ROOM,
      role: 'controller',
      relayHttp: RELAY_HTTP,
      onWs: (open) => {
        if (!open) {
          hostPresent = false;
          setConn(false, 'Desconectado');
        }
      },
      onPresence: (n) => {
        hostPresent = (n || 0) >= 2;
        if (!rtcDirect) setConn(hostPresent ? true : 'warn', hostPresent ? 'Jogo conectado (servidor)' : 'Aguardando jogo...');
      },
      onRtc: (open) => {
        rtcDirect = !!open;
        if (open) setConn(true, 'Jogo conectado (direto)');
        else if (hostPresent) setConn(true, 'Jogo conectado (servidor)');
      },
      onIceState: (s) => { iceState = s || ''; }
    });
    return true;
  }

  if (MODE === 'lan') {
    startLan();
  } else if (ROOM) {
    startRoom(ROOM);
  } else if (entryEl) {
    setConn('warn', 'Digite o codigo da sala');
    if (codeInput) setTimeout(() => codeInput.focus(), 60);
    const submitCode = () => { if (startRoom(codeInput.value)) { /* entrou */ } };
    codeBtn.addEventListener('click', submitCode);
    codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitCode(); });
    codeInput.addEventListener('input', () => { codeInput.value = codeInput.value.toUpperCase(); });
  }

  function sendState() {
    if (!transport) return;
    transport.sendState({ steer: steer, throttle: throttle, brake: brake, drift: drift ? 1 : 0 });
  }

  function sendOnce(obj) {
    if (transport) transport.sendReliable(obj);
  }

  function render() {
    tiltValueEl.textContent = steer.toFixed(2);
    tiltBar.style.left = (50 - steer * 45) + '%';
  }

  function screenAngle() {
    let a = 0;
    try {
      if (screen.orientation && typeof screen.orientation.angle === 'number') a = screen.orientation.angle;
      else if (typeof window.orientation === 'number') a = window.orientation;
    } catch (e) {}
    a = Math.round(a / 90) * 90;
    return ((a % 360) + 360) % 360;
  }

  // Componente da gravidade ao longo do eixo horizontal da tela.
  // Em paisagem esse eixo e o eixo longo do aparelho (device y); girar o
  // celular como um volante altera esse valor.
  function gravityScreenX(acc, angle) {
    const value = angle === 0 ? acc.x : angle === 90 ? acc.y : angle === 180 ? -acc.x : -acc.y;
    return Number.isFinite(value) && Number.isFinite(angle === 0 || angle === 180 ? acc.x : acc.y)
      ? value : null;
  }

  function onMotion(ev) {
    // acceleration sem gravidade tende a zero com o aparelho parado.
    const acc = ev.accelerationIncludingGravity;
    if (!acc) return;
    const angle = screenAngle();
    const sx = gravityScreenX(acc, angle);
    const magnitude = Math.hypot(...[acc.x, acc.y, acc.z].filter(Number.isFinite));
    if (sx === null || magnitude < 1) return;
    lastAngle = angle;
    lastSx = sx;
    motionCount++;
    lastMotionAt = Date.now();
    lastInputAt = lastMotionAt;
    const raw = sx - neutralGravity;
    let v = clamp(-raw / 4.9, -1, 1) * invert;
    if (Math.abs(v) < 0.07) v = 0;
    sensorTarget = v;
  }

  function onOrientation(ev) {
    const angle = screenAngle();
    let g = null;
    if (angle === 90) g = Number.isFinite(ev.beta) ? ev.beta : ev.gamma;
    else if (angle === 270) g = Number.isFinite(ev.beta) ? -ev.beta : ev.gamma;
    else if (angle === 180) g = Number.isFinite(ev.gamma) ? -ev.gamma : ev.beta;
    else g = Number.isFinite(ev.gamma) ? ev.gamma : ev.beta;
    if (!Number.isFinite(g)) return;
    lastAngle = angle;
    lastAngleRaw = g;
    orientCount++;
    lastOrientAt = Date.now();
    // Prefere gravidade recente e usa orientação quando ela não está disponível.
    if (motionCount > 0 && lastOrientAt - lastMotionAt < MOTION_FRESH_MS) return;
    lastInputAt = lastOrientAt;
    let v = clamp(-(g - neutralAngle) / 30.0, -1, 1) * invert;
    if (Math.abs(v) < 0.07) v = 0;
    sensorTarget = v;
  }

  function ensureListeners() {
    if (listenersAdded) return;
    listenersAdded = true;
    window.addEventListener('devicemotion', onMotion, true);
    window.addEventListener('deviceorientation', onOrientation, true);
  }

  async function requestSensorPermission() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' &&
          typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r1 = await DeviceOrientationEvent.requestPermission();
        if (r1 !== 'granted') { setSensor('Permissao de sensor negada', 'bad'); return false; }
      }
      if (typeof DeviceMotionEvent !== 'undefined' &&
          typeof DeviceMotionEvent.requestPermission === 'function') {
        try { await DeviceMotionEvent.requestPermission(); } catch (e) {}
      }
    } catch (e) {}
    ensureListeners();
    return true;
  }

  let wakeLock = null;
  async function keepAwake() {
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') keepAwake();
  });

  calibrateBtn.addEventListener('click', async () => {
    keepAwake();
    calibrateBtn.textContent = 'Ativando sensor...';
    await requestSensorPermission();
    await wait(500);
    neutralGravity = lastSx;
    neutralAngle = lastAngleRaw;
    sensorTarget = 0;
    sensorSmooth = 0;
    calibrateBtn.textContent = 'Calibrar centro';
    updateDiagnostics();
  });

  invertBtn.addEventListener('click', () => {
    invert *= -1;
    try { localStorage.setItem('cp_invert', String(invert)); } catch (e) {}
    invertBtn.textContent = 'Inverter direcao: ' + (invert > 0 ? 'Normal' : 'Invertida');
  });
  invertBtn.textContent = 'Inverter direcao: ' + (invert > 0 ? 'Normal' : 'Invertida');

  function bindHold(el, onDown, onUp) {
    const down = (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (err) {} el.classList.add('pressed'); onDown(); };
    const up = (e) => { e.preventDefault(); el.classList.remove('pressed'); onUp(); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  bindHold(btnThrottle, () => { throttle = 1; }, () => { throttle = 0; });
  bindHold(btnBrake, () => { brake = 1; }, () => { brake = 0; });
  bindHold(btnDrift, () => { drift = 1; }, () => { drift = 0; });

  // Pausa é clique único (borda), não segurar.
  btnPause.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    btnPause.classList.add('pressed');
    sendOnce({ pause: 1 });
    setTimeout(() => btnPause.classList.remove('pressed'), 160);
  });
  btnPause.addEventListener('contextmenu', (e) => e.preventDefault());

  function updateDiagnostics() {
    const now = Date.now();
    const motionFresh = motionCount > 0 && (now - lastMotionAt) < 800;
    const orientFresh = orientCount > 0 && (now - lastOrientAt) < 800;
    if (motionFresh) setSensor('Sensor ativo - incline como volante', 'ok');
    else if (orientFresh) setSensor('Sensor ativo (orientacao)', 'ok');
    else if (!secure) setSensor('Bloqueado: abra o endereco HTTPS', 'bad');
    else setSensor('Sem leitura ainda - toque em ATIVAR', 'warn');

    const sensorDiag = ' ang=' + lastAngle + ' sx=' + lastSx.toFixed(2) +
      ' st=' + steer.toFixed(2) + ' m=' + motionCount + ' o=' + orientCount;
    if (MODE === 'lan') {
      dbgEl.textContent = 'lan ctx=' + (secure ? 'seguro' : 'inseguro') + sensorDiag;
    } else {
      dbgEl.textContent = 'sala=' + ROOM + ' ctx=' + (secure ? 'seguro' : 'inseguro') +
        sensorDiag + ' ice=' + (iceState || '-') + (rtcDirect ? ' dc' : ' ws');
    }
  }

  ensureListeners();
  keepAwake();

  // iOS: reduz zoom acidental por duplo toque/pinça no controle.
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

  // Loop de controle a ~60 Hz (menor latência de envio).
  setInterval(() => {
    if (lastInputAt && Date.now() - lastInputAt > SENSOR_TIMEOUT_MS) sensorTarget = 0;
    // Filtro mais rápido que o antigo (0.35 a 30 Hz): reduz o atraso do sensor.
    sensorSmooth += (sensorTarget - sensorSmooth) * 0.5;
    if (Math.abs(sensorSmooth) < 0.02) sensorSmooth = 0;
    steer = sensorSmooth;
    render();
    sendState();
  }, 16);

  setInterval(updateDiagnostics, 250);
  updateDiagnostics();
  render();
})();

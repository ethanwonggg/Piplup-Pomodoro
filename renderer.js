'use strict';

// Electron IPC (available because nodeIntegration: true)
const { ipcRenderer } = require('electron');

// ================================================================
// Constants
// ================================================================

// (ring/walker constants removed — using horizontal bar instead)

// ── SVG icon strings for play/pause and mute toggling ────────
const SVG_PLAY = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
const SVG_PAUSE = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><rect x="5" y="4" width="4.5" height="16" rx="2"/><rect x="14.5" y="4" width="4.5" height="16" rx="2"/></svg>`;
const SVG_SOUND_ON = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>`;
const SVG_SOUND_OFF = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>`;

// ── Mode definitions ──────────────────────────────────────────
const MODES = {
  pomodoro: {
    label:       'pomodoro',
    statusText:  'working hard!',
    gifState:    'working',
    sound:       'complete',
    notification: {
      title: 'Great work, Trainer!',
      body:  "Piplup is so proud of you! Time for a well-earned break."
    },
  },
  shortBreak: {
    label:       'short break',
    statusText:  'taking a quick nap...',
    gifState:    'sleeping',
    sound:       'break-end',
    notification: {
      title: 'Wakey wakey, Trainer!',
      body:  "Piplup woke up from their nap and is ready to splash back in!"
    },
  },
  longBreak: {
    label:       'long break',
    statusText:  'big cozy nap...',
    gifState:    'long-sleep',
    sound:       'break-end',
    notification: {
      title: 'Rise and shine, Trainer!',
      body:  "Piplup had a wonderfully cozy nap! Ready to conquer the next cycle!"
    },
  },
};

// Base filenames (no extension) — app will try .gif, .png, .webp in order
const GIF_PATHS = {
  'working':    'assets/gifs/working',    // working hard
  'idle':       'assets/gifs/happy',      // happy / idle
  'sleeping':   'assets/gifs/sleeping1',  // short break nap
  'long-sleep': 'assets/gifs/chudd',     // long break big nap
};

// Extensions tried in order when loading a Piplup image
const GIF_EXTS = ['gif', 'png', 'webp'];

// Map gif states → CSS animation class on .piplup-css
const ANIM_CLASS = {
  'working':    'state-working',
  'idle':       'state-idle',
  'sleeping':   'state-sleeping',
  'long-sleep': 'state-long-sleep',
};

// ================================================================
// App State
// ================================================================

const DEFAULT_SETTINGS = {
  pomodoro:      25,
  shortBreak:    5,
  longBreak:     15,
  autoStart:     false,
  notifications: true,
  darkMode:      false,
};

let settings         = { ...DEFAULT_SETTINGS };
let currentMode      = 'pomodoro';
let timeLeft         = 0;   // seconds
let totalTime        = 0;   // seconds
let isRunning        = false;
let isMuted          = false;
let cycleCount       = 1;
let pomosThisCycle   = 0;   // 0–3
let timerInterval    = null;
let audioCtx         = null;

// ================================================================
// DOM Refs
// ================================================================

const el = {
  timer:         document.getElementById('timer-display'),
  status:        document.getElementById('status-label'),
  barFill:       document.getElementById('bar-fill'),
  barTrack:      document.querySelector('.bar-track'),
  piplupCss:     document.getElementById('piplup-css'),
  piplupGif:     document.getElementById('piplup-gif'),
  modeTabs:      document.querySelectorAll('.mode-tab'),
  ppBtn:         document.getElementById('btn-play-pause'),
  ppIcon:        document.getElementById('pp-icon'),
  resetBtn:      document.getElementById('btn-reset'),
  muteBtn:       document.getElementById('btn-mute'),
  muteIcon:      document.getElementById('mute-icon'),
  settingsBtn:   document.getElementById('btn-settings'),
  overlay:       document.getElementById('settings-overlay'),
  sClose:        document.getElementById('settings-close'),
  saveBtn:       document.getElementById('btn-save'),
  setPomo:       document.getElementById('set-pomo'),
  setShort:      document.getElementById('set-short'),
  setLong:       document.getElementById('set-long'),
  setAutostart:  document.getElementById('set-autostart'),
  setNotifs:     document.getElementById('set-notifs'),
  setDark:       document.getElementById('set-dark'),
  closeBtn:      document.getElementById('btn-close'),
  minimizeBtn:   document.getElementById('btn-minimize'),
};

// ================================================================
// Init
// ================================================================

function init() {
  loadSettings();
  applyTheme();
  syncSettingsUI();
  setMode('pomodoro', false);
  setPiplupState('idle');
}

// ================================================================
// Settings
// ================================================================

function loadSettings() {
  try {
    const raw = localStorage.getItem('piplup-settings');
    if (raw) settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (_) {
    settings = { ...DEFAULT_SETTINGS };
  }
}

function persistSettings() {
  try { localStorage.setItem('piplup-settings', JSON.stringify(settings)); }
  catch (_) {}
}

function applyTheme() {
  document.body.classList.toggle('dark', settings.darkMode);
}

function syncSettingsUI() {
  el.setPomo.value       = settings.pomodoro;
  el.setShort.value      = settings.shortBreak;
  el.setLong.value       = settings.longBreak;
  el.setAutostart.checked = settings.autoStart;
  el.setNotifs.checked   = settings.notifications;
  el.setDark.checked     = settings.darkMode;
}

// ================================================================
// Timer Logic
// ================================================================

function setMode(mode, keepRunning = false) {
  currentMode = mode;

  const mins = {
    pomodoro:   settings.pomodoro,
    shortBreak: settings.shortBreak,
    longBreak:  settings.longBreak,
  };
  totalTime = (mins[mode] || 25) * 60;
  timeLeft  = totalTime;

  updateDisplay();
  updateBar(0);

  // Sync tab highlight
  el.modeTabs.forEach(t => t.classList.toggle('active', t.dataset.mode === mode));

  if (!keepRunning) {
    el.status.textContent = 'tap play to start';
    const gifState = mode === 'pomodoro' ? 'idle'
                   : mode === 'shortBreak' ? 'sleeping' : 'long-sleep';
    setPiplupState(gifState);
  }
}

function startTimer() {
  if (isRunning) return;
  isRunning = true;

  el.ppBtn.classList.add('active');
  el.ppIcon.innerHTML = SVG_PAUSE;
  el.status.textContent = MODES[currentMode]?.statusText || 'running...';

  if (currentMode === 'pomodoro') setPiplupState('working');

  playSound('start');
  timerInterval = setInterval(tick, 1000);
}

function pauseTimer() {
  if (!isRunning) return;
  isRunning = false;
  clearInterval(timerInterval);
  timerInterval = null;

  el.ppBtn.classList.remove('active');
  el.ppIcon.innerHTML = SVG_PLAY;
  el.status.textContent = 'paused';
  setPiplupState('idle');
}

function resetTimer() {
  pauseTimer();
  timeLeft = totalTime;
  updateDisplay();
  updateBar(0);
  el.status.textContent = 'tap play to start';
  setPiplupState(currentMode === 'pomodoro' ? 'idle'
               : currentMode === 'shortBreak' ? 'sleeping' : 'long-sleep');
}

function tick() {
  if (timeLeft <= 0) {
    onComplete();
    return;
  }
  timeLeft--;
  const progress = 1 - timeLeft / totalTime;
  updateDisplay();
  updateBar(progress);
}

function onComplete() {
  clearInterval(timerInterval);
  timerInterval = null;
  isRunning = false;

  el.ppBtn.classList.remove('active');
  el.ppIcon.innerHTML = SVG_PLAY;
  el.status.textContent = 'complete!';

  // Completion effects
  playSound(MODES[currentMode].sound);
  flashBar();
  setPiplupState('idle');

  if (settings.notifications) {
    const n = MODES[currentMode].notification;
    sendNotification(n.title, n.body);
  }

  // Cycle bookkeeping & auto-switch
  if (currentMode === 'pomodoro') {
    pomosThisCycle++;
    if (pomosThisCycle >= 4) {
      pomosThisCycle = 0;
      cycleCount++;
    }

    const nextMode = pomosThisCycle === 0 ? 'longBreak' : 'shortBreak';
    setTimeout(() => {
      setMode(nextMode, false);
      if (settings.autoStart) startTimer();
      else el.status.textContent = `${MODES[nextMode].label} up next!`;
    }, 1800);
  } else {
    // Break finished → back to pomodoro
    setTimeout(() => {
      setMode('pomodoro', false);
      if (settings.autoStart) startTimer();
      else el.status.textContent = 'pomodoro up next!';
    }, 1800);
  }
}

// ================================================================
// Display Helpers
// ================================================================

function updateDisplay() {
  const m = String(Math.floor(timeLeft / 60)).padStart(2, '0');
  const s = String(timeLeft % 60).padStart(2, '0');
  el.timer.textContent = `${m}:${s}`;
  document.title = `${m}:${s} — Piplup Pomo`;
}

function updateBar(progress) {
  // progress 0→1: bar fills left-to-right
  el.barFill.style.width = `${Math.min(progress * 100, 100)}%`;
}

function flashBar() {
  el.barTrack.classList.remove('pulse');
  void el.barTrack.offsetWidth; // force reflow to restart animation
  el.barTrack.classList.add('pulse');
  setTimeout(() => el.barTrack.classList.remove('pulse'), 2200);
}

// ================================================================
// Piplup State
// ================================================================

function setPiplupState(gifState) {
  // Always update the CSS fallback animation class
  const cls = ANIM_CLASS[gifState] || 'state-idle';
  el.piplupCss.className = `piplup-css ${cls}`;

  // Try loading image file — attempts .gif, .png, .webp in order
  const base = GIF_PATHS[gifState];
  if (!base) {
    showCssFallback();
    return;
  }

  let extIdx = 0;

  function tryNext() {
    if (extIdx >= GIF_EXTS.length) {
      // No image file found — show CSS animation
      showCssFallback();
      return;
    }
    const src = `${base}.${GIF_EXTS[extIdx++]}`;
    el.piplupGif.onload  = showGif;
    el.piplupGif.onerror = tryNext;
    el.piplupGif.src     = src;
  }

  el.piplupGif.classList.add('hidden'); // hide while we probe extensions
  tryNext();
}

function showGif() {
  el.piplupGif.classList.remove('hidden');
  el.piplupCss.style.visibility = 'hidden'; // stop CSS anim from showing through
}

function showCssFallback() {
  el.piplupGif.classList.add('hidden');
  el.piplupCss.style.visibility = '';
}

// ================================================================
// Sound (Web Audio API — no files needed!)
// ================================================================

function getAudioCtx() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function beep(ctx, freq, startSec, duration, gain = 0.22, type = 'sine') {
  const osc  = ctx.createOscillator();
  const gNode = ctx.createGain();
  osc.connect(gNode);
  gNode.connect(ctx.destination);
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startSec);
  gNode.gain.setValueAtTime(0, startSec);
  gNode.gain.linearRampToValueAtTime(gain, startSec + 0.02);
  gNode.gain.exponentialRampToValueAtTime(0.001, startSec + duration);
  osc.start(startSec);
  osc.stop(startSec + duration + 0.01);
}

function playSound(type) {
  if (isMuted) return;
  const ctx  = getAudioCtx();
  const now  = ctx.currentTime;
  const gap  = 0.13; // seconds between notes

  switch (type) {
    case 'complete':
      // Cheerful ascending arpeggio: C5-E5-G5-C6 — "pip pip pip pip!"
      [523.25, 659.25, 783.99, 1046.50].forEach((f, i) =>
        beep(ctx, f, now + i * gap, 0.38, 0.20));
      break;

    case 'break-end':
      // Gentle 3-note wake-up: G4-B4-D5
      [392.00, 493.88, 587.33].forEach((f, i) =>
        beep(ctx, f, now + i * (gap + 0.04), 0.45, 0.18));
      break;

    case 'start':
      // Quick confirm: E5-G5
      beep(ctx, 659.25, now,          0.14, 0.14);
      beep(ctx, 783.99, now + 0.13,   0.18, 0.14);
      break;
  }
}

// ================================================================
// Notifications
// ================================================================

function sendNotification(title, body) {
  try {
    ipcRenderer.send('send-notification', { title, body });
  } catch (_) {
    // Browser fallback
    if ('Notification' in window) {
      Notification.requestPermission().then(perm => {
        if (perm === 'granted') new Notification(title, { body });
      });
    }
  }
}

// ================================================================
// Event Listeners
// ================================================================

// Play / Pause
el.ppBtn.addEventListener('click', () => {
  isRunning ? pauseTimer() : startTimer();
});

// Reset
el.resetBtn.addEventListener('click', resetTimer);

// Mute
el.muteBtn.addEventListener('click', () => {
  isMuted = !isMuted;
  el.muteIcon.innerHTML = isMuted ? SVG_SOUND_OFF : SVG_SOUND_ON;
  el.muteBtn.classList.toggle('active', isMuted);
});

// Settings open / close
el.settingsBtn.addEventListener('click', () => {
  syncSettingsUI();
  el.overlay.classList.remove('hidden');
});
el.sClose.addEventListener('click', () => el.overlay.classList.add('hidden'));
el.overlay.addEventListener('click', e => {
  if (e.target === el.overlay) el.overlay.classList.add('hidden');
});

// Save settings
el.saveBtn.addEventListener('click', () => {
  const wasRunning = isRunning;
  if (wasRunning) pauseTimer();

  settings.pomodoro      = Math.max(1, parseInt(el.setPomo.value)  || 25);
  settings.shortBreak    = Math.max(1, parseInt(el.setShort.value) || 5);
  settings.longBreak     = Math.max(1, parseInt(el.setLong.value)  || 15);
  settings.autoStart     = el.setAutostart.checked;
  settings.notifications = el.setNotifs.checked;
  settings.darkMode      = el.setDark.checked;

  persistSettings();
  applyTheme();

  // Refresh timer with possibly new duration
  setMode(currentMode, false);

  el.overlay.classList.add('hidden');
});

// Mode tabs
el.modeTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    const mode = tab.dataset.mode;
    if (isRunning) pauseTimer();
    setMode(mode, false);
  });
});

// Window controls
el.closeBtn.addEventListener('click',    () => ipcRenderer.send('close-window'));
el.minimizeBtn.addEventListener('click', () => ipcRenderer.send('minimize-window'));

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

  if (e.code === 'Space') {
    e.preventDefault();
    isRunning ? pauseTimer() : startTimer();
  } else if (e.code === 'KeyR' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    resetTimer();
  } else if (e.code === 'KeyM') {
    isMuted = !isMuted;
    el.muteIcon.innerHTML = isMuted ? SVG_SOUND_OFF : SVG_SOUND_ON;
    el.muteBtn.classList.toggle('active', isMuted);
  }
});

// ================================================================
// Boot
// ================================================================
init();


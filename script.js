/* ===================================================
   Stopwatch — Application Logic
   =================================================== */

(function () {
  'use strict';

  // ── DOM References ──────────────────────────────────
  const $ = (sel) => document.querySelector(sel);

  const els = {
    hours:        $('#hours'),
    minutes:      $('#minutes'),
    seconds:      $('#seconds'),
    milliseconds: $('#milliseconds'),
    status:       $('#timer-status'),
    ring:         $('#timer-ring'),
    ringProgress: $('#ring-progress'),
    btnStart:     $('#btn-start'),
    btnPause:     $('#btn-pause'),
    btnReset:     $('#btn-reset'),
    btnLap:       $('#btn-lap'),
    lapsList:     $('#laps-list'),
    lapCount:     $('#lap-count'),
    lapsSection:  $('#laps-section'),
    lapsEmpty:    $('#laps-empty'),
  };

  // ── State ───────────────────────────────────────────
  let startTime   = 0;      // Timestamp when current session started
  let elapsed     = 0;      // Total elapsed ms (accumulated)
  let rafId       = null;   // requestAnimationFrame ID
  let isRunning   = false;
  let laps        = [];     // Array of { lapTime, totalTime } in ms
  let lastLapTime = 0;      // Total elapsed at last lap

  // Ring circumference: 2 * π * r (r=140)
  const CIRCUMFERENCE = 2 * Math.PI * 140;

  // Inject SVG gradient for ring
  injectRingGradient();


  // ── Timer Core ──────────────────────────────────────

  /**
   * Main animation loop — updates display on each frame.
   */
  function tick() {
    const now = performance.now();
    const total = elapsed + (now - startTime);
    updateDisplay(total);
    updateRing(total);
    rafId = requestAnimationFrame(tick);
  }

  /**
   * Formats and renders time into the display elements.
   * @param {number} ms — total milliseconds
   */
  function updateDisplay(ms) {
    const totalMs     = Math.floor(ms);
    const hours       = Math.floor(totalMs / 3600000);
    const minutes     = Math.floor((totalMs % 3600000) / 60000);
    const seconds     = Math.floor((totalMs % 60000) / 1000);
    const millis      = totalMs % 1000;

    els.hours.textContent        = pad(hours, 2);
    els.minutes.textContent      = pad(minutes, 2);
    els.seconds.textContent      = pad(seconds, 2);
    els.milliseconds.textContent = pad(millis, 3);
  }

  /**
   * Animates the circular ring progress.
   * Completes one full rotation every 60 seconds.
   * @param {number} ms — total milliseconds
   */
  function updateRing(ms) {
    const secondsFraction = (ms % 60000) / 60000;
    const offset = CIRCUMFERENCE * (1 - secondsFraction);
    els.ringProgress.style.strokeDashoffset = offset;
  }

  /**
   * Zero-pads a number to the desired width.
   * @param {number} num
   * @param {number} width
   * @returns {string}
   */
  function pad(num, width) {
    return String(num).padStart(width, '0');
  }


  // ── Actions ─────────────────────────────────────────

  function start() {
    if (isRunning) return;
    isRunning = true;
    startTime = performance.now();
    rafId = requestAnimationFrame(tick);
    updateControls();
    setStatus('Running', 'running');
    els.ring.classList.add('timer__ring--running');
  }

  function pause() {
    if (!isRunning) return;
    isRunning = false;
    elapsed += performance.now() - startTime;
    cancelAnimationFrame(rafId);
    rafId = null;
    updateControls();
    setStatus('Paused', 'paused');
    els.ring.classList.remove('timer__ring--running');
  }

  function reset() {
    isRunning = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    elapsed = 0;
    startTime = 0;
    lastLapTime = 0;
    laps = [];

    updateDisplay(0);
    updateRing(0);
    updateControls();
    renderLaps();
    setStatus('Ready', '');
    els.ring.classList.remove('timer__ring--running');
  }

  function lap() {
    if (!isRunning) return;

    const now = performance.now();
    const totalMs = elapsed + (now - startTime);
    const lapMs   = totalMs - lastLapTime;
    lastLapTime   = totalMs;

    laps.unshift({ lapTime: lapMs, totalTime: totalMs });
    renderLaps();
  }


  // ── UI Helpers ──────────────────────────────────────

  /**
   * Updates button enabled/disabled states.
   */
  function updateControls() {
    els.btnStart.disabled = isRunning;
    els.btnPause.disabled = !isRunning;
    els.btnReset.disabled = !isRunning && elapsed === 0;
    els.btnLap.disabled   = !isRunning;
  }

  /**
   * Sets the status label text and class.
   */
  function setStatus(text, modifier) {
    els.status.textContent = text;
    els.status.className = 'timer__status';
    if (modifier) {
      els.status.classList.add(`timer__status--${modifier}`);
    }
  }

  /**
   * Renders the lap list, highlighting best and worst laps.
   */
  function renderLaps() {
    // Update count
    const count = laps.length;
    els.lapCount.textContent = `${count} lap${count !== 1 ? 's' : ''}`;

    // Toggle empty state
    if (count > 0) {
      els.lapsSection.classList.add('laps--has-items');
    } else {
      els.lapsSection.classList.remove('laps--has-items');
    }

    // Find best/worst lap times (only meaningful with 2+ laps)
    let bestIdx = -1, worstIdx = -1;
    if (count >= 2) {
      let bestTime = Infinity, worstTime = -Infinity;
      laps.forEach((l, i) => {
        if (l.lapTime < bestTime)  { bestTime = l.lapTime; bestIdx = i; }
        if (l.lapTime > worstTime) { worstTime = l.lapTime; worstIdx = i; }
      });
      // Don't highlight if best === worst
      if (bestIdx === worstIdx) { bestIdx = -1; worstIdx = -1; }
    }

    // Build HTML
    els.lapsList.innerHTML = laps.map((lap, i) => {
      const lapNum = count - i; // Sequential numbering (oldest = 1)
      let cls = 'lap-item';
      if (i === bestIdx)  cls += ' lap-item--best';
      if (i === worstIdx) cls += ' lap-item--worst';

      return `
        <li class="${cls}" role="listitem">
          <span class="lap-item__number">Lap ${lapNum}</span>
          <div class="lap-item__times">
            <div class="lap-item__time-col">
              <span class="lap-item__label">Split</span>
              <span class="lap-item__split">${formatTime(lap.lapTime)}</span>
            </div>
            <div class="lap-item__time-col">
              <span class="lap-item__label">Total</span>
              <span class="lap-item__total">${formatTime(lap.totalTime)}</span>
            </div>
          </div>
        </li>`;
    }).join('');
  }

  /**
   * Formats milliseconds into HH:MM:SS.mmm string.
   * @param {number} ms
   * @returns {string}
   */
  function formatTime(ms) {
    const totalMs = Math.floor(ms);
    const h = Math.floor(totalMs / 3600000);
    const m = Math.floor((totalMs % 3600000) / 60000);
    const s = Math.floor((totalMs % 60000) / 1000);
    const ml = totalMs % 1000;
    return `${pad(h, 2)}:${pad(m, 2)}:${pad(s, 2)}.${pad(ml, 3)}`;
  }

  /**
   * Injects an SVG <defs> with a gradient for the ring progress stroke.
   */
  function injectRingGradient() {
    const svg = document.querySelector('.timer__ring-svg');
    if (!svg) return;

    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.innerHTML = `
      <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%"   stop-color="#a78bfa" />
        <stop offset="50%"  stop-color="#38bdf8" />
        <stop offset="100%" stop-color="#6ee7b7" />
      </linearGradient>`;
    svg.insertBefore(defs, svg.firstChild);

    // Now apply the gradient stroke
    els.ringProgress.style.stroke = 'url(#ringGrad)';
  }


  // ── Event Listeners ─────────────────────────────────

  els.btnStart.addEventListener('click', start);
  els.btnPause.addEventListener('click', pause);
  els.btnReset.addEventListener('click', reset);
  els.btnLap.addEventListener('click', lap);

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    // Ignore if user is typing in an input
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    switch (e.key.toLowerCase()) {
      case ' ':       // Space — start / pause toggle
        e.preventDefault();
        isRunning ? pause() : start();
        break;
      case 'r':       // R — reset
        reset();
        break;
      case 'l':       // L — lap
        lap();
        break;
    }
  });

  // Initialize controls state
  updateControls();

})();

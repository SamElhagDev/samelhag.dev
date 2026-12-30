// Live view of the NACA 0012 heat transfer solver: canvas drawing, controls, and statistics.
// The solver itself is heat-physics.js (window.HeatPhysics), which must load first; see its header
// for the model. site-interop.js calls HeatSimulation.init() on the /heatsimulation page.
(function () {
    'use strict';

    const physics = window.HeatPhysics;
    const { GRID_W, GRID_H, CELL, CHORD, PIVOT_COL, RHO, CP, MU, SPEED_OF_SOUND } = physics;
    const { buildFlow, stableTimeStep, step, nusselt, toWorld } = physics;

    const READOUT_HINT = 'Point at or touch the canvas to see the temperature';

    window.HeatSimulation = {
        physics,
        _animationId: null,
        _canvas: null,
        _observer: null,
        _showControls: null,

        dispose: function () {
            if (this._animationId) {
                cancelAnimationFrame(this._animationId);
                this._animationId = null;
            }
            if (this._observer) {
                this._observer.disconnect();
                this._observer = null;
            }
            this._canvas = null;
        },

        /**
         * Starts the simulation on #simulationCanvas. Safe to call repeatedly: a running instance on the same canvas is
         * kept, and its values are written back to the controls, which navigation resets to the server's defaults.
         */
        init: function () {
            const canvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('simulationCanvas'));
            if (!canvas) return;
            if (canvas === this._canvas && this._animationId) {
                this._showControls();
                return;
            }
            this.dispose();
            this._canvas = canvas;

            const ctx = canvas.getContext('2d');
            const width = canvas.width;
            const height = canvas.height;
            const px = width / GRID_W;               // canvas pixels per grid cell
            // Line widths, tracer speed, and the equation overlay were laid out for a 2800 px wide canvas.
            const scale = width / 2800;
            const self = this;

            // From the sliders, because a browser can restore their last positions on reload.
            const sliderValue = function (id, fallback) {
                const slider = /** @type {HTMLInputElement | null} */ (document.getElementById(id));
                return slider ? parseFloat(slider.value) : fallback;
            };
            const params = {
                alpha: sliderValue('alphaSlider', 0.25),
                airspeed: sliderValue('airspeedSlider', 50),
                surfaceTemp: sliderValue('tempSlider', 500),
                ambientTemp: 288,
                angleOfAttack: sliderValue('aoaSlider', 5),
                paused: false,
                showMath: false,
                showStreamlines: true,
            };

            const STEP_BUDGET_MS = 9;                // solver time per animation frame
            const MAX_STEPS_PER_FRAME = 400;
            // Tracers follow the steady streamlines; their on-screen speed is scaled for visibility
            // (proportional to the local speed, not to simulated time).
            const TRACER_PX_PER_MPS = 0.08 * scale;

            const N = GRID_W * GRID_H;
            let theta = new Float64Array(N);
            let thetaNext = new Float64Array(N);
            let flow = null;
            let simTime = 0;
            let dt = 0;
            let pendingAoA = null;
            let pendingFrames = 0;   // lets the "Solving…" message paint before the solve blocks
            let particles = [];

            const imageData = ctx.createImageData(width, height);
            // One 32-bit write per pixel (RGBA bytes in little-endian order) instead of four byte writes.
            const pixels = new Uint32Array(imageData.data.buffer);

            const els = {
                hover: document.getElementById('hoverTemp'),
                heatFlux: document.getElementById('heatFlux'),
                nusselt: document.getElementById('nusselt'),
                peclet: document.getElementById('peclet'),
                reynolds: document.getElementById('reynolds'),
                lift: document.getElementById('liftCoefficient'),
                simTime: document.getElementById('simTime'),
                mach: document.getElementById('machValue'),
            };

            function temperature(t) {
                return params.ambientTemp + t * (params.surfaceTemp - params.ambientTemp);
            }

            function resetTemperature() {
                theta.fill(0);
                thetaNext.fill(0);
                for (let idx = 0; idx < N; idx++) {
                    if (flow.mask[idx]) { theta[idx] = 1; thetaNext[idx] = 1; }
                }
                simTime = 0;
            }

            function spawn(p, anywhere) {
                p.x = Math.random() * width * (anywhere ? 1 : 0.04);
                p.y = Math.random() * height;
                p.trail = [];
            }

            function setAngleOfAttack(aoa) {
                params.angleOfAttack = aoa;
                flow = buildFlow(aoa);
                resetTemperature();
                particles.forEach(function (p) { spawn(p, true); });
                updateTimeStep();
            }

            function updateTimeStep() {
                dt = stableTimeStep(flow, params.airspeed, params.alpha);
            }

            // ── Temperature readout, under a mouse or a finger ──
            if (els.hover) {
                const readTemperature = function (e) {
                    const rect = canvas.getBoundingClientRect();
                    const j = Math.floor((e.clientX - rect.left) / rect.width * GRID_W);
                    const i = Math.floor((e.clientY - rect.top) / rect.height * GRID_H);
                    if (!flow || i < 0 || i >= GRID_H || j < 0 || j >= GRID_W) return;

                    const idx = i * GRID_W + j;
                    const T = temperature(theta[idx]);
                    const a = params.angleOfAttack * Math.PI / 180;
                    const le = toWorld(0, 0, a);
                    const x = (j + 0.5 - PIVOT_COL) * CELL - le[0];
                    const y = (GRID_H / 2 - (i + 0.5)) * CELL - le[1];
                    const speed = params.airspeed * Math.hypot(flow.u[idx], flow.v[idx]);
                    const where = flow.mask[idx]
                        ? 'inside the airfoil'
                        : '|V| = ' + speed.toFixed(0) + ' m/s';
                    els.hover.textContent = 'T = ' + T.toFixed(1) + ' K (' + (T - 273.15).toFixed(1) + ' °C) · x = ' +
                        x.toFixed(2) + ' m, y = ' + y.toFixed(2) + ' m from the leading edge · ' + where;
                };
                canvas.addEventListener('pointerdown', readTemperature);
                canvas.addEventListener('pointermove', readTemperature);
                canvas.addEventListener('pointerleave', function (e) {
                    // Lifting a finger also ends in pointerleave; keep that reading on screen.
                    if (e.pointerType === 'mouse') els.hover.textContent = READOUT_HINT;
                });
            }

            // ── Rendering ──
            function render() {
                for (let i = 0; i < GRID_H; i++) {
                    for (let j = 0; j < GRID_W; j++) {
                        const t = Math.max(0, Math.min(1, theta[i * GRID_W + j]));
                        let r, g, b;
                        if (t < 0.25) { r = 0; g = 255 * t / 0.25; b = 255; }
                        else if (t < 0.5) { r = 0; g = 255; b = 255 * (1 - (t - 0.25) / 0.25); }
                        else if (t < 0.75) { r = 255 * (t - 0.5) / 0.25; g = 255; b = 0; }
                        else { r = 255; g = 255 * (1 - (t - 0.75) / 0.25); b = 0; }
                        const rgba = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;

                        const x0 = Math.floor(j * px), y0 = Math.floor(i * px);
                        const x1 = Math.min(width, Math.floor((j + 1) * px));
                        const y1 = Math.min(height, Math.floor((i + 1) * px));
                        for (let y = y0; y < y1; y++) {
                            const row = y * width;
                            pixels.fill(rgba, row + x0, row + x1);
                        }
                    }
                }
                ctx.putImageData(imageData, 0, 0);   // one upload per frame instead of a fillRect per cell

                if (params.showStreamlines) drawTracers();
                drawOutline();
                if (params.showMath) drawEquationOverlay();
            }

            function drawTracers() {
                ctx.lineWidth = 2 * scale;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.strokeStyle = 'rgba(200, 230, 255, 0.5)';
                ctx.fillStyle = 'rgba(220, 240, 255, 0.85)';
                particles.forEach(function (p) {
                    if (p.trail.length > 1) {
                        ctx.beginPath();
                        ctx.moveTo(p.trail[0].x, p.trail[0].y);
                        for (let k = 1; k < p.trail.length; k++) ctx.lineTo(p.trail[k].x, p.trail[k].y);
                        ctx.stroke();
                    }
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, 3 * scale, 0, Math.PI * 2);
                    ctx.fill();
                });
            }

            // The panel geometry the flow was solved on, drawn over the staircase mask.
            function drawOutline() {
                const p = flow.panels;
                const toCanvas = function (X, Y) {
                    return [(X / CELL + PIVOT_COL) * px, (GRID_H / 2 - Y / CELL) * px];
                };
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
                ctx.lineWidth = 3 * scale;
                ctx.beginPath();
                let start = toCanvas(p.x1[0], p.y1[0]);
                ctx.moveTo(start[0], start[1]);
                for (let k = 1; k < p.n; k++) {
                    const c = toCanvas(p.x1[k], p.y1[k]);
                    ctx.lineTo(c[0], c[1]);
                }
                ctx.closePath();
                ctx.stroke();
            }

            function drawEquationOverlay() {
                ctx.save();
                ctx.scale(scale, scale);
                const theme = window.siteTheme;
                const accent = theme.color('--bc-accent');
                const heading = theme.color('--bc-accent-light');
                const primary = theme.color('--bc-text-primary');
                const label = theme.color('--bc-text-secondary');
                const body = theme.color('--bc-text-body');
                const mono = theme.color('--font-mono');
                ctx.fillStyle = theme.rgba('--bc-bg-deep', 0.92);
                ctx.fillRect(30, 30, 1180, 560);
                ctx.strokeStyle = accent;
                ctx.lineWidth = 3;
                ctx.strokeRect(30, 30, 1180, 560);

                ctx.fillStyle = heading;
                ctx.font = 'bold 40px ' + mono;
                ctx.fillText('GOVERNING EQUATION', 70, 90);
                ctx.fillStyle = primary;
                ctx.font = 'bold 38px ' + mono;
                ctx.fillText('∂T/∂t + u·∂T/∂x + v·∂T/∂y = α·∇²T', 70, 150);

                ctx.strokeStyle = accent;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(70, 180);
                ctx.lineTo(1170, 180);
                ctx.stroke();

                ctx.fillStyle = heading;
                ctx.font = 'bold 32px ' + mono;
                ctx.fillText('EXPLICIT EULER, i → x, j → y', 70, 230);
                ctx.fillStyle = primary;
                ctx.font = '28px ' + mono;
                ctx.fillText('T[i,j]ⁿ⁺¹ = T[i,j]ⁿ + Δt · {', 70, 280);
                ctx.fillStyle = label;
                ctx.fillText('  Diffusion:', 100, 320);
                ctx.fillStyle = body;
                ctx.font = '26px ' + mono;
                ctx.fillText('α·[(T[i+1,j] − 2T[i,j] + T[i−1,j])/Δx²', 120, 360);
                ctx.fillText('   + (T[i,j+1] − 2T[i,j] + T[i,j−1])/Δy²]', 120, 395);
                ctx.fillStyle = label;
                ctx.font = '28px ' + mono;
                ctx.fillText('  Convection (upwind):', 100, 440);
                ctx.fillStyle = body;
                ctx.font = '26px ' + mono;
                ctx.fillText('− u·Δₓ T/Δx − v·Δᵧ T/Δy', 120, 475);
                ctx.fillStyle = primary;
                ctx.font = '28px ' + mono;
                ctx.fillText('}', 70, 515);

                ctx.fillStyle = heading;
                ctx.font = 'bold 24px ' + mono;
                ctx.fillText('α = ' + params.alpha.toFixed(2) + ' m²/s  |  Δt = ' + (dt * 1e6).toFixed(2) +
                    ' µs  |  Δx = ' + (CELL * 1000).toFixed(2) + ' mm  |  ' + GRID_W + ' × ' + GRID_H, 70, 560);
                ctx.restore();
            }

            // ── Statistics, all derived from the current solution ──
            function updateStats() {
                const Nu = nusselt(theta, flow);
                const kEff = RHO * CP * params.alpha;
                const q = Nu * kEff * (params.surfaceTemp - params.ambientTemp) / CHORD;
                const Pe = params.airspeed * CHORD / params.alpha;
                const Re = RHO * params.airspeed * CHORD / MU;

                if (els.heatFlux) els.heatFlux.textContent = (q / 1e3).toFixed(0) + ' kW/m²';
                if (els.nusselt) els.nusselt.textContent = Nu.toFixed(1);
                if (els.peclet) els.peclet.textContent = Pe.toFixed(0);
                if (els.reynolds) els.reynolds.textContent = Re.toExponential(2);
                if (els.lift) els.lift.textContent = flow.cl.toFixed(3);
                if (els.simTime) els.simTime.textContent = (simTime * 1000).toFixed(1) + ' ms';
            }

            function advanceTracers() {
                particles.forEach(function (p) {
                    const i = Math.floor(p.y / px);
                    const j = Math.floor(p.x / px);
                    const idx = i * GRID_W + j;
                    if (i < 0 || i >= GRID_H || j < 0 || j >= GRID_W || flow.mask[idx]) {
                        spawn(p, false);
                        return;
                    }
                    p.trail.push({ x: p.x, y: p.y });
                    if (p.trail.length > 40) p.trail.shift();
                    p.x += flow.u[idx] * params.airspeed * TRACER_PX_PER_MPS;
                    p.y -= flow.v[idx] * params.airspeed * TRACER_PX_PER_MPS;   // canvas y points down
                });
            }

            // Work stops while neither the canvas nor the statistics are on screen, and a paused picture is
            // redrawn only after a control changes it.
            const statsList = document.querySelector('.sim-stats');
            const onScreen = new Set([/** @type {Element} */ (canvas)]);      // assume visible until the observer reports
            this._observer = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting) onScreen.add(entry.target); else onScreen.delete(entry.target);
                });
            });
            this._observer.observe(canvas);
            if (statsList) this._observer.observe(statsList);

            let needsDraw = true;
            const controls = document.querySelector('.sim-panel');
            if (controls) {
                ['input', 'click'].forEach(function (type) {
                    controls.addEventListener(type, function () { needsDraw = true; });
                });
            }

            function animate() {
                // Enhanced navigation swaps the page without a reload; stop once our canvas is gone.
                if (!canvas.isConnected) {
                    if (self._canvas === canvas) self.dispose();
                    return;
                }
                self._animationId = requestAnimationFrame(animate);
                if (onScreen.size === 0) return;
                if (pendingAoA !== null && pendingFrames-- <= 0) {
                    needsDraw = true;
                    setAngleOfAttack(pendingAoA);
                    pendingAoA = null;
                    if (els.hover) els.hover.textContent = READOUT_HINT;
                }
                if (!params.paused) {
                    const start = performance.now();
                    let steps = 0;
                    do {
                        const out = step(theta, thetaNext, flow, params.airspeed, params.alpha, dt);
                        thetaNext = theta;
                        theta = out;
                        simTime += dt;
                        steps++;
                    } while (steps < MAX_STEPS_PER_FRAME && performance.now() - start < STEP_BUDGET_MS);
                    advanceTracers();
                } else if (!needsDraw) {
                    return;
                }
                needsDraw = false;
                render();
                updateStats();
            }

            // ── Controls ──
            const showSliders = [];
            function bindSlider(id, outputId, format, current, onChange) {
                const slider = /** @type {HTMLInputElement | null} */ (document.getElementById(id));
                if (!slider) return;
                const label = function (value) {
                    const output = document.getElementById(outputId);
                    if (output) output.textContent = format(value);
                };
                slider.addEventListener('input', function () {
                    const value = parseFloat(slider.value);
                    label(value);
                    onChange(value);
                });
                showSliders.push(function () {
                    slider.value = String(current());
                    label(current());
                });
            }

            function showMach() {
                if (els.mach) els.mach.textContent = 'Mach ' + (params.airspeed / SPEED_OF_SOUND).toFixed(2);
            }

            // Diffusivity and airspeed change the transport, not the geometry: the field keeps evolving.
            bindSlider('alphaSlider', 'alphaValue', function (x) { return x.toFixed(2); }, function () { return params.alpha; }, function (x) {
                params.alpha = x;
                updateTimeStep();
            });
            bindSlider('airspeedSlider', 'airspeedValue', String, function () { return params.airspeed; }, function (x) {
                params.airspeed = x;
                updateTimeStep();
                showMach();
            });
            // θ is independent of the wall temperature, so only the colour scale and readouts change.
            bindSlider('tempSlider', 'tempValue', String, function () { return params.surfaceTemp; }, function (x) { params.surfaceTemp = x; });
            // A new angle means new geometry. The panel solve takes about half a second, so the label
            // tracks the drag and the flow is re-solved (and the field restarted) when the slider is released.
            bindSlider('aoaSlider', 'aoaValue', String, function () { return pendingAoA ?? params.angleOfAttack; }, function () { });
            const aoaSlider = /** @type {HTMLInputElement | null} */ (document.getElementById('aoaSlider'));
            if (aoaSlider) {
                aoaSlider.addEventListener('change', function () {
                    pendingAoA = parseFloat(aoaSlider.value);
                    pendingFrames = 1;
                    if (els.hover) els.hover.textContent = 'Solving the flow at ' + pendingAoA + '°…';
                });
            }

            const pauseBtn = document.getElementById('pauseBtn');
            const toggleMathBtn = document.getElementById('toggleMathBtn');
            const toggleStreamBtn = document.getElementById('toggleStreamBtn');
            function showButtons() {
                if (pauseBtn) pauseBtn.textContent = params.paused ? 'Resume' : 'Pause';
                if (toggleMathBtn) toggleMathBtn.setAttribute('aria-pressed', String(params.showMath));
                if (toggleStreamBtn) toggleStreamBtn.setAttribute('aria-pressed', String(params.showStreamlines));
            }

            if (pauseBtn) {
                pauseBtn.addEventListener('click', function () {
                    params.paused = !params.paused;
                    showButtons();
                });
            }
            const resetBtn = document.getElementById('resetBtn');
            if (resetBtn) resetBtn.addEventListener('click', resetTemperature);
            if (toggleMathBtn) {
                toggleMathBtn.addEventListener('click', function () {
                    params.showMath = !params.showMath;
                    showButtons();
                });
            }
            if (toggleStreamBtn) {
                toggleStreamBtn.addEventListener('click', function () {
                    params.showStreamlines = !params.showStreamlines;
                    showButtons();
                });
            }

            for (let k = 0; k < 300; k++) {
                const p = {};
                spawn(p, true);
                particles.push(p);
            }
            this._showControls = function () {
                showSliders.forEach(function (show) { show(); });
                showButtons();
                showMach();
                needsDraw = true;   // the statistics were reset too
            };
            this._showControls();
            setAngleOfAttack(params.angleOfAttack);
            animate();
        },
    };

})();

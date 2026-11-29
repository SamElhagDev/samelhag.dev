// Transient heat transfer around a NACA 0012 airfoil.
//
// Model (all SI, chord c = 1 m):
//   Flow:  steady, inviscid, incompressible potential flow from a Hess–Smith panel method
//          (constant-strength source panels + one uniform vortex strength, Kutta condition at the TE).
//   Heat:  ∂θ/∂t + u·∇θ = α ∇²θ for the dimensionless temperature θ = (T − T∞) / (Ts − T∞),
//          explicit Euler in time, first-order upwind convection, central-difference diffusion.
//   Wall:  every grid cell inside the airfoil is held at θ = 1 (a staircase boundary).
//
// Temperature is a passive scalar with constant properties, so the problem is linear in θ and the
// surface-temperature slider only rescales the result; it never changes the solution itself.
(function () {
    'use strict';

    // ── Grid and geometry ──────────────────────────────────────────────────
    const GRID_W = 560;
    const GRID_H = 240;
    const CHORD = 1.0;                       // m
    const CHORD_CELLS = 336;                 // cells along the chord at α = 0
    const CELL = CHORD / CHORD_CELLS;        // grid spacing h = Δx = Δy [m]
    const LE_COL = 84;                       // leading edge column at α = 0
    const PIVOT_COL = LE_COL + 0.25 * CHORD_CELLS; // the airfoil rotates about its quarter chord
    const CENTER_ROW = GRID_H / 2;
    const PANELS_PER_SIDE = 60;

    // Air at 288 K, 1 atm
    const RHO = 1.225;          // kg/m³
    const CP = 1005;            // J/(kg·K)
    const MU = 1.81e-5;         // Pa·s
    const SPEED_OF_SOUND = 340.3; // m/s

    const CFL_SAFETY = 0.9;

    /** NACA 4-digit half-thickness at chordwise position x ∈ [0, 1] (chord units). */
    function nacaHalfThickness(x, t) {
        if (x < 0 || x > 1) return 0;
        return 5 * t * (0.2969 * Math.sqrt(x) - 0.1260 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1015 * x * x * x * x);
    }

    /** World coordinates (m, y up, origin at the quarter-chord pivot) of grid cell (row i, col j). */
    function cellCenter(i, j) {
        return [(j + 0.5 - PIVOT_COL) * CELL, (CENTER_ROW - (i + 0.5)) * CELL];
    }

    /** Body coordinates (x from LE to TE in chord units) of a world point, for angle of attack a [rad]. */
    function toBody(X, Y, a) {
        const c = Math.cos(a), s = Math.sin(a);
        return [(X * c - Y * s) / CHORD + 0.25, (X * s + Y * c) / CHORD];
    }

    /** Body point → world point. A positive angle of attack pitches the nose up. */
    function toWorld(xb, yb, a) {
        const c = Math.cos(a), s = Math.sin(a);
        const x = (xb - 0.25) * CHORD, y = yb * CHORD;
        return [x * c + y * s, -x * s + y * c];
    }

    // ── Panel method ───────────────────────────────────────────────────────

    /**
     * Panel nodes ordered clockwise: trailing edge → lower surface → leading edge → upper surface → trailing edge.
     * Cosine spacing clusters panels at the leading and trailing edges. The TE is closed to a single point.
     */
    function buildPanels(aoaRad) {
        const nodes = [];
        for (let k = PANELS_PER_SIDE; k >= 0; k--) {
            const x = 0.5 * (1 - Math.cos(Math.PI * k / PANELS_PER_SIDE));
            nodes.push([x, k === PANELS_PER_SIDE ? 0 : -nacaHalfThickness(x, 0.12)]);
        }
        for (let k = 1; k <= PANELS_PER_SIDE; k++) {
            const x = 0.5 * (1 - Math.cos(Math.PI * k / PANELS_PER_SIDE));
            nodes.push([x, k === PANELS_PER_SIDE ? 0 : nacaHalfThickness(x, 0.12)]);
        }

        const n = nodes.length - 1;
        const p = {
            n,
            x1: new Float64Array(n), y1: new Float64Array(n),
            tx: new Float64Array(n), ty: new Float64Array(n),
            nx: new Float64Array(n), ny: new Float64Array(n),
            len: new Float64Array(n),
            xc: new Float64Array(n), yc: new Float64Array(n),
            perimeter: 0,
        };
        for (let k = 0; k < n; k++) {
            const [xa, ya] = toWorld(nodes[k][0], nodes[k][1], aoaRad);
            const [xb, yb] = toWorld(nodes[k + 1][0], nodes[k + 1][1], aoaRad);
            const len = Math.hypot(xb - xa, yb - ya);
            p.x1[k] = xa; p.y1[k] = ya;
            p.len[k] = len;
            p.tx[k] = (xb - xa) / len; p.ty[k] = (yb - ya) / len;
            p.nx[k] = -p.ty[k]; p.ny[k] = p.tx[k];   // outward for clockwise ordering
            p.xc[k] = 0.5 * (xa + xb); p.yc[k] = 0.5 * (ya + yb);
            p.perimeter += len;
        }
        return p;
    }

    /**
     * Velocity induced at (px, py) by panel k with unit source strength (out[0], out[1]) and unit
     * clockwise vortex strength (out[2], out[3]). Closed-form integrals in panel-local coordinates.
     */
    function panelInfluence(p, k, px, py, out) {
        const dx = px - p.x1[k], dy = py - p.y1[k];
        const xi = dx * p.tx[k] + dy * p.ty[k];
        const eta = dx * p.nx[k] + dy * p.ny[k];
        const l = p.len[k];
        const r1sq = xi * xi + eta * eta;
        const r2sq = (xi - l) * (xi - l) + eta * eta;
        const halfLog = 0.25 / Math.PI * Math.log(r1sq / r2sq);              // ln(r1/r2) / 2π
        const angle = 0.5 / Math.PI * Math.atan2(eta * l, xi * (xi - l) + eta * eta); // (θ2 − θ1) / 2π
        const tx = p.tx[k], ty = p.ty[k], nx = p.nx[k], ny = p.ny[k];
        out[0] = halfLog * tx + angle * nx;    // source, local (u, w) = (halfLog, angle)
        out[1] = halfLog * ty + angle * ny;
        out[2] = angle * tx - halfLog * nx;    // vortex, local (u, w) = (angle, −halfLog)
        out[3] = angle * ty - halfLog * ny;
    }

    /** Solves A·x = b in place by Gaussian elimination with partial pivoting. */
    function solveLinear(A, b) {
        const n = b.length;
        for (let col = 0; col < n; col++) {
            let pivot = col;
            for (let r = col + 1; r < n; r++) {
                if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
            }
            [A[col], A[pivot]] = [A[pivot], A[col]];
            [b[col], b[pivot]] = [b[pivot], b[col]];
            for (let r = col + 1; r < n; r++) {
                const f = A[r][col] / A[col][col];
                if (f === 0) continue;
                for (let c = col; c < n; c++) A[r][c] -= f * A[col][c];
                b[r] -= f * b[col];
            }
        }
        const x = new Float64Array(n);
        for (let r = n - 1; r >= 0; r--) {
            let sum = b[r];
            for (let c = r + 1; c < n; c++) sum -= A[r][c] * x[c];
            x[r] = sum / A[r][r];
        }
        return x;
    }

    /**
     * Hess–Smith solution for a unit freestream along +x: source strengths σ, vortex strength γ,
     * and the lift coefficient from Kutta–Joukowski (Cl = 2Γ / (U∞ c)).
     */
    function solvePanels(p) {
        const n = p.n;
        const A = Array.from({ length: n + 1 }, () => new Float64Array(n + 1));
        const b = new Float64Array(n + 1);
        const v = new Float64Array(4);
        // Tangential influence on the first and last panels, for the Kutta condition.
        const kuttaSource = new Float64Array(n);
        let kuttaVortex = 0;

        for (let i = 0; i < n; i++) {
            for (let j = 0; j < n; j++) {
                if (i === j) {
                    // On-panel limits, approached from the outside: source w = ½, vortex u = ½.
                    v[0] = 0.5 * p.nx[j]; v[1] = 0.5 * p.ny[j];
                    v[2] = 0.5 * p.tx[j]; v[3] = 0.5 * p.ty[j];
                } else {
                    panelInfluence(p, j, p.xc[i], p.yc[i], v);
                }
                A[i][j] = v[0] * p.nx[i] + v[1] * p.ny[i];
                A[i][n] += v[2] * p.nx[i] + v[3] * p.ny[i];
                if (i === 0 || i === n - 1) {
                    kuttaSource[j] += v[0] * p.tx[i] + v[1] * p.ty[i];
                    kuttaVortex += v[2] * p.tx[i] + v[3] * p.ty[i];
                }
            }
            b[i] = -p.nx[i];   // −U∞·n with U∞ = (1, 0)
        }

        // Kutta: the flow leaves the TE smoothly, so tangential speeds on the two TE panels match.
        for (let j = 0; j < n; j++) A[n][j] = kuttaSource[j];
        A[n][n] = kuttaVortex;
        b[n] = -(p.tx[0] + p.tx[n - 1]);

        const x = solveLinear(A, b);
        const gamma = x[n];
        return { sigma: x.subarray(0, n), gamma, cl: 2 * gamma * p.perimeter / CHORD };
    }

    /**
     * Unit-freestream velocity on every grid cell, the solid mask, and the lift coefficient.
     * Velocities scale linearly with airspeed, so this only reruns when the angle of attack changes.
     */
    function buildFlow(aoaDeg) {
        const a = aoaDeg * Math.PI / 180;
        const panels = buildPanels(a);
        const sol = solvePanels(panels);
        const N = GRID_W * GRID_H;
        const u = new Float32Array(N), v = new Float32Array(N);
        const mask = new Uint8Array(N);
        const inf = new Float64Array(4);
        let maxU = 0, maxV = 0;

        for (let i = 0; i < GRID_H; i++) {
            for (let j = 0; j < GRID_W; j++) {
                const idx = i * GRID_W + j;
                const [X, Y] = cellCenter(i, j);
                const [xb, yb] = toBody(X, Y, a);
                if (xb >= 0 && xb <= 1 && Math.abs(yb) <= nacaHalfThickness(xb, 0.12)) {
                    mask[idx] = 1;
                    continue;
                }
                let ux = 1, vy = 0;
                for (let k = 0; k < panels.n; k++) {
                    panelInfluence(panels, k, X, Y, inf);
                    ux += sol.sigma[k] * inf[0] + sol.gamma * inf[2];
                    vy += sol.sigma[k] * inf[1] + sol.gamma * inf[3];
                }
                u[idx] = ux; v[idx] = vy;
                if (Math.abs(ux) > maxU) maxU = Math.abs(ux);
                if (Math.abs(vy) > maxV) maxV = Math.abs(vy);
            }
        }
        return { u, v, mask, cl: sol.cl, maxU, maxV, perimeter: panels.perimeter, panels };
    }

    /** Largest stable explicit time step for the given airspeed and diffusivity. */
    function stableTimeStep(flow, airspeed, alpha) {
        const rate = 4 * alpha / (CELL * CELL) + airspeed * (flow.maxU + flow.maxV) / CELL;
        return CFL_SAFETY / rate;
    }

    /** One explicit Euler step. Returns the array that now holds the new field. */
    function step(theta, next, flow, airspeed, alpha, dt) {
        const { u, v, mask } = flow;
        const W = GRID_W;
        const diff = alpha / (CELL * CELL);
        const adv = airspeed / CELL;

        for (let i = 1; i < GRID_H - 1; i++) {
            const row = i * W;
            for (let j = 1; j < W - 1; j++) {
                const idx = row + j;
                if (mask[idx]) { next[idx] = 1; continue; }
                const t = theta[idx];
                const tL = theta[idx - 1], tR = theta[idx + 1];
                const tUp = theta[idx - W], tDown = theta[idx + W];   // row above = +y
                const ux = u[idx], vy = v[idx];
                const dTx = ux > 0 ? t - tL : tR - t;
                const dTy = vy > 0 ? t - tDown : tUp - t;
                next[idx] = t + dt * (diff * (tL + tR + tUp + tDown - 4 * t) - adv * (ux * dTx + vy * dTy));
            }
            next[row + W - 1] = next[row + W - 2];   // outlet: zero gradient
        }
        // Inlet column, top and bottom rows stay at θ = 0 (freestream temperature).
        return next;
    }

    /**
     * Surface-averaged Nusselt number Nu = h̄ c / k from the wall-normal gradient on the staircase
     * boundary. Each air–solid face carries k (Ts − T)/h through a face of length h, so h cancels.
     */
    function nusselt(theta, flow) {
        const { mask } = flow;
        const W = GRID_W;
        let sum = 0;
        for (let i = 1; i < GRID_H - 1; i++) {
            for (let j = 1; j < W - 1; j++) {
                const idx = i * W + j;
                if (mask[idx]) continue;
                const faces = mask[idx - 1] + mask[idx + 1] + mask[idx - W] + mask[idx + W];
                if (faces) sum += faces * (1 - theta[idx]);
            }
        }
        return sum * CHORD / flow.perimeter;
    }

    const physics = {
        GRID_W, GRID_H, CELL, CHORD, RHO, CP, MU,
        nacaHalfThickness, buildPanels, solvePanels, buildFlow, stableTimeStep, step, nusselt, toWorld,
    };

    // ── Browser front end ──────────────────────────────────────────────────
    const root = typeof window !== 'undefined' ? window : globalThis;

    root.HeatSimulation = {
        physics,
        _animationId: null,
        _canvas: null,

        dispose: function () {
            if (this._animationId) {
                cancelAnimationFrame(this._animationId);
                this._animationId = null;
            }
            this._canvas = null;
        },

        /** Starts the simulation on #simulationCanvas. Safe to call repeatedly: a running instance on the same canvas is kept. */
        init: function () {
            const canvas = document.getElementById('simulationCanvas');
            if (!canvas || (canvas === this._canvas && this._animationId)) return;
            this.dispose();
            this._canvas = canvas;

            const ctx = canvas.getContext('2d');
            const width = canvas.width;
            const height = canvas.height;
            const px = width / GRID_W;               // canvas pixels per grid cell
            // Line widths, tracer speed, and the equation overlay were laid out for a 2800 px wide canvas.
            const scale = width / 2800;
            const self = this;

            const params = {
                alpha: 0.25,
                airspeed: 50,
                surfaceTemp: 500,
                ambientTemp: 288,
                angleOfAttack: 5,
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

            // ── Hover readout ──
            if (els.hover) {
                canvas.addEventListener('mousemove', function (e) {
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
                });
                canvas.addEventListener('mouseleave', function () {
                    els.hover.textContent = 'Hover over the canvas to see the temperature';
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
                const mono = '"IBM Plex Mono", "Courier New", monospace';
                ctx.fillStyle = 'rgba(14, 12, 10, 0.92)';
                ctx.fillRect(30, 30, 1180, 560);
                ctx.strokeStyle = '#c8743c';
                ctx.lineWidth = 3;
                ctx.strokeRect(30, 30, 1180, 560);

                ctx.fillStyle = '#e0925a';
                ctx.font = 'bold 40px ' + mono;
                ctx.fillText('GOVERNING EQUATION', 70, 90);
                ctx.fillStyle = '#f5ede0';
                ctx.font = 'bold 38px ' + mono;
                ctx.fillText('∂T/∂t + u·∂T/∂x + v·∂T/∂y = α·∇²T', 70, 150);

                ctx.strokeStyle = '#c8743c';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(70, 180);
                ctx.lineTo(1170, 180);
                ctx.stroke();

                ctx.fillStyle = '#e0925a';
                ctx.font = 'bold 32px ' + mono;
                ctx.fillText('EXPLICIT EULER, i → x, j → y', 70, 230);
                ctx.fillStyle = '#f5ede0';
                ctx.font = '28px ' + mono;
                ctx.fillText('T[i,j]ⁿ⁺¹ = T[i,j]ⁿ + Δt · {', 70, 280);
                ctx.fillStyle = '#a89070';
                ctx.fillText('  Diffusion:', 100, 320);
                ctx.fillStyle = '#cdbfac';
                ctx.font = '26px ' + mono;
                ctx.fillText('α·[(T[i+1,j] − 2T[i,j] + T[i−1,j])/Δx²', 120, 360);
                ctx.fillText('   + (T[i,j+1] − 2T[i,j] + T[i,j−1])/Δy²]', 120, 395);
                ctx.fillStyle = '#a89070';
                ctx.font = '28px ' + mono;
                ctx.fillText('  Convection (upwind):', 100, 440);
                ctx.fillStyle = '#cdbfac';
                ctx.font = '26px ' + mono;
                ctx.fillText('− u·Δₓ T/Δx − v·Δᵧ T/Δy', 120, 475);
                ctx.fillStyle = '#f5ede0';
                ctx.font = '28px ' + mono;
                ctx.fillText('}', 70, 515);

                ctx.fillStyle = '#d4a574';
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

            function animate() {
                // Enhanced navigation swaps the page without a reload; stop once our canvas is gone.
                if (!canvas.isConnected) {
                    if (self._canvas === canvas) self.dispose();
                    return;
                }
                if (pendingAoA !== null && pendingFrames-- <= 0) {
                    setAngleOfAttack(pendingAoA);
                    pendingAoA = null;
                    if (els.hover) els.hover.textContent = 'Hover over the canvas to see the temperature';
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
                }
                render();
                updateStats();
                self._animationId = requestAnimationFrame(animate);
            }

            // ── Controls ──
            function bindSlider(id, outputId, format, onChange) {
                const slider = document.getElementById(id);
                if (!slider) return;
                slider.addEventListener('input', function (e) {
                    const value = parseFloat(e.target.value);
                    const output = document.getElementById(outputId);
                    if (output) output.textContent = format(value);
                    onChange(value);
                });
            }

            function showMach() {
                if (els.mach) els.mach.textContent = 'Mach ' + (params.airspeed / SPEED_OF_SOUND).toFixed(2);
            }

            // Diffusivity and airspeed change the transport, not the geometry: the field keeps evolving.
            bindSlider('alphaSlider', 'alphaValue', function (x) { return x.toFixed(2); }, function (x) {
                params.alpha = x;
                updateTimeStep();
            });
            bindSlider('airspeedSlider', 'airspeedValue', String, function (x) {
                params.airspeed = x;
                updateTimeStep();
                showMach();
            });
            // θ is independent of the wall temperature, so only the colour scale and readouts change.
            bindSlider('tempSlider', 'tempValue', String, function (x) { params.surfaceTemp = x; });
            // A new angle means new geometry. The panel solve takes about half a second, so the label
            // tracks the drag and the flow is re-solved (and the field restarted) when the slider is released.
            bindSlider('aoaSlider', 'aoaValue', String, function () { });
            const aoaSlider = document.getElementById('aoaSlider');
            if (aoaSlider) {
                aoaSlider.addEventListener('change', function (e) {
                    pendingAoA = parseFloat(e.target.value);
                    pendingFrames = 1;
                    if (els.hover) els.hover.textContent = 'Solving the flow at ' + pendingAoA + '°…';
                });
            }

            function setPressed(button, pressed) {
                button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
            }

            const pauseBtn = document.getElementById('pauseBtn');
            if (pauseBtn) {
                pauseBtn.addEventListener('click', function () {
                    params.paused = !params.paused;
                    pauseBtn.textContent = params.paused ? 'Resume' : 'Pause';
                });
            }
            const resetBtn = document.getElementById('resetBtn');
            if (resetBtn) resetBtn.addEventListener('click', resetTemperature);
            const toggleMathBtn = document.getElementById('toggleMathBtn');
            if (toggleMathBtn) {
                toggleMathBtn.addEventListener('click', function () {
                    params.showMath = !params.showMath;
                    setPressed(toggleMathBtn, params.showMath);
                });
            }
            const toggleStreamBtn = document.getElementById('toggleStreamBtn');
            if (toggleStreamBtn) {
                toggleStreamBtn.addEventListener('click', function () {
                    params.showStreamlines = !params.showStreamlines;
                    setPressed(toggleStreamBtn, params.showStreamlines);
                });
            }

            for (let k = 0; k < 300; k++) {
                const p = {};
                spawn(p, true);
                particles.push(p);
            }
            showMach();
            setAngleOfAttack(params.angleOfAttack);
            animate();
        },
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = physics;
})();

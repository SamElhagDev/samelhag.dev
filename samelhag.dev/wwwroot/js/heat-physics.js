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
//
// This file is the solver only, shared by the browser (window.HeatPhysics, drawn by heatSimulation.js)
// and Node (tests/simulation/validate.cjs). It touches no DOM.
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
        GRID_W, GRID_H, CELL, CHORD, PIVOT_COL, RHO, CP, MU, SPEED_OF_SOUND,
        nacaHalfThickness, buildPanels, solvePanels, buildFlow, stableTimeStep, step, nusselt, toWorld,
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = physics;
    else globalThis.HeatPhysics = physics;
})();

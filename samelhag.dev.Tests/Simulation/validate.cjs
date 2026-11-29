// Checks the heat transfer solver against the reference values quoted on /heatsimulation and
// /projects/heat-transfer. If this fails, either the solver regressed or those pages need new numbers.
//
//   node samelhag.dev.Tests/Simulation/validate.cjs
'use strict';

const path = require('path');
const sim = require(path.join(__dirname, '..', '..', 'samelhag.dev', 'wwwroot', 'js', 'heat-physics.js'));

let failures = 0;
function check(name, actual, expected, tolerance) {
    const error = Math.abs(actual - expected) / expected;
    const ok = error <= tolerance;
    if (!ok) failures++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${actual.toFixed(4)} vs ${expected} (${(error * 100).toFixed(1)}%, limit ${(tolerance * 100).toFixed(0)}%)`);
}

// 1. Lift: inviscid NACA 0012 at 5° is about 0.60 (thin-airfoil 2πα with a thickness correction).
const lift = sim.solvePanels(sim.buildPanels(5 * Math.PI / 180));
check('Cl at 5°', lift.cl, 0.60, 0.05);

// A symmetric airfoil at zero incidence makes no lift.
const zero = sim.solvePanels(sim.buildPanels(0));
if (Math.abs(zero.cl) > 1e-9) { failures++; console.log(`FAIL  Cl at 0°: ${zero.cl}`); } else console.log('PASS  Cl at 0°: 0');

// 2. Heat transfer: steady surface-averaged Nu against slip-flow flat-plate theory, Nu = 1.128 √Pe.
function steadyNusselt(airspeed, alpha) {
    const flow = sim.buildFlow(0);
    const n = sim.GRID_W * sim.GRID_H;
    let theta = new Float64Array(n), next = new Float64Array(n);
    for (let i = 0; i < n; i++) if (flow.mask[i]) { theta[i] = 1; next[i] = 1; }
    const dt = sim.stableTimeStep(flow, airspeed, alpha);
    const end = 3 * sim.CHORD / airspeed;   // three chord flow-throughs reaches steady state
    for (let t = 0; t < end; t += dt) {
        const out = sim.step(theta, next, flow, airspeed, alpha, dt);
        next = theta;
        theta = out;
    }
    return sim.nusselt(theta, flow);
}

check('Nu at Pe = 100', steadyNusselt(50, 0.5), 1.128 * Math.sqrt(100), 0.03);

if (failures) {
    console.error(`${failures} check(s) failed`);
    process.exit(1);
}
console.log('All checks passed');

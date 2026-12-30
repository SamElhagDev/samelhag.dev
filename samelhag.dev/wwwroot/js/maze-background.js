// Decorative maze behind every page. App.razor marks the canvas data-permanent, so it survives
// enhanced navigation and this script runs once per full page load; drawFrame re-binds if the
// element is ever replaced anyway.
(function () {
  'use strict';

  var animationId = null;   // pending requestAnimationFrame, or null when still
  var controller = null;    // { start, stop } of the running instance

  // Honour a change to the reduced-motion preference while the page is open.
  if (window.matchMedia) {
    var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    var onMotionChange = function () { if (controller) controller.start(); };
    if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
    else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
  }

function initMazeBackground() {
  var canvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('bg'));
  if (!canvas) {
    setTimeout(initMazeBackground, 100);
    return;
  }

  var ctx = canvas.getContext('2d');
  if (!ctx) {
    console.error('Failed to get canvas 2D context');
    return;
  }


  /** @type {number} */ var W;
  /** @type {number} */ var H;
  var time = 0;
  var DPR = Math.min(window.devicePixelRatio || 1, 2);
  var CELL = 50;

  // From the CSS tokens (window.siteTheme, in site-interop.js), plus four in-between shades of copper.
  // The page colour and its grain are the canvas element's own CSS background (.maze-bg in app.css).
  var theme = window.siteTheme;
  var palette = {
    mazeLine: theme.rgba('--bc-accent', 0.06),
    mazeNode: theme.rgba('--bc-accent', 0.07),
    particle: [
      theme.color('--bc-accent'), theme.color('--bc-accent-light'), theme.color('--bc-accent-deep'),
      theme.color('--bc-text-secondary'),
      theme.mix('--bc-accent', '--bc-accent-light', 0.5), theme.mix('--bc-accent', '--bc-accent-deep', 0.5),
      theme.mix('--bc-accent-light', '#ffffff', 0.1), theme.mix('--bc-accent-deep', '#000000', 0.15)
    ],
    glow: [theme.rgba('--bc-accent', 0.02), theme.rgba('--bc-accent-deep', 0.015), theme.rgba('--bc-text-secondary', 0.01)],
  };

  var cols = 0, rows = 0;
  /** @type {{ right: boolean, down: boolean, visited: boolean }[][] | null} */
  var maze = null;
  var mazeLayer = document.createElement('canvas'); // the maze drawn once per layout, copied into every frame
  var adj = {};
  var particles = [];
  var pulses = [];

  // Track last known dimensions to prevent unnecessary resizes
  var lastW = 0, lastH = 0;
  var isNavigating = false;
  var navigationLockTimeout = null;

  function doResize(force) {
    // If we're in the middle of navigation, block all resizes
    if (isNavigating && !force) {
      return false;
    }

    var newW = window.innerWidth;
    var newH = window.innerHeight;

    // Only resize if dimensions actually changed or forced
    // Add 2px tolerance for sub-pixel rounding differences
    if (!force && Math.abs(newW - lastW) <= 2 && Math.abs(newH - lastH) <= 2) {
      return false;
    }

    // Additional check: if change is minimal (< 10px), ignore it
    // This prevents image loading or scrollbar changes from triggering resize
    if (!force && Math.abs(newW - lastW) < 10 && Math.abs(newH - lastH) < 10) {
      return false;
    }

    lastW = newW;
    lastH = newH;
    W = newW;
    H = newH;
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    return true;
  }

  // Lock resizing during Blazor navigation
  function lockNavigationResize() {
    isNavigating = true;
    if (navigationLockTimeout) {
      clearTimeout(navigationLockTimeout);
    }
    // Release lock after 1 second
    navigationLockTimeout = setTimeout(function() {
      isNavigating = false;
    }, 1000);
  }

  // Listen for Blazor navigation events
  if (window.Blazor) {
    window.Blazor.addEventListener('enhancednavigationstart', lockNavigationResize);
    // Navigation strips the canvas's size, which clears it, and a loop that is holding still won't repaint it.
    window.Blazor.addEventListener('enhancedload', function () { drawFrame(); });
  }
  // Also listen for standard navigation
  window.addEventListener('popstate', lockNavigationResize);

  function nodeKey(r, c) { return r + ',' + c; }
  function parseKey(k) { var p = k.split(','); return [parseInt(p[0]), parseInt(p[1])]; }

  function buildMaze() {
    cols = Math.ceil(W / CELL) + 2;
    rows = Math.ceil(H / CELL) + 2;
    maze = [];
    for (var r = 0; r < rows; r++) {
      maze[r] = [];
      for (var c = 0; c < cols; c++) {
        maze[r][c] = { right: false, down: false, visited: false };
      }
    }
    var stack = [];
    var sr = Math.floor(rows / 2), sc = Math.floor(cols / 2);
    maze[sr][sc].visited = true;
    stack.push([sr, sc]);
    while (stack.length) {
      var cur = stack[stack.length - 1];
      var cr = cur[0], cc = cur[1];
      var neighbors = [];
      if (cr > 0 && !maze[cr-1][cc].visited) neighbors.push([cr-1, cc, 'up']);
      if (cr < rows-1 && !maze[cr+1][cc].visited) neighbors.push([cr+1, cc, 'down']);
      if (cc > 0 && !maze[cr][cc-1].visited) neighbors.push([cr, cc-1, 'left']);
      if (cc < cols-1 && !maze[cr][cc+1].visited) neighbors.push([cr, cc+1, 'right']);
      if (neighbors.length === 0) { stack.pop(); continue; }
      var pick = neighbors[Math.floor(Math.random() * neighbors.length)];
      var nr = pick[0], nc = pick[1], dir = pick[2];
      if (dir === 'right') maze[cr][cc].right = true;
      if (dir === 'left')  maze[nr][nc].right = true;
      if (dir === 'down')  maze[cr][cc].down = true;
      if (dir === 'up')    maze[nr][nc].down = true;
      maze[nr][nc].visited = true;
      stack.push([nr, nc]);
    }
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        if (c < cols - 1 && !maze[r][c].right && Math.random() < 0.3) maze[r][c].right = true;
        if (r < rows - 1 && !maze[r][c].down && Math.random() < 0.3) maze[r][c].down = true;
      }
    }
    adj = {};
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var k = nodeKey(r, c);
        adj[k] = [];
        if (maze[r][c].right && c < cols - 1) adj[k].push(nodeKey(r, c+1));
        if (maze[r][c].down && r < rows - 1)  adj[k].push(nodeKey(r+1, c));
        if (c > 0 && maze[r][c-1] && maze[r][c-1].right) adj[k].push(nodeKey(r, c-1));
        if (r > 0 && maze[r-1] && maze[r-1][c] && maze[r-1][c].down) adj[k].push(nodeKey(r-1, c));
      }
    }
    mazeLayer.width = canvas.width;
    mazeLayer.height = canvas.height;
    var layer = mazeLayer.getContext('2d');
    if (layer) { layer.setTransform(DPR, 0, 0, DPR, 0, 0); drawMaze(layer); }
  }

  // Nodes and moving heads are small squares, the shape of the markers elsewhere on the site.
  function fillSquare(ctx, x, y, half) { ctx.fillRect(x - half, y - half, half * 2, half * 2); }

  /** @param {CanvasRenderingContext2D} ctx */
  function drawMaze(ctx) {
    if (!maze) return;
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = palette.mazeLine;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var x = c * CELL, y = r * CELL;
        if (maze[r][c].right) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + CELL, y); ctx.stroke(); }
        if (maze[r][c].down)  { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + CELL); ctx.stroke(); }
      }
    }
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var conns = (adj[nodeKey(r,c)] || []).length;
        if (conns >= 2) {
          ctx.fillStyle = palette.mazeNode;
          fillSquare(ctx, c * CELL, r * CELL, 2);
        }
      }
    }
  }

  function drawGlows() {
    var glows = [
      { x: W * 0.2, y: H * 0.3, r: 350, color: palette.glow[0] },
      { x: W * 0.78, y: H * 0.65, r: 400, color: palette.glow[1] },
      { x: W * 0.5, y: H * 0.08, r: 280, color: palette.glow[2] },
    ];
    for (var i = 0; i < glows.length; i++) {
      var g = glows[i];
      var ox = Math.sin(time * 0.12 + g.x * 0.01) * 40;
      var oy = Math.cos(time * 0.1 + g.y * 0.01) * 30;
      var grad = ctx.createRadialGradient(g.x + ox, g.y + oy, 0, g.x + ox, g.y + oy, g.r);
      grad.addColorStop(0, g.color); grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    }
  }

  function makeParticle() {
    var r = Math.floor(Math.random() * rows);
    var c = Math.floor(Math.random() * cols);
    return {
      r: r, c: c, x: c * CELL, y: r * CELL,
      targetX: c * CELL, targetY: r * CELL,
      moving: false,
      speed: 1.2 + Math.random() * 2.5,
      color: palette.particle[Math.floor(Math.random() * palette.particle.length)],
      size: 1.2 + Math.random() * 1.8,
      trail: [], trailMax: 20 + Math.floor(Math.random() * 30),
      life: 0, maxLife: 500 + Math.random() * 800,
      prevDir: null, glowSize: 3 + Math.random() * 4,
    };
  }

  function pickNext(p) {
    var k = nodeKey(p.r, p.c);
    var nb = adj[k];
    if (!nb || nb.length === 0) { var np = makeParticle(); for (var key in np) p[key] = np[key]; pickNext(p); return; }
    var choices = nb.slice();
    if (p.prevDir && choices.length > 1) {
      var pref = nodeKey(p.r + p.prevDir.dr, p.c + p.prevDir.dc);
      if (choices.indexOf(pref) !== -1 && Math.random() < 0.65) choices = [pref];
    }
    var next = choices[Math.floor(Math.random() * choices.length)];
    var parts = parseKey(next);
    p.prevDir = { dr: parts[0] - p.r, dc: parts[1] - p.c };
    p.r = parts[0]; p.c = parts[1];
    p.targetX = p.c * CELL; p.targetY = p.r * CELL;
    p.moving = true;
  }

  function tickParticle(p) {
    p.life++;
    if (p.life > p.maxLife) { var np = makeParticle(); for (var key in np) p[key] = np[key]; pickNext(p); return; }
    if (p.moving) {
      var dx = p.targetX - p.x, dy = p.targetY - p.y;
      if (Math.abs(dx) + Math.abs(dy) < p.speed) {
        p.x = p.targetX; p.y = p.targetY; p.moving = false; pickNext(p);
      } else {
        if (Math.abs(dx) > 0.1) p.x += (dx > 0 ? 1 : -1) * p.speed;
        else p.y += (dy > 0 ? 1 : -1) * p.speed;
      }
    }
    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > p.trailMax) p.trail.shift();
  }

  function renderParticle(p) {
    var fadeIn = Math.min(1, p.life / 30);
    var fadeOut = Math.min(1, (p.maxLife - p.life) / 60);
    var alpha = fadeIn * fadeOut * 0.65;   // the copper is bright, so hold it back behind the text
    if (p.trail.length > 2) {
      for (var i = 1; i < p.trail.length; i++) {
        var t = i / p.trail.length;
        ctx.beginPath(); ctx.moveTo(p.trail[i-1].x, p.trail[i-1].y); ctx.lineTo(p.trail[i].x, p.trail[i].y);
        ctx.strokeStyle = p.color; ctx.globalAlpha = alpha * t * 0.35;
        ctx.lineWidth = p.size * (0.3 + t * 0.7); ctx.lineCap = 'round'; ctx.stroke();
      }
    }
    ctx.globalAlpha = alpha * 0.95;
    ctx.fillStyle = p.color; fillSquare(ctx, p.x, p.y, p.size);
    ctx.globalAlpha = alpha * 0.04;
    var grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.glowSize);
    grad.addColorStop(0, p.color); grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(p.x, p.y, p.glowSize, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function makePulse() {
    var r = Math.floor(Math.random() * rows), c = Math.floor(Math.random() * cols);
    var segs = [{ x: c * CELL, y: r * CELL }];
    var cr = r, cc = c, maxSeg = 8 + Math.floor(Math.random() * 15);
    for (var i = 0; i < maxSeg; i++) {
      var k = nodeKey(cr, cc), nb = adj[k];
      if (!nb || nb.length === 0) break;
      var next = nb[Math.floor(Math.random() * nb.length)];
      var parts = parseKey(next);
      segs.push({ x: parts[1] * CELL, y: parts[0] * CELL });
      cr = parts[0]; cc = parts[1];
    }
    return { segments: segs, progress: Math.random(), speed: 0.008 + Math.random() * 0.012,
      color: palette.particle[Math.floor(Math.random() * palette.particle.length)],
      alpha: 0.08 + Math.random() * 0.12, width: 0.8 + Math.random() * 0.5 };
  }

  function tickPulse(p) { p.progress += p.speed; if (p.progress >= 1) { var np = makePulse(); for (var k in np) p[k] = np[k]; } }

  function renderPulse(p) {
    if (p.segments.length < 2) return;
    var tot = p.segments.length - 1, head = p.progress * tot, tail = 4;
    for (var i = 0; i < tot; i++) {
      var ls = Math.max(0, Math.min(1, head - tail - i)), le = Math.max(0, Math.min(1, head - i));
      if (le <= 0 || ls >= 1) continue;
      var s = p.segments[i], e = p.segments[i+1];
      ctx.beginPath(); ctx.moveTo(s.x + (e.x-s.x)*ls, s.y + (e.y-s.y)*ls);
      ctx.lineTo(s.x + (e.x-s.x)*le, s.y + (e.y-s.y)*le);
      ctx.strokeStyle = p.color; ctx.globalAlpha = p.alpha * Math.max(0, 1 - (head - (i+1)) / tail);
      ctx.lineWidth = p.width; ctx.lineCap = 'round'; ctx.stroke();
    }
    var hs = Math.min(Math.floor(head), tot - 1), ht = head - hs;
    var a = p.segments[hs], b = p.segments[Math.min(hs+1, p.segments.length-1)];
    ctx.globalAlpha = p.alpha * 1.5;
    ctx.fillStyle = p.color; fillSquare(ctx, a.x + (b.x-a.x)*ht, a.y + (b.y-a.y)*ht, 2); ctx.globalAlpha = 1;
  }

  doResize(true); // Force initial resize
  buildMaze();

  // Kept sparse so the background stays behind the content.
  var pCount = Math.min(30, Math.floor((W * H) / 32000));
  for (var i = 0; i < pCount; i++) { var p = makeParticle(); pickNext(p); particles.push(p); }
  var plCount = Math.min(10, Math.floor((W * H) / 80000));
  for (var i = 0; i < plCount; i++) { pulses.push(makePulse()); }


  var frameCount = 0;
  var lastFrameTime = 0;
  var targetFPS = 30; // Reduced from 60fps for better performance
  var frameInterval = 1000 / targetFPS;

  function rebuildAll() {
    buildMaze();
    // Reset in place, keeping the same objects (and so the same counts).
    for (var i = 0; i < particles.length; i++) { Object.assign(particles[i], makeParticle()); pickNext(particles[i]); }
    for (var i = 0; i < pulses.length; i++) Object.assign(pulses[i], makePulse());
  }

  // Paints one frame, first self-healing the canvas if Blazor replaced or reset it.
  function drawFrame() {
    // Self-heal: detect if Blazor replaced the canvas element
    var liveCanvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('bg'));
    if (liveCanvas && liveCanvas !== canvas) {
      canvas = liveCanvas;
      ctx = canvas.getContext('2d');
      doResize(true);
      rebuildAll();
    }

    // Self-heal: detect if canvas dimensions were reset (e.g. by Blazor DOM merge)
    var expectedW = Math.floor(W * DPR);
    var expectedH = Math.floor(H * DPR);
    if (canvas.width !== expectedW || canvas.height !== expectedH) {
      canvas.width = expectedW;
      canvas.height = expectedH;
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
    }

    // Always re-apply transform (setting canvas.width resets context state)
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    time += 0.011;
    ctx.clearRect(0, 0, W, H);

    drawGlows(); ctx.drawImage(mazeLayer, 0, 0, W, H);
    for (var i = 0; i < pulses.length; i++) { tickPulse(pulses[i]); renderPulse(pulses[i]); }
    for (var i = 0; i < particles.length; i++) { tickParticle(particles[i]); renderParticle(particles[i]); }

    frameCount++;
  }

  function animate(currentTime) {
    animationId = requestAnimationFrame(animate);

    // Throttle to target FPS
    if (currentTime - lastFrameTime < frameInterval) return;
    // Hold still behind the live simulation, which needs the CPU and the viewer's attention.
    if (document.getElementById('simulationCanvas') && frameCount > 0) return;
    lastFrameTime = currentTime;
    drawFrame();
  }

  function stop() {
    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
  }

  // Animates, unless the visitor prefers reduced motion — then it paints one still frame.
  function start() {
    stop();
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      drawFrame();
      return;
    }
    animationId = requestAnimationFrame(animate);
  }

  controller = { start: start, stop: stop };
  start();

  // A fresh maze every 25 s. A still background (reduced motion) keeps its layout instead of jumping.
  setInterval(function () {
    if (animationId) rebuildAll();
  }, 25000);

  // Debounced: rebuild 1 s after resizing stops, and only if the size really changed.
  var resizeTimeout = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(function () {
      if (doResize(false)) {
        rebuildAll();
        drawFrame(); // resizing cleared the canvas, and the loop may be holding still
      }
    }, 1000);
  });
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMazeBackground);
} else {
  initMazeBackground();
}
})();

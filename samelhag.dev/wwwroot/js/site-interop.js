// Site-wide behaviour for statically rendered pages: skip link, mobile drawer, focus after
// navigation, and per-page setup (simulation, KaTeX, counters) on first load and after every enhanced
// navigation. Only the contact form runs as an interactive Blazor component.
(function () {
    'use strict';

    // ── Theme colours for canvas code ──
    // Canvas drawing cannot use var(--…), so the scripts ask for the token instead of repeating its
    // hex value. The tokens are defined once, in :root in app.css.
    var tokenCache = {};
    function token(name) {
        if (!(name in tokenCache)) {
            tokenCache[name] = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        }
        return tokenCache[name];
    }
    function hexRgb(hex) {
        hex = hex.replace('#', '');
        return [0, 2, 4].map(function (i) { return parseInt(hex.slice(i, i + 2), 16); });
    }
    // A token name (--bc-…) or a literal #rrggbb, as [r, g, b].
    function rgb(color) {
        return hexRgb(color.charAt(0) === '#' ? color : token(color));
    }
    window.siteTheme = {
        color: token,
        // The token at the given opacity, e.g. rgba('--bc-accent', 0.06).
        rgba: function (name, alpha) { return 'rgba(' + rgb(name).join(', ') + ', ' + alpha + ')'; },
        // A blend of two tokens (t = 0 gives the first, 1 the second); either may be '#ffffff' or '#000000'.
        mix: function (a, b, t) {
            var ca = rgb(a), cb = rgb(b);
            return '#' + ca.map(function (v, i) {
                return Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, '0');
            }).join('');
        }
    };

    /** The nearest ancestor of the event target matching selector, or null. */
    function closestTo(e, selector) {
        return e.target instanceof Element ? e.target.closest(selector) : null;
    }

    // ── Skip link ──
    // With <base href="/">, a bare "#main-content" link resolves to the home page, so intercept it
    // in the capture phase (ahead of Blazor's navigation) and move focus into <main> directly.
    document.addEventListener('click', function (e) {
        var main = closestTo(e, 'a.skip-link') ? document.getElementById('main-content') : null;
        if (!main) return;
        e.preventDefault();
        e.stopPropagation();
        main.focus();
    }, true);

    // ── Contact links ──
    // Only that page has MudBlazor's stylesheet and script, and enhanced navigation would add the script
    // without running it, so every link there loads the page in full.
    document.addEventListener('click', function (e) {
        var link = /** @type {HTMLAnchorElement | null} */ (closestTo(e, 'a[href]'));
        if (link && link.origin === location.origin && link.pathname === '/contact') link.setAttribute('data-enhance-nav', 'false');
    }, true);

    // ── Mobile drawer ──
    var DRAWER_MS = 200;
    var drawerOpen = false;

    /** @param {string} selector */
    function element(selector) {
        return /** @type {HTMLElement | null} */ (document.querySelector(selector));
    }

    function drawerParts() {
        return {
            drawer: document.getElementById('site-drawer'),
            backdrop: element('.drawer-backdrop'),
            toggle: element('[data-drawer-open]'),
            background: [element('.site-header'), element('.site-shell')],
        };
    }

    function openDrawer() {
        var p = drawerParts();
        if (!p.drawer || drawerOpen) return;
        drawerOpen = true;
        p.drawer.hidden = false;
        p.backdrop.hidden = false;
        p.background.forEach(function (el) { if (el) el.inert = true; });
        if (p.toggle) p.toggle.setAttribute('aria-expanded', 'true');
        // Let the un-hidden elements lay out once so the slide-in transition runs.
        requestAnimationFrame(function () {
            document.documentElement.classList.add('drawer-is-open');
            var close = /** @type {HTMLElement | null} */ (p.drawer.querySelector('[data-drawer-close]'));
            if (close) close.focus();
        });
    }

    function closeDrawer(returnFocus) {
        var p = drawerParts();
        if (!p.drawer || !drawerOpen) return;
        drawerOpen = false;
        document.documentElement.classList.remove('drawer-is-open');
        p.background.forEach(function (el) { if (el) el.inert = false; });
        if (p.toggle) p.toggle.setAttribute('aria-expanded', 'false');
        var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        setTimeout(function () {
            if (drawerOpen) return;
            p.drawer.hidden = true;
            p.backdrop.hidden = true;
        }, reduced ? 0 : DRAWER_MS);
        if (returnFocus && p.toggle) p.toggle.focus();
    }

    document.addEventListener('click', function (e) {
        if (closestTo(e, '[data-drawer-open]')) { openDrawer(); return; }
        if (closestTo(e, '[data-drawer-close]')) { closeDrawer(true); return; }
        // Following a link inside the drawer closes it; focus then moves to the new page's h1.
        if (drawerOpen && closestTo(e, '#site-drawer a')) closeDrawer(false);
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && drawerOpen) closeDrawer(true);
    });

    // ── Focus after navigation ──
    // Moves focus to the new page's h1 so screen readers announce it (what FocusOnNavigate does for
    // interactive routing). Programmatic focus targets get tabindex=-1 and no visible ring (app.css).
    function focusHeading() {
        var h1 = element('#main-content h1');
        if (!h1) return;
        if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
        h1.focus({ preventScroll: true });
    }

    // On the interactive contact page, Blazor replaces the prerendered markup once its circuit
    // connects, which drops focus to <body>. Re-apply it then, but never take focus from a field.
    function focusHeadingAfterNavigation() {
        focusHeading();
        [300, 1200].forEach(function (ms) {
            setTimeout(function () {
                if (document.activeElement === document.body) focusHeading();
            }, ms);
        });
    }

    // ── KaTeX, fetched on first use ──
    // Only the two simulation pages typeset math, so KaTeX (~300 KB with fonts) loads when a page
    // needs it instead of blocking every page's <head>.
    // Copied from the npm package by scripts/vendor-katex.cjs; the version is in package.json.
    var KATEX_BASE = '/lib/katex/';

    var katexReady = null;

    function load(tag, props) {
        return new Promise(function (resolve, reject) {
            var el = document.createElement(tag);
            Object.keys(props).forEach(function (key) { el[key] = props[key]; });
            el.onload = resolve;
            el.onerror = function () { reject(new Error('Failed to load ' + (props.src || props.href))); };
            document.head.appendChild(el);
        });
    }

    function loadKatex() {
        // Enhanced navigation drops this link from <head>, so check for it on every page, not once.
        // It only affects appearance, so rendering doesn't wait on it.
        if (!document.querySelector('link[href="' + KATEX_BASE + 'katex.min.css"]')) {
            load('link', { rel: 'stylesheet', href: KATEX_BASE + 'katex.min.css' })
                .catch(function (err) { console.warn(err); });
        }

        if (!katexReady) {
            // auto-render depends on the katex global, so the scripts load in sequence.
            katexReady = load('script', { src: KATEX_BASE + 'katex.min.js' })
                .then(function () { return load('script', { src: KATEX_BASE + 'auto-render.min.js' }); });
            katexReady.catch(function () { katexReady = null; }); // let a later visit retry
        }
        return katexReady;
    }

    function markRendered() {
        var formulas = document.querySelectorAll('.math-formula');
        for (var i = 0; i < formulas.length; i++) formulas[i].setAttribute('data-rendered', '');
    }

    // Typesets every $$…$$ block in <main>.
    function renderMath() {
        return loadKatex()
            .then(function () {
                window.renderMathInElement(document.getElementById('main-content') || document.body, {
                    delimiters: [
                        { left: '$$', right: '$$', display: true },
                        { left: '$', right: '$', display: false }
                    ],
                    throwOnError: false
                });
            })
            .catch(function (err) { console.warn('KaTeX unavailable; showing raw LaTeX.', err); })
            .then(markRendered);
    }

    // ── Figures that count up ──
    // [data-count] numbers run up from zero the first time they scroll into view, as on bytecraft.us.
    // The server renders the final number, so nothing is lost without this or with reduced motion.
    var COUNT_MS = 1100;
    var countObserver = 'IntersectionObserver' in window
        ? new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                countObserver.unobserve(entry.target);
                countUp(entry.target);
            });
        }, { threshold: 0.6 })
        : null;

    /** @param {Element} el */
    function countUp(el) {
        var target = parseInt(el.getAttribute('data-count') || '0', 10);
        var start = null;
        requestAnimationFrame(function frame(now) {
            if (start === null) start = now;
            var t = Math.min((now - start) / COUNT_MS, 1);
            el.textContent = String(Math.round(target * (1 - Math.pow(1 - t, 3))));
            if (t < 1) requestAnimationFrame(frame);
        });
    }

    function watchCounters() {
        if (!countObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        countObserver.disconnect(); // forget counters from the page just left
        document.querySelectorAll('[data-count]').forEach(function (el) { countObserver.observe(el); });
    }

    // ── Per-page setup ──
    function setUpPage() {
        watchCounters();
        if (document.querySelector('.math-formula')) renderMath();
        // HeatSimulation.init is idempotent for the same canvas and stops itself when the canvas leaves the page.
        if (document.getElementById('simulationCanvas') && window.HeatSimulation) window.HeatSimulation.init();
    }

    document.addEventListener('DOMContentLoaded', setUpPage);
    if (window.Blazor && window.Blazor.addEventListener) {
        window.Blazor.addEventListener('enhancedload', function () {
            closeDrawer(false);
            setUpPage();
            focusHeadingAfterNavigation();
        });
    }

    window.siteInterop = { renderMath: renderMath };
})();

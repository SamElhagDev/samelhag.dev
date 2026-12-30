(function () {
  'use strict';

  // Magnifier for the input. Entry icons come with the entries (MudBlazor SVG markup).
  var SEARCH_ICON = '<path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>';

  // Entries are written into every page by App.razor from SitePages and SiteInfo
  // (Data/CommandPalette.cs), so this file never keeps its own copy of the site's links.
  var actions = null;
  function getActions() {
    if (actions) return actions;
    var data = document.getElementById('command-palette-data');
    try { actions = data ? JSON.parse(data.textContent) : []; } catch (e) { actions = []; }
    return actions;
  }

  // userAgentData is Chromium-only and not yet in TypeScript's DOM types; navigator.platform covers the rest.
  var uaData = /** @type {{ platform?: string } | undefined} */ (/** @type {any} */ (navigator).userAgentData);
  var isMac = /Mac|iPhone|iPad/.test((uaData && uaData.platform) || navigator.platform || '');

  // The header keycap shows ⌘K or Ctrl K based on this class. <html> is outside Blazor's render
  // tree, so the choice survives the prerender → interactive re-render without polling.
  if (isMac) document.documentElement.classList.add('is-mac');

  var overlay = null, input = null, list = null;
  var rows = [], activeIndex = 0, lastFocused = null, isOpen = false;

  function icon(markup, className) {
    return '<svg class="' + className + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">' + markup + '</svg>';
  }

  // ── Fuzzy subsequence match: score, or -1 if not all chars matched ──
  function fuzzyScore(query, text) {
    if (!query) return 0;
    query = query.toLowerCase(); text = text.toLowerCase();
    var qi = 0, score = 0, streak = 0, firstIndex = -1;
    for (var ti = 0; ti < text.length && qi < query.length; ti++) {
      if (text[ti] === query[qi]) {
        if (firstIndex < 0) firstIndex = ti;
        streak++; score += streak; qi++;
      } else { streak = 0; }
    }
    if (qi < query.length) return -1;
    return score - firstIndex * 0.1;
  }

  function build() {
    overlay = document.createElement('div');
    overlay.className = 'cmdk-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Command palette');
    overlay.hidden = true;

    var panel = document.createElement('div');
    panel.className = 'cmdk-panel';

    var inputWrap = document.createElement('div');
    inputWrap.className = 'cmdk-input-wrap';
    inputWrap.innerHTML = icon(SEARCH_ICON, 'cmdk-search-icon');
    input = document.createElement('input');
    input.className = 'cmdk-input';
    input.type = 'text';
    input.setAttribute('placeholder', 'Jump to…  (type to filter)');
    input.setAttribute('aria-label', 'Search commands');
    // Focus stays in the input, so aria-activedescendant (paintActive) tells screen readers which row is active.
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', 'cmdk-list');
    input.autocomplete = 'off';
    input.spellcheck = false;
    inputWrap.appendChild(input);

    list = document.createElement('ul');
    list.className = 'cmdk-list';
    list.id = 'cmdk-list';
    list.setAttribute('aria-label', 'Results');
    list.setAttribute('role', 'listbox');

    var footer = document.createElement('div');
    footer.className = 'cmdk-footer';
    footer.innerHTML =
      '<span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>' +
      '<span><kbd>↵</kbd> select</span>' +
      '<span><kbd>esc</kbd> close</span>';

    panel.appendChild(inputWrap);
    panel.appendChild(list);
    panel.appendChild(footer);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) close(); });
    input.addEventListener('input', function () { render(input.value); });
    input.addEventListener('keydown', onInputKeydown);
  }

  function render(query) {
    query = query || '';
    var scored = [];
    var all = getActions();
    for (var i = 0; i < all.length; i++) {
      var s = fuzzyScore(query, all[i].label);
      if (s >= 0) scored.push({ action: all[i], score: s });
    }
    if (query) scored.sort(function (a, b) { return b.score - a.score; });

    list.innerHTML = '';
    rows = [];
    if (scored.length === 0) {
      var empty = document.createElement('li');
      empty.className = 'cmdk-empty';
      empty.setAttribute('role', 'option');
      empty.setAttribute('aria-disabled', 'true');
      empty.textContent = 'No matches';
      list.appendChild(empty);
      input.removeAttribute('aria-activedescendant');
      return;
    }
    for (var j = 0; j < scored.length; j++) {
      (function (idx, action) {
        var li = document.createElement('li');
        li.className = 'cmdk-row';
        li.id = 'cmdk-row-' + idx;
        li.setAttribute('role', 'option');
        li.innerHTML =
          icon(action.icon, 'cmdk-row-icon') +
          '<span class="cmdk-row-label"></span>' +
          '<span class="cmdk-row-hint"></span>';
        li.querySelector('.cmdk-row-label').textContent = action.label;
        li.querySelector('.cmdk-row-hint').textContent = action.hint || '';
        li.addEventListener('mousemove', function () { setActive(idx); });
        li.addEventListener('click', function () { runAction(action, li); });
        list.appendChild(li);
        rows.push({ action: action, el: li });
      })(j, scored[j].action);
    }
    activeIndex = 0;
    paintActive();
  }

  function paintActive() {
    for (var i = 0; i < rows.length; i++) {
      var on = (i === activeIndex);
      rows[i].el.classList.toggle('cmdk-row--active', on);
      rows[i].el.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (rows[activeIndex]) {
      input.setAttribute('aria-activedescendant', rows[activeIndex].el.id);
      rows[activeIndex].el.scrollIntoView({ block: 'nearest' });
    }
  }

  function setActive(i) { if (i >= 0 && i < rows.length) { activeIndex = i; paintActive(); } }

  function onInputKeydown(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (rows.length) setActive((activeIndex + 1) % rows.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (rows.length) setActive((activeIndex - 1 + rows.length) % rows.length); }
    else if (e.key === 'Enter') { e.preventDefault(); if (rows[activeIndex]) runAction(rows[activeIndex].action, rows[activeIndex].el); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') { e.preventDefault(); } // keep focus within the palette
  }

  function runAction(action, el) {
    if (action.type === 'nav') {
      close();
      // A synthetic link click lets Blazor's router handle the navigation client-side.
      var a = document.createElement('a');
      a.href = action.value;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else if (action.type === 'external') {
      window.open(action.value, '_blank', 'noopener');
      close();
    } else if (action.type === 'copy') {
      var done = function () {
        if (el) {
          var hint = el.querySelector('.cmdk-row-hint');
          if (hint) hint.textContent = 'Copied';
          el.classList.add('cmdk-row--copied');
        }
        setTimeout(close, 650);
      };
      // Shows the text itself and stays open, so it can still be read off.
      var failed = function () {
        el.querySelector('.cmdk-row-label').textContent = action.value;
        el.querySelector('.cmdk-row-hint').textContent = 'Copy failed';
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(action.value).then(done, failed);
      } else { failed(); }
    }
  }

  function open() {
    // The overlay is appended to <body> outside Blazor's render tree. Rebuild it if anything
    // ever detached it, and reconcile stale open-state.
    if (!overlay || !document.body.contains(overlay)) { overlay = null; isOpen = false; build(); }
    if (isOpen) return;
    lastFocused = document.activeElement;
    isOpen = true;
    overlay.hidden = false;
    requestAnimationFrame(function () { overlay.classList.add('cmdk-overlay--open'); });
    input.value = '';
    render('');
    input.focus();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    overlay.classList.remove('cmdk-overlay--open');
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { overlay.hidden = true; } else { setTimeout(function () { if (!isOpen) overlay.hidden = true; }, 180); }
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  function toggle() { if (isOpen) close(); else open(); }

  // ── Global trigger: Cmd/Ctrl + K (page-focus only) ──
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      toggle();
    }
  });
  window.commandPalette = { open: open, close: close, toggle: toggle, isMac: isMac };

  document.addEventListener('click', function (e) {
    if (e.target instanceof Element && e.target.closest('.cmdk-trigger')) { e.preventDefault(); toggle(); }
  });
})();

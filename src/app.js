/* Organization Visualizer — state, persistence, rendering, and all interactions. */
(function (global) {
  'use strict';
  var OF = global.OrgViz;
  var M = OF.model;
  var EX = OF.exporter;
  var icon = OF.icon;

  var STORAGE_KEY = 'organization.v1';
  var THEME_KEY = 'organization.theme';

  var S = {
    forest: null,
    view: 'orgchart',
    compare: false,
    scenarioB: null,
    kanbanFocus: { A: null, B: null },
    undo: [],
    redo: [],
    pendingSnap: null,   // clone of forest A captured when an inline edit begins
    popTrigger: null,    // element a popover is anchored to
    _focusAfter: null    // node id whose name input to focus after the next render
  };

  var els = {};
  var saveTimer = null;
  var popoverEl = null;
  var drag = { id: null, board: null, node: null };
  var lastDropEl = null;

  /* ---------------- persistence ---------------- */
  function save() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S.forest)); } catch (e) {}
    }, 250);
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) { var o = JSON.parse(raw); if (M.isValidForest(o)) return M.normalize(o); }
    } catch (e) {}
    return null;
  }
  function seed() {
    var f = M.makeForest();
    var co = M.addRoot(f, { name: 'Company', ownCount: 0, color: 'slate' });
    var eng = M.addChild(f, co.id, { name: 'Engineering', ownCount: 30, color: 'violet' });
    M.addChild(f, eng.id, { name: 'Frontend', ownCount: 100, color: 'violet' });
    M.addChild(f, eng.id, { name: 'Backend', ownCount: 100, color: 'violet' });
    var sales = M.addChild(f, co.id, { name: 'Sales', ownCount: 30, color: 'blue' });
    M.addChild(f, sales.id, { name: 'Inside sales', ownCount: 100, color: 'blue' });
    M.addChild(f, sales.id, { name: 'Field sales', ownCount: 100, color: 'blue' });
    return f;
  }

  /* ---------------- small helpers ---------------- */
  function grandTotal(forest) {
    var s = 0;
    for (var i = 0; i < forest.roots.length; i++) s += M.total(forest.roots[i]);
    return s;
  }
  function forestFor(board) { return board === 'B' ? S.scenarioB : S.forest; }
  function boardOf(el) {
    if (el.hasAttribute && el.hasAttribute('data-board')) return el.getAttribute('data-board');
    var b = el.closest && el.closest('[data-board]');
    return b ? b.getAttribute('data-board') : 'A';
  }
  function randColor() { return M.PALETTE[Math.floor(Math.random() * M.PALETTE.length)]; }
  function childColor(f, id) { var p = M.findNode(f, id); return p ? p.node.color : 'slate'; }
  function cloneSubtree(node) {
    return M.makeNode({
      name: node.name, ownCount: node.ownCount, color: node.color,
      collapsed: node.collapsed, children: node.children.map(cloneSubtree)
    });
  }

  /* ---------------- mutation + undo ---------------- */
  function pushUndo() {
    S.undo.push(M.clone(S.forest));
    if (S.undo.length > 60) S.undo.shift();
    S.redo.length = 0;
  }
  function mutate(board, fn) {
    if (board === 'A') pushUndo();
    fn(forestFor(board));
    if (board === 'A') save();
    render();
    updateToolbar();
    if (S._focusAfter) {
      var inp = document.querySelector('[data-id="' + S._focusAfter + '"] .name');
      if (inp) { inp.focus(); inp.select(); }
      S._focusAfter = null;
    }
  }
  function undo() {
    if (!S.undo.length) return;
    S.redo.push(M.clone(S.forest));
    S.forest = S.undo.pop();
    save(); render(); updateToolbar(); toast('Undid last change');
  }
  function redo() {
    if (!S.redo.length) return;
    S.undo.push(M.clone(S.forest));
    S.forest = S.redo.pop();
    save(); render(); updateToolbar();
  }

  /* ---------------- render ---------------- */
  function render() {
    els.boards.textContent = '';
    if (S.compare && S.scenarioB) {
      els.boards.appendChild(makePane('A', 'Current', S.forest, true));
      els.boards.appendChild(makePane('B', 'What-if', S.scenarioB, true));
    } else {
      els.boards.appendChild(makePane('A', null, S.forest, false));
    }
    if (S._centerNext && els.canvas && S.view === 'orgchart' && !S.compare) {
      requestAnimationFrame(function () {
        els.canvas.scrollLeft = Math.max(0, (els.canvas.scrollWidth - els.canvas.clientWidth) / 2);
      });
    }
    S._centerNext = false;
  }

  function btn(act, ic, label, extra) {
    var b = document.createElement('button');
    b.className = 'btn' + (extra ? ' ' + extra : '');
    b.setAttribute('data-act', act);
    b.innerHTML = icon(ic, 16) + '<span>' + label + '</span>';
    return b;
  }

  function makePane(board, label, forest, compare) {
    var pane = document.createElement('div');
    pane.className = 'board-pane' + (compare ? ' compare' : '');
    if (compare) {
      var head = document.createElement('div');
      head.className = 'pane-head';
      var title = document.createElement('div');
      title.className = 'pane-title';
      title.innerHTML = (board === 'A' ? icon('file', 16) : icon('copy', 16)) + '<span>' + label + '</span>';
      var tag = document.createElement('span');
      tag.className = 'pane-tag';
      tag.setAttribute('data-pane-total', board);
      tag.textContent = grandTotal(forest) + ' people';
      title.appendChild(tag);
      head.appendChild(title);
      if (board === 'B') {
        var delta = grandTotal(S.scenarioB) - grandTotal(S.forest);
        var d = document.createElement('span');
        d.setAttribute('data-delta', '');
        d.className = 'delta ' + (delta > 0 ? 'up' : (delta < 0 ? 'down' : ''));
        d.textContent = (delta > 0 ? '+' : '') + delta + ' vs current';
        head.appendChild(d);
        var sp = document.createElement('span'); sp.style.flex = '1'; head.appendChild(sp);
        head.appendChild(btn('promote-b', 'check', 'Make main'));
        head.appendChild(btn('discard-b', 'x', 'Discard'));
      }
      pane.appendChild(head);
    }
    var boardEl = document.createElement('div');
    boardEl.className = 'board';
    boardEl.setAttribute('data-board', board);
    if (!forest.roots.length) boardEl.appendChild(emptyState());
    else OF.views[S.view](boardEl, forest, { focusId: S.kanbanFocus[board] });
    pane.appendChild(boardEl);
    return pane;
  }

  function emptyState() {
    var e = document.createElement('div');
    e.className = 'empty';
    e.innerHTML = icon('sitemap', 40) + '<h2>No groups yet</h2><p>Create your first group to start planning.</p>';
    e.appendChild(btn('add-group', 'plus', 'Add group', 'primary'));
    return e;
  }

  /* live number refresh without rebuilding the DOM (keeps input focus) */
  function refreshTotals(boardEl, forest) {
    var g = grandTotal(forest);
    boardEl.querySelectorAll('[data-total-for]').forEach(function (el) {
      var found = M.findNode(forest, el.getAttribute('data-total-for'));
      if (found) el.textContent = M.total(found.node);
    });
    boardEl.querySelectorAll('[data-pct-for]').forEach(function (el) {
      var found = M.findNode(forest, el.getAttribute('data-pct-for'));
      if (!found) { el.textContent = ''; return; }
      var base = found.parent ? M.total(found.parent) : g;
      el.textContent = base > 0 ? Math.round(M.total(found.node) / base * 100) + '%' : '';
    });
    refreshHeaders();
  }
  function refreshHeaders() {
    var a = document.querySelector('[data-pane-total="A"]');
    if (a) a.textContent = grandTotal(S.forest) + ' people';
    if (S.scenarioB) {
      var b = document.querySelector('[data-pane-total="B"]');
      if (b) b.textContent = grandTotal(S.scenarioB) + ' people';
      var d = document.querySelector('[data-delta]');
      if (d) {
        var delta = grandTotal(S.scenarioB) - grandTotal(S.forest);
        d.textContent = (delta > 0 ? '+' : '') + delta + ' vs current';
        d.className = 'delta ' + (delta > 0 ? 'up' : (delta < 0 ? 'down' : ''));
      }
    }
  }

  /* ---------------- actions ---------------- */
  var OPEN_ACTS = { menu: 1, color: 1, 'export-menu': 1, 'menu-move': 1 };

  function handleAction(act, id, el, board, e) {
    if (!OPEN_ACTS[act]) closePopover();
    switch (act) {
      case 'add-group':
        mutate(board, function (f) { var n = M.addRoot(f, { name: 'New group', color: randColor() }); S._focusAfter = n.id; });
        break;
      case 'addchild':
        mutate(board, function (f) { var n = M.addChild(f, id, { name: 'New subgroup', color: childColor(f, id) }); if (n) S._focusAfter = n.id; });
        break;
      case 'collapse':
        mutate(board, function (f) { M.toggleCollapse(f, id); });
        break;
      case 'color': openColorPopover(el, id, board); break;
      case 'menu': openNodeMenu(el, id, board); break;
      case 'menu-move': openMoveList(S.popTrigger || el, el.getAttribute('data-id'), el.getAttribute('data-board')); break;
      case 'move-to':
        mutate(el.getAttribute('data-board'), function (f) {
          var t = el.getAttribute('data-target');
          M.move(f, el.getAttribute('data-move'), t === '__root__' ? null : t);
        });
        toast('Moved');
        break;
      case 'dup': duplicateNode(id, board); break;
      case 'delete': deleteWithConfirm(id, board); break;
      case 'pick-color':
        mutate(board, function (f) { M.setColor(f, id, el.getAttribute('data-color')); });
        break;
      case 'kanban-focus':
        S.kanbanFocus[board] = (id === '__root__') ? null : id; render();
        break;
      case 'undo': undo(); break;
      case 'redo': redo(); break;
      case 'compare': toggleCompare(); break;
      case 'promote-b': promoteB(); break;
      case 'discard-b': stopCompare(); break;
      case 'export-menu': openExportMenu(el); break;
      case 'export-json': EX.exportJSON(S.forest); toast('Saved organization.json'); break;
      case 'export-png': doImageExport('png'); break;
      case 'export-pdf': doImageExport('pdf'); break;
      case 'export-print': global.print(); break;
      case 'import': els.fileInput.click(); break;
      case 'theme': toggleTheme(); break;
      default: break;
    }
  }

  function duplicateNode(id, board) {
    mutate(board, function (f) {
      var found = M.findNode(f, id);
      if (!found) return;
      var copy = cloneSubtree(found.node);
      copy.name = found.node.name + ' (copy)';
      found.list.splice(found.index + 1, 0, copy);
    });
    toast('Duplicated');
  }

  function deleteWithConfirm(id, board) {
    var f = forestFor(board);
    var found = M.findNode(f, id);
    if (!found) return;
    var node = found.node;
    var kids = M.countDescendants(node);
    var ppl = M.total(node);
    var msg = kids > 0
      ? 'Delete “' + node.name + '” and its ' + kids + ' subgroup' + (kids > 1 ? 's' : '') + ' (' + ppl + ' people total)?'
      : 'Delete “' + node.name + '” (' + ppl + ' people)?';
    if (global.confirm(msg)) {
      mutate(board, function (ff) { M.deleteNode(ff, id); });
      toast('Deleted “' + node.name + '”');
    }
  }

  /* ---------------- compare ---------------- */
  function toggleCompare() {
    if (S.compare) { stopCompare(); return; }
    S.scenarioB = M.clone(S.forest);
    S.kanbanFocus.B = null;
    S.compare = true;
    render(); updateToolbar();
    toast('Comparing a what-if copy. Edits on the right don’t touch your live plan.');
  }
  function stopCompare() {
    S.compare = false; S.scenarioB = null;
    render(); updateToolbar();
  }
  function promoteB() {
    if (!S.scenarioB) return;
    pushUndo();
    S.forest = S.scenarioB; S.scenarioB = null; S.compare = false;
    save(); render(); updateToolbar();
    toast('Your what-if is now the live plan');
  }

  /* ---------------- popovers ---------------- */
  function openPopover(triggerEl, contentNode) {
    closePopover();
    S.popTrigger = triggerEl;
    popoverEl = document.createElement('div');
    popoverEl.className = 'popover';
    popoverEl.appendChild(contentNode);
    document.body.appendChild(popoverEl);
    positionPopover(triggerEl);
    setTimeout(function () { document.addEventListener('mousedown', onDocDown, true); }, 0);
  }
  function positionPopover(triggerEl) {
    var r = triggerEl.getBoundingClientRect();
    var pr = popoverEl.getBoundingClientRect();
    var vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    var left = r.left, top = r.bottom + 6;
    if (left + pr.width > vw - 8) left = vw - pr.width - 8;
    if (top + pr.height > vh - 8) top = r.top - pr.height - 6;
    popoverEl.style.left = Math.max(8, left) + 'px';
    popoverEl.style.top = Math.max(8, top) + 'px';
  }
  function closePopover() {
    if (popoverEl) { popoverEl.remove(); popoverEl = null; document.removeEventListener('mousedown', onDocDown, true); }
  }
  function onDocDown(e) { if (popoverEl && !popoverEl.contains(e.target)) closePopover(); }

  function menuItem(act, ic, label, data, danger) {
    var b = document.createElement('button');
    b.className = 'menu-item' + (danger ? ' danger' : '');
    b.setAttribute('data-act', act);
    if (data) for (var k in data) b.setAttribute('data-' + k, data[k]);
    b.innerHTML = icon(ic, 16) + '<span>' + label + '</span>';
    return b;
  }
  function sep() { var s = document.createElement('div'); s.className = 'menu-sep'; return s; }

  function openNodeMenu(triggerEl, id, board) {
    var c = document.createElement('div');
    c.appendChild(menuItem('addchild', 'addsub', 'Add subgroup', { id: id, board: board }));
    c.appendChild(menuItem('menu-move', 'move', 'Move to…', { id: id, board: board }));
    c.appendChild(menuItem('dup', 'copy', 'Duplicate', { id: id, board: board }));
    c.appendChild(sep());
    c.appendChild(menuItem('delete', 'trash', 'Delete', { id: id, board: board }, true));
    openPopover(triggerEl, c);
  }

  function openMoveList(triggerEl, id, board) {
    var f = forestFor(board);
    var found = M.findNode(f, id);
    if (!found) return;
    var moving = found.node;
    var c = document.createElement('div');
    var lbl = document.createElement('div'); lbl.className = 'menu-label'; lbl.textContent = 'Move “' + moving.name + '” into';
    c.appendChild(lbl);
    var list = document.createElement('div'); list.className = 'move-list';
    list.appendChild(menuItem('move-to', 'upload', 'Top level', { move: id, target: '__root__', board: board }));
    (function walk(arr, depth) {
      arr.forEach(function (n) {
        if (M.isSelfOrDescendant(moving, n.id)) return;
        var it = menuItem('move-to', 'folder', n.name, { move: id, target: n.id, board: board });
        it.style.paddingLeft = (10 + depth * 14) + 'px';
        list.appendChild(it);
        walk(n.children, depth + 1);
      });
    })(f.roots, 0);
    c.appendChild(list);
    openPopover(triggerEl, c);
  }

  function openColorPopover(triggerEl, id, board) {
    var f = forestFor(board);
    var found = M.findNode(f, id);
    var cur = found ? found.node.color : 'slate';
    var c = document.createElement('div');
    var grid = document.createElement('div'); grid.className = 'swatch-grid';
    M.PALETTE.forEach(function (key) {
      var o = document.createElement('button');
      o.className = 'swatch-opt';
      o.setAttribute('data-color', key);
      o.setAttribute('data-act', 'pick-color');
      o.setAttribute('data-id', id);
      o.setAttribute('data-board', board);
      o.setAttribute('aria-pressed', String(key === cur));
      o.title = key;
      grid.appendChild(o);
    });
    c.appendChild(grid);
    var custom = document.createElement('label'); custom.className = 'swatch-custom';
    custom.appendChild(document.createTextNode('Custom'));
    var ci = document.createElement('input');
    ci.type = 'color';
    ci.value = (cur.charAt(0) === '#') ? cur : '#6366f1';
    ci.setAttribute('data-act', 'pick-custom');
    ci.setAttribute('data-id', id);
    ci.setAttribute('data-board', board);
    custom.appendChild(ci);
    c.appendChild(custom);
    openPopover(triggerEl, c);
  }

  /* ---------------- export ---------------- */
  function openExportMenu(trigger) {
    var c = document.createElement('div');
    c.appendChild(menuItem('export-json', 'file', 'Save as JSON file'));
    var png = menuItem('export-png', 'image', 'Export as PNG');
    var pdf = menuItem('export-pdf', 'file', 'Export as PDF');
    if (!EX.canImage()) png.classList.add('danger');
    if (!EX.canPDF()) pdf.classList.add('danger');
    c.appendChild(png);
    c.appendChild(pdf);
    c.appendChild(sep());
    c.appendChild(menuItem('export-print', 'file', 'Print…'));
    openPopover(trigger, c);
  }
  function doImageExport(kind) {
    var target = els.boards;
    var fn = kind === 'pdf' ? EX.exportPDF : EX.exportPNG;
    if ((kind === 'pdf' && !EX.canPDF()) || (kind === 'png' && !EX.canImage())) {
      toast('Export library unavailable — opening print instead'); global.print(); return;
    }
    toast('Rendering ' + kind.toUpperCase() + '…');
    fn(target, 'organization.' + kind).catch(function () { toast('Couldn’t export — try Print instead'); });
  }

  /* ---------------- theme ---------------- */
  function systemDark() { return global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches; }
  function effectiveDark() {
    var t = document.documentElement.getAttribute('data-theme');
    return t ? t === 'dark' : systemDark();
  }
  function toggleTheme() {
    var next = effectiveDark() ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    updateThemeIcon();
  }
  function applyStoredTheme() {
    try { var t = localStorage.getItem(THEME_KEY); if (t) document.documentElement.setAttribute('data-theme', t); } catch (e) {}
    updateThemeIcon();
  }
  function updateThemeIcon() {
    var slot = document.querySelector('[data-act="theme"] [data-icon]');
    if (slot) slot.innerHTML = icon(effectiveDark() ? 'sun' : 'moon', 18);
  }

  function updateToolbar() {
    var u = document.querySelector('[data-act="undo"]'); if (u) u.disabled = !S.undo.length;
    var r = document.querySelector('[data-act="redo"]'); if (r) r.disabled = !S.redo.length;
    var cmp = document.querySelector('[data-act="compare"]'); if (cmp) cmp.classList.toggle('primary', S.compare);
    document.querySelectorAll('[data-view]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === S.view));
    });
  }
  function setView(v) { S.view = v; S._centerNext = (v === 'orgchart'); render(); updateToolbar(); }

  /* ---------------- toast ---------------- */
  function toast(msg, actionLabel, actionFn) {
    var t = document.createElement('div');
    t.className = 'toast';
    t.appendChild(document.createTextNode(msg));
    if (actionLabel) {
      var b = document.createElement('button');
      b.textContent = actionLabel;
      b.onclick = function () { if (actionFn) actionFn(); t.remove(); };
      t.appendChild(b);
    }
    els.toastHost.appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; setTimeout(function () { t.remove(); }, 220); }, actionLabel ? 5200 : 2200);
  }

  /* ---------------- inline editing ---------------- */
  function onFocusIn(e) {
    var t = e.target;
    if (t.classList && (t.classList.contains('name') || t.classList.contains('own'))) {
      if (boardOf(t) === 'A' && !S.pendingSnap) S.pendingSnap = M.clone(S.forest);
    }
  }
  function onInput(e) {
    var t = e.target;
    if (!t.classList) return;
    var card = t.closest('.card'); if (!card && t.getAttribute('data-act') !== 'pick-custom') return;
    var board = boardOf(t);
    var forest = forestFor(board);
    if (t.classList.contains('name')) {
      M.rename(forest, card.getAttribute('data-id'), t.value);
    } else if (t.classList.contains('own')) {
      M.setOwnCount(forest, card.getAttribute('data-id'), t.value);
      refreshTotals(els.boards.querySelector('[data-board="' + board + '"]'), forest);
    } else if (t.getAttribute('data-act') === 'pick-custom') {
      mutate(board, function (f) { M.setColor(f, t.getAttribute('data-id'), t.value); });
    }
  }
  function onFocusOut(e) {
    var t = e.target;
    if (!t.classList) return;
    if (t.classList.contains('own')) {
      var board = boardOf(t);
      var found = M.findNode(forestFor(board), t.closest('.card').getAttribute('data-id'));
      if (found) t.value = found.node.ownCount;
    }
    if ((t.classList.contains('name') || t.classList.contains('own')) && S.pendingSnap) {
      S.undo.push(S.pendingSnap);
      if (S.undo.length > 60) S.undo.shift();
      S.redo.length = 0;
      S.pendingSnap = null;
      save(); updateToolbar();
    }
  }

  /* ---------------- drag & drop ---------------- */
  function onDragStart(e) {
    var card = e.target.closest && e.target.closest('.card');
    if (!card) return;
    var onControl = e.target.closest('input, .icon-btn, .swatch, .drill, button');
    if (onControl && !e.target.closest('[data-grip]')) { e.preventDefault(); return; }
    var board = boardOf(card);
    drag.id = card.getAttribute('data-id');
    drag.board = board;
    var found = M.findNode(forestFor(board), drag.id);
    drag.node = found ? found.node : null;
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', drag.id); } catch (_) {}
    card.classList.add('dragging');
    document.body.classList.add('dragging-active');
  }
  function resolveTarget(targetEl) {
    if (!drag.id) return null;
    var card = targetEl.closest && targetEl.closest('.card');
    var zone = targetEl.closest && targetEl.closest('[data-drop-id]');
    var el, tid;
    if (card) { el = card; tid = card.getAttribute('data-id'); }
    else if (zone) { el = zone; tid = zone.getAttribute('data-drop-id'); }
    else return null;
    if (boardOf(el) !== drag.board) return null;
    if (tid === '__root__') return { el: el, parentId: null };
    if (tid === drag.id) return null;
    if (drag.node && M.isSelfOrDescendant(drag.node, tid)) return null;
    return { el: el, parentId: tid };
  }
  function onDragOver(e) {
    var t = resolveTarget(e.target);
    if (!t) { if (lastDropEl) { lastDropEl.classList.remove('drop-into'); lastDropEl = null; } return; }
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (lastDropEl && lastDropEl !== t.el) lastDropEl.classList.remove('drop-into');
    t.el.classList.add('drop-into');
    lastDropEl = t.el;
  }
  function onDrop(e) {
    var t = resolveTarget(e.target);
    if (t) {
      e.preventDefault();
      var movingId = drag.id, board = drag.board, parentId = t.parentId;
      mutate(board, function (f) { M.move(f, movingId, parentId); });
    }
    cleanupDrag();
  }
  function cleanupDrag() {
    if (lastDropEl) { lastDropEl.classList.remove('drop-into'); lastDropEl = null; }
    var d = els.boards.querySelector('.dragging'); if (d) d.classList.remove('dragging');
    document.body.classList.remove('dragging-active');
    drag.id = drag.board = drag.node = null;
  }

  /* ---------------- global listeners ---------------- */
  function onClick(e) {
    var actEl = e.target.closest && e.target.closest('[data-act]');
    if (actEl) {
      if (actEl.tagName === 'INPUT') { return; }   // let inputs behave normally
      var id = actEl.getAttribute('data-id');
      if (!id) { var c = actEl.closest('.card'); if (c) id = c.getAttribute('data-id'); }
      handleAction(actEl.getAttribute('data-act'), id, actEl, boardOf(actEl), e);
      return;
    }
    var viewBtn = e.target.closest && e.target.closest('[data-view]');
    if (viewBtn) setView(viewBtn.getAttribute('data-view'));
  }
  function onDblClick(e) {
    var cc = e.target.closest && e.target.closest('.col-card');
    if (cc) {
      var id = cc.getAttribute('data-id');
      var board = boardOf(cc);
      var found = M.findNode(forestFor(board), id);
      if (found && found.node.children.length) { S.kanbanFocus[board] = id; render(); }
    }
  }
  function isTextTarget(t) { return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); }
  function onKey(e) {
    var mod = e.ctrlKey || e.metaKey;
    var k = e.key.toLowerCase();
    if (mod && k === 'z' && !e.shiftKey) { if (isTextTarget(e.target)) return; e.preventDefault(); undo(); }
    else if (mod && (k === 'y' || (e.shiftKey && k === 'z'))) { if (isTextTarget(e.target)) return; e.preventDefault(); redo(); }
    else if (e.key === 'Escape') { closePopover(); }
  }
  function onFileChange() {
    var input = els.fileInput;
    var file = input.files && input.files[0];
    if (!file) return;
    EX.importJSON(file, function (err, obj) {
      input.value = '';
      if (err) { toast('Could not read that file'); return; }
      if (!M.isValidForest(obj)) { toast('That file isn’t a valid Organization Visualizer file'); return; }
      if (S.forest.roots.length && !global.confirm('Replace your current plan with the imported file?')) return;
      pushUndo();
      S.forest = M.normalize(obj);
      S.kanbanFocus.A = null;
      save(); render(); updateToolbar(); toast('Imported');
    });
  }

  /* ---------------- init ---------------- */
  function init() {
    els.boards = document.getElementById('boards');
    els.canvas = document.getElementById('canvas');
    els.fileInput = document.getElementById('file-input');
    els.toastHost = document.getElementById('toast-host');

    document.querySelectorAll('[data-icon]').forEach(function (el) {
      el.innerHTML = icon(el.getAttribute('data-icon'), el.classList.contains('logo') ? 16 : 18);
    });

    applyStoredTheme();

    var loaded = load();
    S.forest = loaded || seed();
    if (!loaded) save();

    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    els.boards.addEventListener('dblclick', onDblClick);
    els.boards.addEventListener('focusin', onFocusIn);
    els.boards.addEventListener('input', onInput);
    els.boards.addEventListener('focusout', onFocusOut);
    els.boards.addEventListener('dragstart', onDragStart);
    els.boards.addEventListener('dragover', onDragOver);
    els.boards.addEventListener('drop', onDrop);
    els.boards.addEventListener('dragend', cleanupDrag);
    els.fileInput.addEventListener('change', onFileChange);

    S._centerNext = true;
    render();
    updateToolbar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);

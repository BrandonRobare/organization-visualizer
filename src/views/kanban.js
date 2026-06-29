/* Kanban view: columns are the groups at the current level, cards are their direct
 * subgroups. Double-click (or the "open" link on) a card to drill into it; the
 * breadcrumb climbs back. Keeps a deep tree usable as a flat board. */
(function (global) {
  'use strict';
  var OF = global.OrgViz;

  function grandTotal(forest) {
    var s = 0;
    for (var i = 0; i < forest.roots.length; i++) s += OF.model.total(forest.roots[i]);
    return s;
  }

  function crumbs(forest, focusNode) {
    var c = document.createElement('div');
    c.className = 'crumbs';
    var rootBtn = document.createElement('button');
    rootBtn.setAttribute('data-act', 'kanban-focus');
    rootBtn.setAttribute('data-id', '__root__');
    rootBtn.textContent = 'All groups';
    c.appendChild(rootBtn);
    if (focusNode) {
      var chain = OF.model.ancestorChain(forest, focusNode.id).concat(focusNode);
      chain.forEach(function (n) {
        var sep = document.createElement('span'); sep.className = 'sep'; sep.textContent = '›';
        c.appendChild(sep);
        var b = document.createElement('button');
        b.setAttribute('data-act', 'kanban-focus');
        b.setAttribute('data-id', n.id);
        b.textContent = n.name;
        c.appendChild(b);
      });
    }
    return c;
  }

  function column(g, base) {
    var model = OF.model;
    var col = document.createElement('div');
    col.className = 'column';
    col.setAttribute('data-drop-id', g.id);

    var head = document.createElement('div');
    head.className = 'col-head';
    head.appendChild(OF.card.build(g, { percentBase: base }));
    col.appendChild(head);

    var body = document.createElement('div');
    body.className = 'col-cards';
    var gt = model.total(g);
    g.children.forEach(function (c) {
      var cc = OF.card.build(c, { percentBase: gt });
      cc.classList.add('col-card');
      if (c.children.length) {
        var drill = document.createElement('button');
        drill.className = 'drill';
        drill.setAttribute('data-act', 'kanban-focus');
        drill.setAttribute('data-id', c.id);
        drill.innerHTML = OF.icon('enter', 14) +
          '<span>' + c.children.length + ' subgroup' + (c.children.length > 1 ? 's' : '') + ' — open</span>';
        cc.appendChild(drill);
      }
      body.appendChild(cc);
    });
    col.appendChild(body);

    var add = document.createElement('button');
    add.className = 'btn col-add';
    add.setAttribute('data-act', 'addchild');
    add.setAttribute('data-id', g.id);
    add.innerHTML = OF.icon('plus', 16) + '<span>Add subgroup</span>';
    col.appendChild(add);
    return col;
  }

  function render(container, forest, opts) {
    opts = opts || {};
    var model = OF.model;
    container.className = 'board view-kanban';

    var focusId = opts.focusId || null;
    var focusNode = null;
    if (focusId) {
      var f = model.findNode(forest, focusId);
      if (f) focusNode = f.node; else focusId = null;
    }
    var cols = focusNode ? focusNode.children : forest.roots;
    var base = focusNode ? model.total(focusNode) : grandTotal(forest);

    var wrap = document.createElement('div');
    var bar = document.createElement('div');
    bar.className = 'kanban-bar';
    bar.appendChild(crumbs(forest, focusNode));
    wrap.appendChild(bar);

    if (!cols.length) {
      var e = document.createElement('div');
      e.className = 'empty';
      e.innerHTML = OF.icon('folder', 34) +
        '<h2>' + (focusNode ? 'No subgroups yet' : 'No groups yet') + '</h2>' +
        '<p>' + (focusNode ? 'Add a subgroup inside ' + escapeHtml(focusNode.name) + '.' : 'Use “Add group” in the toolbar to start.') + '</p>';
      if (focusNode) {
        var add = document.createElement('button');
        add.className = 'btn primary';
        add.setAttribute('data-act', 'addchild');
        add.setAttribute('data-id', focusNode.id);
        add.innerHTML = OF.icon('plus', 16) + '<span>Add subgroup</span>';
        e.appendChild(add);
      }
      wrap.appendChild(e);
    } else {
      var columns = document.createElement('div');
      columns.className = 'columns';
      cols.forEach(function (g) { columns.appendChild(column(g, base)); });
      wrap.appendChild(columns);
    }
    container.textContent = '';
    container.appendChild(wrap);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch];
    });
  }

  OF.views = OF.views || {};
  OF.views.kanban = render;
})(window);

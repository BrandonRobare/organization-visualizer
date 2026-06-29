/* Nested-cards view: recursive indented cards with a dashed guide line. */
(function (global) {
  'use strict';
  var OF = global.OrgViz;

  function grandTotal(forest) {
    var s = 0;
    for (var i = 0; i < forest.roots.length; i++) s += OF.model.total(forest.roots[i]);
    return s;
  }

  function branch(node, base) {
    var wrap = document.createElement('div');
    wrap.className = 'branch' + (node.collapsed ? ' collapsed' : '');
    wrap.appendChild(OF.card.build(node, { percentBase: base }));
    if (node.children.length) {
      var kids = document.createElement('div');
      kids.className = 'children';
      var parentTotal = OF.model.total(node);
      for (var i = 0; i < node.children.length; i++) {
        kids.appendChild(branch(node.children[i], parentTotal));
      }
      wrap.appendChild(kids);
    }
    return wrap;
  }

  function render(container, forest) {
    container.className = 'board view-nested';
    var root = document.createElement('div');
    root.className = 'tree-root';
    var base = grandTotal(forest);
    for (var i = 0; i < forest.roots.length; i++) {
      root.appendChild(branch(forest.roots[i], base));
    }
    root.appendChild(OF.views.rootDropZone());
    container.textContent = '';
    container.appendChild(root);
  }

  OF.views = OF.views || {};
  OF.views.nested = render;
})(window);

/* Org-chart view: each top-level group becomes its own top-down tree, drawn with
 * the classic nested-<ul> CSS connectors. */
(function (global) {
  'use strict';
  var OF = global.OrgViz;

  function grandTotal(forest) {
    var s = 0;
    for (var i = 0; i < forest.roots.length; i++) s += OF.model.total(forest.roots[i]);
    return s;
  }

  function li(node, base) {
    var el = document.createElement('li');
    if (node.collapsed) el.className = 'collapsed';
    el.appendChild(OF.card.build(node, { percentBase: base }));
    if (node.children.length && !node.collapsed) {
      var ul = document.createElement('ul');
      var parentTotal = OF.model.total(node);
      for (var i = 0; i < node.children.length; i++) {
        ul.appendChild(li(node.children[i], parentTotal));
      }
      el.appendChild(ul);
    }
    return el;
  }

  function render(container, forest) {
    container.className = 'board view-org';
    var root = document.createElement('div');
    root.className = 'tree-root';
    var base = grandTotal(forest);
    for (var i = 0; i < forest.roots.length; i++) {
      var tree = document.createElement('div');
      tree.className = 'org-tree';
      var ul = document.createElement('ul');
      ul.appendChild(li(forest.roots[i], base));
      tree.appendChild(ul);
      root.appendChild(tree);
    }
    var wrap = document.createElement('div');
    wrap.appendChild(root);
    wrap.appendChild(OF.views.rootDropZone());
    container.textContent = '';
    container.appendChild(wrap);
  }

  OF.views = OF.views || {};
  OF.views.orgchart = render;
})(window);

/*
 * OrgViz data model — DOM-free, unit-testable core.
 *
 * A Forest holds top-level groups (the sketch's A / B / C). Every Node has its
 * own editable headcount (ownCount); a node's *total* is its own count plus the
 * total of every descendant, computed on demand. Totals are never stored, so a
 * move() automatically re-rolls both the old and new ancestor chains.
 *
 * Shape:
 *   Forest = { version: number, roots: Node[] }
 *   Node   = { id, name, ownCount, color, collapsed, children: Node[] }
 */
(function (global) {
  'use strict';

  var VERSION = 1;

  /* Curated, dark-mode-friendly palette. Keys map to CSS rules in styles.css. */
  var PALETTE = [
    'slate', 'red', 'orange', 'amber', 'green', 'teal',
    'cyan', 'blue', 'indigo', 'violet', 'pink', 'rose'
  ];

  var _seq = 0;
  function genId() {
    _seq += 1;
    return 'n' + _seq.toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function makeNode(opts) {
    opts = opts || {};
    return {
      id: opts.id || genId(),
      name: typeof opts.name === 'string' ? opts.name : 'New group',
      ownCount: toCount(opts.ownCount),
      color: opts.color || 'slate',
      collapsed: !!opts.collapsed,
      children: Array.isArray(opts.children) ? opts.children : []
    };
  }

  function makeForest(roots) {
    return { version: VERSION, roots: Array.isArray(roots) ? roots : [] };
  }

  /* Coerce any input into a non-negative integer headcount. */
  function toCount(v) {
    var n = Math.round(Number(v));
    if (!isFinite(n) || n < 0) return 0;
    return n;
  }

  /* ---- derived values (pure) ---- */

  function total(node) {
    var t = node.ownCount || 0;
    for (var i = 0; i < node.children.length; i++) t += total(node.children[i]);
    return t;
  }

  /* Number of descendant groups (not counting `node` itself). */
  function countDescendants(node) {
    var n = 0;
    for (var i = 0; i < node.children.length; i++) {
      n += 1 + countDescendants(node.children[i]);
    }
    return n;
  }

  /* Locate a node anywhere in the forest. Returns {node, parent, list, index}
   * where `list` is the array the node lives in (a parent's children, or roots),
   * or null if not found. parent is null for top-level nodes. */
  function findNode(forest, id) {
    function walk(list, parent) {
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (n.id === id) return { node: n, parent: parent, list: list, index: i };
        var hit = walk(n.children, n);
        if (hit) return hit;
      }
      return null;
    }
    return walk(forest.roots, null);
  }

  /* True if `descId` is `node` itself or anywhere beneath it. Used to forbid
   * dropping a group into its own subtree (which would create a cycle). */
  function isSelfOrDescendant(node, descId) {
    if (node.id === descId) return true;
    for (var i = 0; i < node.children.length; i++) {
      if (isSelfOrDescendant(node.children[i], descId)) return true;
    }
    return false;
  }

  function ancestorChain(forest, id) {
    var chain = [];
    function walk(list, trail) {
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (n.id === id) { chain = trail.slice(); return true; }
        if (walk(n.children, trail.concat(n))) return true;
      }
      return false;
    }
    walk(forest.roots, []);
    return chain;
  }

  /* ---- mutations (operate in place on a forest) ---- */

  function addRoot(forest, opts) {
    var node = makeNode(opts);
    forest.roots.push(node);
    return node;
  }

  function addChild(forest, parentId, opts) {
    var f = findNode(forest, parentId);
    if (!f) return null;
    var node = makeNode(opts);
    f.node.children.push(node);
    f.node.collapsed = false;
    return node;
  }

  function rename(forest, id, name) {
    var f = findNode(forest, id);
    if (f) f.node.name = String(name);
    return !!f;
  }

  function setOwnCount(forest, id, n) {
    var f = findNode(forest, id);
    if (f) f.node.ownCount = toCount(n);
    return !!f;
  }

  function setColor(forest, id, color) {
    var f = findNode(forest, id);
    if (f) f.node.color = color;
    return !!f;
  }

  function toggleCollapse(forest, id, value) {
    var f = findNode(forest, id);
    if (!f) return false;
    f.node.collapsed = typeof value === 'boolean' ? value : !f.node.collapsed;
    return true;
  }

  function deleteNode(forest, id) {
    var f = findNode(forest, id);
    if (!f) return null;
    f.list.splice(f.index, 1);
    return f.node;
  }

  /* Move `id` to become a child of `newParentId` (null = top level) at `index`
   * (defaults to the end). Returns true on success. Rejects moves that would
   * place a node inside itself or one of its descendants. */
  function move(forest, id, newParentId, index) {
    if (id === newParentId) return false;
    var src = findNode(forest, id);
    if (!src) return false;

    var destList, destParent;
    if (newParentId == null) {
      destList = forest.roots;
      destParent = null;
    } else {
      if (isSelfOrDescendant(src.node, newParentId)) return false;
      var dst = findNode(forest, newParentId);
      if (!dst) return false;
      destList = dst.node.children;
      destParent = dst.node;
    }

    var sameList = src.list === destList;
    var insertAt = typeof index === 'number' ? index : destList.length;

    src.list.splice(src.index, 1);
    if (sameList && src.index < insertAt) insertAt -= 1;
    if (insertAt < 0) insertAt = 0;
    if (insertAt > destList.length) insertAt = destList.length;
    destList.splice(insertAt, 0, src.node);
    if (destParent) destParent.collapsed = false;
    return true;
  }

  /* ---- (de)serialisation ---- */

  function clone(forest) {
    return JSON.parse(JSON.stringify(forest));
  }

  function isValidForest(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.roots)) return false;
    function okNode(n) {
      return n && typeof n === 'object' &&
        typeof n.name === 'string' &&
        Array.isArray(n.children) &&
        n.children.every(okNode);
    }
    return o.roots.every(okNode);
  }

  /* Fill in any missing/!-typed fields after import so older or hand-edited
   * files render safely. Returns a fresh, normalized forest. */
  function normalize(o) {
    function fix(n) {
      return makeNode({
        id: typeof n.id === 'string' ? n.id : undefined,
        name: typeof n.name === 'string' ? n.name : 'Group',
        ownCount: n.ownCount,
        color: typeof n.color === 'string' ? n.color : 'slate',
        collapsed: !!n.collapsed,
        children: (n.children || []).map(fix)
      });
    }
    return makeForest((o.roots || []).map(fix));
  }

  global.OrgViz = global.OrgViz || {};
  global.OrgViz.model = {
    VERSION: VERSION,
    PALETTE: PALETTE,
    genId: genId,
    makeNode: makeNode,
    makeForest: makeForest,
    toCount: toCount,
    total: total,
    countDescendants: countDescendants,
    findNode: findNode,
    isSelfOrDescendant: isSelfOrDescendant,
    ancestorChain: ancestorChain,
    addRoot: addRoot,
    addChild: addChild,
    rename: rename,
    setOwnCount: setOwnCount,
    setColor: setColor,
    toggleCollapse: toggleCollapse,
    deleteNode: deleteNode,
    move: move,
    clone: clone,
    isValidForest: isValidForest,
    normalize: normalize
  };
})(typeof window !== 'undefined' ? window : this);

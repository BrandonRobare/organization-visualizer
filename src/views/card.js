/* Shared group-card builder. Returns a DOM element with data-* hooks; all event
 * handling lives in app.js via delegation, so cards stay presentational. */
(function (global) {
  'use strict';
  var OF = global.OrgViz;

  function applyColor(el, color) {
    if (typeof color === 'string' && color.charAt(0) === '#') {
      el.style.cssText +=
        ';--c-dot:' + color +
        ';--c-fg:' + color +
        ';--c-bd:color-mix(in srgb,' + color + ' 50%, var(--surface))' +
        ';--c-bg:color-mix(in srgb,' + color + ' 15%, var(--surface))';
      el.setAttribute('data-color', 'custom');
    } else {
      el.setAttribute('data-color', color || 'slate');
    }
  }

  /* opts: { percentBase?: number } */
  function build(node, opts) {
    opts = opts || {};
    var model = OF.model, icon = OF.icon;
    var hasKids = node.children.length > 0;
    var totalVal = model.total(node);

    var card = document.createElement('div');
    card.className = 'card';
    card.setAttribute('data-id', node.id);
    card.setAttribute('draggable', 'true');
    card.tabIndex = 0;
    applyColor(card, node.color);

    var top = document.createElement('div');
    top.className = 'card-top';

    if (hasKids) {
      var col = document.createElement('button');
      col.className = 'icon-btn collapse-btn';
      col.setAttribute('data-act', 'collapse');
      col.setAttribute('aria-expanded', String(!node.collapsed));
      col.setAttribute('aria-label', node.collapsed ? 'Expand' : 'Collapse');
      col.innerHTML = icon('chevron', 16);
      top.appendChild(col);
    }

    var sw = document.createElement('span');
    sw.className = 'swatch';
    sw.setAttribute('data-act', 'color');
    sw.setAttribute('role', 'button');
    sw.setAttribute('tabindex', '0');
    sw.title = 'Change color';
    top.appendChild(sw);

    var name = document.createElement('input');
    name.className = 'name';
    name.setAttribute('data-act', 'name');
    name.value = node.name;
    name.setAttribute('aria-label', 'Group name');
    name.autocomplete = 'off';
    top.appendChild(name);

    var menuBtn = document.createElement('button');
    menuBtn.className = 'icon-btn';
    menuBtn.setAttribute('data-act', 'menu');
    menuBtn.title = 'More actions';
    menuBtn.setAttribute('aria-label', 'More actions');
    menuBtn.innerHTML = icon('dots', 16);
    top.appendChild(menuBtn);

    card.appendChild(top);

    var stats = document.createElement('div');
    stats.className = 'card-stats';

    var tot = document.createElement('span');
    tot.className = 'total';
    tot.setAttribute('data-total-for', node.id);
    tot.textContent = totalVal;
    tot.title = 'Total people (own + everything nested)';
    stats.appendChild(tot);

    var ownWrap = document.createElement('span');
    ownWrap.className = 'own-wrap';
    ownWrap.appendChild(document.createTextNode('+'));
    var own = document.createElement('input');
    own.className = 'own';
    own.type = 'number';
    own.min = '0';
    own.step = '1';
    own.value = node.ownCount;
    own.setAttribute('data-act', 'own');
    own.setAttribute('aria-label', 'Direct headcount for this group');
    own.title = 'People directly in this group (not its subgroups)';
    ownWrap.appendChild(own);
    ownWrap.appendChild(document.createTextNode(' direct'));
    stats.appendChild(ownWrap);

    var pct = document.createElement('span');
    pct.className = 'pct';
    pct.setAttribute('data-pct-for', node.id);
    if (opts.percentBase && opts.percentBase > 0) {
      pct.textContent = Math.round((totalVal / opts.percentBase) * 100) + '%';
    }
    stats.appendChild(pct);

    card.appendChild(stats);
    return card;
  }

  /* A subtle drop target (shown emphasised while dragging) for pulling a group
   * back out to the top level. Used by the nested and org-chart views. */
  function rootDropZone() {
    var z = document.createElement('div');
    z.className = 'root-zone';
    z.setAttribute('data-drop-id', '__root__');
    z.innerHTML = OF.icon('upload', 16) + '<span>Drop here to make a top-level group</span>';
    return z;
  }

  OF.card = { build: build, applyColor: applyColor };
  OF.views = OF.views || {};
  OF.views.rootDropZone = rootDropZone;
})(window);

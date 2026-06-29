/* Save / share helpers. JSON works with zero dependencies; PNG/PDF use the
 * vendored html2canvas + jsPDF, falling back to the browser print dialog. */
(function (global) {
  'use strict';
  var OF = global.OrgViz;

  function download(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 120);
  }

  function exportJSON(forest, filename) {
    download(new Blob([JSON.stringify(forest, null, 2)], { type: 'application/json' }),
      filename || 'organization.json');
  }

  function importJSON(file, cb) {
    var r = new FileReader();
    r.onload = function () {
      try { cb(null, JSON.parse(String(r.result))); }
      catch (e) { cb(e); }
    };
    r.onerror = function () { cb(r.error || new Error('Could not read file')); };
    r.readAsText(file);
  }

  function snapshot(el) {
    if (!global.html2canvas) return Promise.reject(new Error('html2canvas not loaded'));
    var bg = getComputedStyle(document.body).backgroundColor || '#ffffff';
    return global.html2canvas(el, {
      backgroundColor: bg,
      scale: Math.min(2, global.devicePixelRatio || 1),
      useCORS: true,
      logging: false
    });
  }

  function exportPNG(el, filename) {
    return snapshot(el).then(function (canvas) {
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (b) {
          if (!b) return reject(new Error('Could not render image'));
          download(b, filename || 'organization.png'); resolve();
        }, 'image/png');
      });
    });
  }

  function getJsPDF() {
    var ns = global.jspdf || global.jsPDF;
    if (!ns) return null;
    return ns.jsPDF || ns;
  }

  function exportPDF(el, filename) {
    var JsPDF = getJsPDF();
    if (!JsPDF) return Promise.reject(new Error('jsPDF not loaded'));
    return snapshot(el).then(function (canvas) {
      var img = canvas.toDataURL('image/png');
      var landscape = canvas.width >= canvas.height;
      var pdf = new JsPDF({ orientation: landscape ? 'l' : 'p', unit: 'pt', format: 'a4' });
      var pw = pdf.internal.pageSize.getWidth();
      var ph = pdf.internal.pageSize.getHeight();
      var margin = 24;
      var ratio = Math.min((pw - margin * 2) / canvas.width, (ph - margin * 2) / canvas.height);
      var w = canvas.width * ratio, h = canvas.height * ratio;
      pdf.addImage(img, 'PNG', (pw - w) / 2, margin, w, h);
      pdf.save(filename || 'organization.pdf');
    });
  }

  OF.exporter = {
    exportJSON: exportJSON,
    importJSON: importJSON,
    exportPNG: exportPNG,
    exportPDF: exportPDF,
    canImage: function () { return !!global.html2canvas; },
    canPDF: function () { return !!getJsPDF() && !!global.html2canvas; }
  };
})(window);

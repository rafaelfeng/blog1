// The course area shows itself in the way of one role at a time: murid, pengajar, wali (parent) or
// pengelola (manager). Written into its pages (scripts/lib/kursus-bingkai.js) and run before anything
// is drawn, so the right menu and colour are there from the start. boleh: the roles of this page.
// A page of several roles keeps the one that was used last. It only decides what is shown.
window.PBMode = function (boleh) {
  var h = document.documentElement, l = (h.getAttribute('data-level') || '').split(' '), m = '';
  function punya(x) { return x === 'murid' || l.indexOf(x) >= 0; }
  try { m = localStorage.getItem('pb.mode') || ''; } catch (e) {}
  if (boleh.indexOf(m) < 0 || !punya(m)) m = boleh.filter(function (x) { return x !== 'murid' && punya(x) && l.indexOf('murid') < 0; })[0] || boleh.filter(punya)[0] || boleh[0];
  h.setAttribute('data-mode', m);
  if (l.indexOf('masuk') >= 0) try { localStorage.setItem('pb.mode', m); } catch (e) {}
  return m;
};

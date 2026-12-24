// The gate of the pages that are not for everyone, first half (scripts/lib/gerbang.js). Written into the head and run
// before anything is drawn: without an account it goes to the login right away. The page itself is
// hidden by the style next to this script until gerbang.js opens it.
window.PBGerbang = function (rel) {
  var s = null;
  try { s = localStorage.getItem('pb.sesi') || localStorage.getItem('pb.akun'); } catch (e) { return; } // no storage: gerbang.js decides
  if (!s) location.replace(rel + 'login.html?next=' + encodeURIComponent(location.pathname + location.search + location.hash));
};

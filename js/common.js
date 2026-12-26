/* Общие функции: экранирование HTML, шапка, печать бланков. */
window.esc = function (s) {
  return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
};
document.addEventListener('DOMContentLoaded', function () {
  var btn = document.getElementById('headerContactsToggle');
  var hdr = document.querySelector('.header');
  if (btn && hdr) btn.addEventListener('click', function () {
    btn.setAttribute('aria-expanded', String(hdr.classList.toggle('contacts-open')));
  });
  document.querySelectorAll('.print-btn').forEach(function (b) {
    b.addEventListener('click', function () { window.print(); });
  });
});

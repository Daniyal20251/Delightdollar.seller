/* Delight Seller - theme guard: the app uses one clean light theme */
(function () {
  try { localStorage.setItem('darkMode', 'false'); } catch (e) {}
  var h = document.documentElement;
  function fix() { if (h.getAttribute('data-theme') !== 'light') h.setAttribute('data-theme', 'light'); }
  fix();
  new MutationObserver(fix).observe(h, { attributes: true, attributeFilter: ['data-theme'] });
})();

/* keep the store page working: it reads the seller phone from storage */
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a[href="myStore.html"]');
  if (!a) return;
  try { var s = JSON.parse(localStorage.getItem('seller') || 'null'); if (s && s.phone) localStorage.setItem('sellerPhone', s.phone); } catch (x) {}
});

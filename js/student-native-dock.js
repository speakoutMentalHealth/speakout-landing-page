(() => {
  const dock = document.querySelector('.student-native-dashboard .student-dock');
  if (!dock) return;
  const links = [...dock.querySelectorAll('a[href^="#"]')];
  function sync() {
    const active = links.find(link => link.hash === location.hash) || links[0];
    for (const link of links) {
      if (link === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  window.addEventListener('hashchange', sync);
  sync();
})();

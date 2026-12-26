(() => {
  const key = 'herscheyman.excludeAnalytics';
  const hello = document.getElementById('hello');
  let timer;

  function isExcluded() {
    try { return localStorage.getItem(key) === '1'; }
    catch { return false; }
  }

  function stopWaiting() {
    clearTimeout(timer);
    document.removeEventListener('click', start);
    document.removeEventListener('visibilitychange', schedule);
    window.removeEventListener('storage', sync);
  }

  function showExcluded() {
    stopWaiting();
    hello.style.color = 'var(--acc2, #d65b00)';
    hello.setAttribute('aria-label', hello.textContent + (isExcluded()
      ? ' Browser excluded from future analytics'
      : ' Analytics preference could not be saved'));
  }

  hello.addEventListener('click', () => {
    try { localStorage.setItem(key, '1'); }
    catch { /* Still cancel any pending beacon if storage is blocked. */ }
    showExcluded();
  });

  function sync(event) {
    if (event.key === key && event.newValue === '1') showExcluded();
  }

  function start(event) {
    if (event && hello.contains(event.target)) return;
    if (isExcluded()) return showExcluded();
    stopWaiting();
    const script = document.createElement('script');
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    script.dataset.cfBeacon = JSON.stringify({token: '6014ec0d336a49f8ae42f4f942e66149'});
    document.head.append(script);
  }

  // Give a first-time visitor five visible seconds, or until another click.
  function schedule() {
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(start, 5000);
  }

  if (isExcluded()) return showExcluded();
  window.addEventListener('storage', sync);
  document.addEventListener('click', start);
  document.addEventListener('visibilitychange', schedule);
  schedule();
})();

// Reuse the calendar on the start page while keeping its styles independent.
if (window.parent !== window && new URLSearchParams(location.search).get('embed') === '1') {
  document.documentElement.classList.add('calendar-embedded');
  let pending = false;
  const reportSize = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      window.parent.postMessage({type:'weiter-calendar-size',height:Math.ceil(document.body.getBoundingClientRect().height) + 12}, location.origin);
    });
  };
  new ResizeObserver(reportSize).observe(document.body);
  window.addEventListener('load', reportSize);
  document.fonts.ready.then(reportSize);
  reportSize();
} else {
  const frame = document.getElementById('home-calendar-frame');
  if (frame) window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow || event.data?.type !== 'weiter-calendar-size') return;
    const height = event.data.height;
    if (Number.isFinite(height) && height >= 100 && height <= 20000) frame.style.height = `${Math.ceil(height)}px`;
  });
}

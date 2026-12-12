// One clock for the dashboard, including any open drawers.
export function startPolling(seconds, refresh) {
  if (!seconds) return;
  let timer;
  function sync() {
    clearInterval(timer);
    if (!document.hidden) timer = setInterval(refresh, seconds * 1000);
  }
  function visibilityChanged() {
    sync();
    if (!document.hidden) refresh();
  }
  sync();
  document.addEventListener('visibilitychange', visibilityChanged);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', visibilityChanged);
  };
}

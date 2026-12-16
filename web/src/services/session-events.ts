const sessionKey = 'aurora-session-event';
const mismatchEvent = 'aurora-session-mismatch';

export function announceSessionChange() {
  try {
    // Changes wake other tabs on this origin. This contains no credential or identity.
    localStorage.setItem(sessionKey, `${Date.now()}:${Math.random()}`);
  } catch {
    // Focus and the per-request identity check still work if storage is unavailable.
  }
}

export function announceSessionMismatch() {
  window.dispatchEvent(new Event(mismatchEvent));
}

export function observeSession(check: (blocking: boolean) => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === sessionKey) check(true);
  };
  const onMismatch = () => check(true);
  const onFocus = () => check(false);
  window.addEventListener('storage', onStorage);
  window.addEventListener(mismatchEvent, onMismatch);
  window.addEventListener('focus', onFocus);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(mismatchEvent, onMismatch);
    window.removeEventListener('focus', onFocus);
  };
}

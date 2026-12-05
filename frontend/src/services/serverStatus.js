// Tracks requests that are taking long, so the page can say the server is starting.
// The backend sleeps when idle (Railway free plan) and can take up to a minute to wake.

const SLOW_AFTER_MS = 4000;
let slowCount = 0;
const listeners = new Set();

const notify = () => listeners.forEach((listener) => listener(slowCount > 0));

/** Call when a request starts; call the returned function when it ends. */
export function trackRequest() {
  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    slowCount += 1;
    notify();
  }, SLOW_AFTER_MS);
  return () => {
    clearTimeout(timer);
    if (slow) {
      slowCount -= 1;
      notify();
    }
  };
}

export function subscribeToSlowRequests(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

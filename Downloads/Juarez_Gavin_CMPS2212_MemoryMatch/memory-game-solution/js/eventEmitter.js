// ============================================================================
// eventEmitter.js — Pub/Sub factory (Observer Pattern core)
// ============================================================================

export function createEventEmitter() {
  // TODO (1): DONE
  // A plain object where each key is an event name, value is array of listeners.
  // e.g: { 'game:started': [fn1, fn2], 'game:won': [fn3] }
  // Lives in closure — nothing outside can ever read or write this directly.
  const listeners = {};

  function on(eventName, listener) {
    // TODO (2): DONE
    // Catch bugs early: if someone passes a non-function, throw immediately.
    if (typeof listener !== 'function') {
      throw new TypeError(`Listener for "${eventName}" must be a function.`);
    }
    // If no array exists yet for this event name, create one.
    if (!listeners[eventName]) {
      listeners[eventName] = [];
    }
    // Add this listener to the end of the array for this event.
    listeners[eventName].push(listener);
  }

  function off(eventName, listener) {
    // TODO (3): DONE
    // Nothing registered for this event? Quietly return.
    if (!listeners[eventName]) return;
    // Build a NEW array that excludes the specific function reference.
    // Using filter (not splice) means we never mutate the array mid-emit.
    listeners[eventName] = listeners[eventName].filter(fn => fn !== listener);
  }

  function emit(eventName, payload) {
    // TODO (4): DONE
    // Nobody listening? Do nothing — this is expected and not an error.
    if (!listeners[eventName]) return;
    // Call each listener with the payload. try/catch per listener so
    // one broken handler never stops the others from running.
    listeners[eventName].forEach(fn => {
      try {
        fn(payload);
      } catch (err) {
        console.error(`Error in listener for "${eventName}":`, err);
      }
    });
  }

  return Object.freeze({ on, off, emit });
}

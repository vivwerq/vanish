(() => {
  "use strict";

  const root = (globalThis.__VANISH_SHARED__ = globalThis.__VANISH_SHARED__ || {});
  const api = globalThis.browser ?? globalThis.chrome;

  root.api = api;

  root.DEFAULT_SETTINGS = Object.freeze({
    preset: "raven",
    durationMs: 3200,
    holdFinalMs: 1000,
    gestureEnabled: false,
    gestureType: "open_palm", // "open_palm" | "peace"
    gestureHoldMs: 1400,
    useSegmentation: true,
    showInMeetButton: true,
    autoLeave: true,
    autoMuteMic: true,
    localSfx: true,
    outgoingSfx: false,
    sfxVolume: 0.72
  });

  function storageArea() {
    if (!api?.storage) return null;
    return api.storage.sync ?? api.storage.local ?? null;
  }

  function callStorageGet(area, keys) {
    return new Promise((resolve) => {
      try {
        const res = area.get(keys, (items) => {
          if (api.runtime?.lastError) {
            resolve({});
          } else {
            resolve(items || {});
          }
        });
        if (res && typeof res.then === "function") {
          res.then((items) => resolve(items || {}), () => resolve({}));
        }
      } catch (_) {
        resolve({});
      }
    });
  }

  function callStorageSet(area, value) {
    return new Promise((resolve) => {
      try {
        const res = area.set(value, () => resolve());
        if (res && typeof res.then === "function") {
          res.then(() => resolve(), () => resolve());
        }
      } catch (_) {
        resolve();
      }
    });
  }

  root.getSettings = async function getSettings() {
    const area = storageArea();
    if (!area) return { ...root.DEFAULT_SETTINGS };
    const stored = await callStorageGet(area, Object.keys(root.DEFAULT_SETTINGS));
    return { ...root.DEFAULT_SETTINGS, ...stored };
  };

  root.saveSettings = async function saveSettings(patch) {
    const area = storageArea();
    const current = await root.getSettings();
    const next = { ...current, ...patch };
    if (area) {
      await callStorageSet(area, patch);
    }
    return next;
  };

  root.sendTabMessage = function sendTabMessage(tabId, message) {
    return new Promise((resolve, reject) => {
      try {
        const res = api.tabs.sendMessage(tabId, message, (response) => {
          if (api.runtime?.lastError) {
            reject(new Error(api.runtime.lastError.message));
          } else {
            resolve(response);
          }
        });
        if (res && typeof res.then === "function") {
          res.then(resolve, reject);
        }
      } catch (err) {
        reject(err);
      }
    });
  };
})();

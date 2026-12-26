(() => {
  "use strict";

  const api = globalThis.browser ?? globalThis.chrome;

  api.runtime.onInstalled.addListener((details) => {
    if (details.reason === "install") {
      const storage = api.storage?.sync ?? api.storage?.local;
      if (!storage) return;
      storage.set({
        preset: "raven",
        durationMs: 3200,
        holdFinalMs: 1000,
        gestureEnabled: false,
        gestureType: "open_palm",
        gestureHoldMs: 1400,
        useSegmentation: true,
        showInMeetButton: true,
        autoLeave: true,
        autoMuteMic: true,
        localSfx: true,
        outgoingSfx: false,
        sfxVolume: 0.72
      });
    }
  });

  if (api.commands?.onCommand) {
    api.commands.onCommand.addListener(async (command) => {
      if (command !== "trigger-vanish") return;
      try {
        const tabs = await api.tabs.query({ active: true, currentWindow: true });
        const tab = tabs?.[0];
        const supported =
          tab?.url?.startsWith("https://meet.google.com/") ||
          tab?.url?.startsWith("https://web.whatsapp.com/");
        if (tab?.id && supported) {
          api.tabs.sendMessage(tab.id, { type: "VANISH_TRIGGER" });
        }
      } catch (_) {}
    });
  }
})();

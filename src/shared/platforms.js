(() => {
  "use strict";

  const ns = (globalThis.__VANISH_MODULES__ = globalThis.__VANISH_MODULES__ || {});
  if (ns.platforms) return;

  const PLATFORMS = [
    {
      id: "meet",
      name: "Google Meet",
      shortName: "Meet",
      origin: "https://meet.google.com/",
      leaveVerb: "leaves Meet",
      matches(url) {
        return typeof url === "string" && url.startsWith("https://meet.google.com/");
      },
      isInCall(url) {
        return /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/i.test(url || "");
      },
      shouldShowPill(url, cameraState) {
        return this.isInCall(url) || Boolean(cameraState?.active);
      },
      leaveLabels: [
        "leave call", "leave meeting", "leave",
        "salir de la llamada", "abandonar la llamada",
        "quitter l'appel", "quitter la réunion",
        "anruf verlassen", "meeting verlassen",
        "sair da chamada", "encerrar chamada",
        "abbandona chiamata", "lascia la riunione",
        "कॉल छोड़ें", "मीटिंग छोड़ें",
        "通話を終了", "退出", "통화 나가기", "покинуть встречу", "выйти"
      ],
      leaveIconSelectors: [],
      leaveTextTokens: ["call_end"]
    },
    {
      id: "whatsapp",
      name: "WhatsApp Web",
      shortName: "WhatsApp",
      origin: "https://web.whatsapp.com/",
      leaveVerb: "ends call",
      matches(url) {
        return typeof url === "string" && url.startsWith("https://web.whatsapp.com/");
      },
      isInCall(_url, cameraState) {
        return Boolean(cameraState?.active || cameraState?.rtcReady);
      },
      shouldShowPill(_url, cameraState) {
        // Keep the floating pill hidden while chatting; show automatically during a video call.
        return Boolean(cameraState?.active || cameraState?.rtcReady);
      },
      leaveLabels: [
        "end call", "end video call", "hang up", "leave call",
        "finalizar llamada", "terminar llamada", "colgar",
        "raccrocher", "terminer l'appel", "quitter l'appel",
        "auflegen", "anruf beenden",
        "desligar", "encerrar chamada", "encerrar ligação",
        "riattacca", "termina chiamata",
        "कॉल समाप्त", "कॉल काटें",
        "通話を終了", "切断", "挂断", "结束通话", "통화 종료", "завершить звонок", "сбросить"
      ],
      leaveIconSelectors: [
        'button[data-testid*="end-call"]',
        'button[data-testid*="hangup"]',
        'button[data-testid*="leave-call"]',
        'button:has([data-icon="call-end"])',
        'button:has([data-icon="end-call"])',
        'button:has([data-icon="hangup"])',
        'button:has([data-icon="call-hangup"])'
      ],
      leaveTextTokens: ["call_end"]
    }
  ];

  function detect(url) {
    for (const p of PLATFORMS) {
      if (p.matches(url)) return p;
    }
    return null;
  }

  function isSupportedUrl(url) {
    return Boolean(detect(url));
  }

  function findLeaveButton(platform) {
    if (!platform) return null;

    // 1. Platform-specific structural selectors
    for (const sel of platform.leaveIconSelectors || []) {
      try {
        const el = document.querySelector(sel);
        if (el) return el;
      } catch (_) {}
    }

    // 2. Multi-language aria-label / title / data-tooltip matches
    const buttons = document.querySelectorAll("button, [role='button']");
    for (const btn of buttons) {
      const label = (
        (btn.getAttribute("aria-label") || "") + " " +
        (btn.getAttribute("data-tooltip") || "") + " " +
        (btn.getAttribute("title") || "")
      ).toLowerCase();
      if (label && platform.leaveLabels.some((pat) => label.includes(pat))) {
        return btn;
      }
    }

    // 3. Material icon text token fallback
    for (const btn of buttons) {
      const text = btn.textContent?.trim();
      if (text && platform.leaveTextTokens?.includes(text)) {
        return btn;
      }
    }
    return null;
  }

  ns.platforms = Object.freeze({
    list: PLATFORMS,
    detect,
    isSupportedUrl,
    findLeaveButton
  });
})();

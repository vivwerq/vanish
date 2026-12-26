(() => {
  "use strict";

  let browser = "chrome";
  let os = "windows";

  const BROWSER_NAMES = {
    chrome: "Chrome",
    brave: "Brave",
    edge: "Edge",
    firefox: "Firefox"
  };
  const OS_NAMES = {
    windows: "Windows",
    linux: "Linux",
    macos: "macOS"
  };

  function getRoute(b, o) {
    const hashCmd = o === "windows"
      ? "Get-FileHash .\\VANISH-Extension-Chromium.zip -Algorithm SHA256"
      : o === "macos"
        ? "shasum -a 256 -c SHA256SUMS --ignore-missing"
        : "sha256sum -c SHA256SUMS --ignore-missing";

    if (b === "firefox") {
      return {
        badge: "Mozilla-signed .xpi",
        asset: "VANISH-Extension-Firefox.xpi",
        title: `Firefox on ${OS_NAMES[o]}`,
        note: "Firefox supports Mozilla-signed self-distributed .xpi packages without listing publicly on AMO. Ordinary consumers can install the signed XPI directly.",
        steps: [
          "Download VANISH-Extension-Firefox.xpi from GitHub Releases.",
          "Verify its SHA-256 hash against SHA256SUMS.",
          "Open the .xpi in Firefox (or drag it onto a Firefox window) and confirm the install prompt.",
          "For unsigned dev builds during testing, use about:debugging -> Load Temporary Add-on."
        ],
        verify: o === "windows"
          ? "Get-FileHash .\\VANISH-Extension-Firefox.xpi -Algorithm SHA256"
          : hashCmd
      };
    }

    if (b === "edge") {
      return {
        badge: "Store recommended / Developer mode",
        asset: "VANISH-Extension-Chromium.zip",
        title: `Edge on ${OS_NAMES[o]}`,
        note: "Microsoft Edge restricts third-party silent installation. Normal users should install from Edge Add-ons once published, or load unpacked via Developer mode from GitHub.",
        steps: [
          "Download and extract VANISH-Extension-Chromium.zip from GitHub Releases.",
          "Open edge://extensions in Microsoft Edge.",
          "Toggle Developer mode on in the left sidebar.",
          "Click Load unpacked and select the extracted folder containing manifest.json."
        ],
        verify: hashCmd
      };
    }

    if (b === "chrome" && o === "linux") {
      return {
        badge: "Developer mode or self-hosted .crx",
        asset: "VANISH-Extension-Chromium.zip",
        title: "Chrome on Linux",
        note: "Google restricts self-hosted extension distribution to managed environments on Windows and macOS, while Linux still allows manual packed .crx or unpacked Developer mode installation.",
        steps: [
          "Download and extract VANISH-Extension-Chromium.zip from GitHub Releases.",
          "Open chrome://extensions and enable Developer mode (top right).",
          "Click Load unpacked and choose the extracted folder containing manifest.json.",
          "Optionally install vanish_amd64.deb or VANISH-x86_64.AppImage only if you want the native companion."
        ],
        verify: hashCmd
      };
    }

    return {
      badge: "Manual Developer mode",
      asset: "VANISH-Extension-Chromium.zip",
      title: `${BROWSER_NAMES[b]} on ${OS_NAMES[o]}`,
      note: `On ${OS_NAMES[o]}, ${BROWSER_NAMES[b]} does not allow third-party installers to silently enable ordinary consumer extensions. Use Developer mode for zero-cost GitHub installation.`,
      steps: [
        "Download VANISH-Extension-Chromium.zip from GitHub Releases and extract it to a permanent folder.",
        `Open ${b === "brave" ? "brave://extensions" : "chrome://extensions"}.`,
        "Enable Developer mode in the top-right corner.",
        "Click Load unpacked and select the extracted folder containing manifest.json.",
        "Reload any open Google Meet tabs so VANISH can attach."
      ],
      verify: hashCmd
    };
  }

  function render() {
    const r = getRoute(browser, os);
    document.getElementById("routeBadge").textContent = r.badge;
    document.getElementById("routeAsset").textContent = r.asset;
    document.getElementById("routeTitle").textContent = r.title;
    document.getElementById("routeNote").textContent = r.note;
    const list = document.getElementById("routeSteps");
    list.textContent = "";
    for (const s of r.steps) {
      const li = document.createElement("li");
      li.textContent = s;
      list.appendChild(li);
    }
    document.getElementById("verifyCmd").textContent = r.verify;

    for (const btn of document.querySelectorAll("[data-browser]")) {
      btn.classList.toggle("active", btn.dataset.browser === browser);
    }
    for (const btn of document.querySelectorAll("[data-os]")) {
      btn.classList.toggle("active", btn.dataset.os === os);
    }
  }

  for (const btn of document.querySelectorAll("[data-browser]")) {
    btn.addEventListener("click", () => {
      browser = btn.dataset.browser;
      render();
    });
  }
  for (const btn of document.querySelectorAll("[data-os]")) {
    btn.addEventListener("click", () => {
      os = btn.dataset.os;
      render();
    });
  }

  const copyBtn = document.getElementById("copyVerifyBtn");
  copyBtn.addEventListener("click", async () => {
    const cmd = document.getElementById("verifyCmd").textContent;
    try {
      await navigator.clipboard.writeText(cmd);
      copyBtn.textContent = "Copied";
      setTimeout(() => { copyBtn.textContent = "Copy"; }, 1400);
    } catch (_) {
      copyBtn.textContent = "Select manually";
    }
  });

  render();
})();

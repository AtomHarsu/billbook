"use client";

import { useEffect, useState } from "react";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "billbook-install-dismissed";

/**
 * Install state shared by the two buttons below. Chrome, Edge and Android offer
 * a real install prompt; iPhone and iPad have no prompt, so we show the two
 * taps instead. Everything stays hidden once BillBook runs as an installed app.
 */
function useInstall() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(true); // hidden until we know

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!event) return;
    await event.prompt();
    await event.userChoice.catch(() => undefined);
    setEvent(null);
  }

  return { event, ios, installed, install, available: !installed && (Boolean(event) || ios) };
}

/** "Install BillBook app" row inside the side menu. */
export default function InstallApp() {
  const { available, event, install } = useInstall();
  const [hint, setHint] = useState(false);
  if (!available) return null;
  return (
    <div className="px-2 pb-2">
      <button
        className="w-full rounded px-3 py-2 text-left text-[0.8125rem] text-bottle-100/80 hover:text-white hover:bg-bottle-800/50 transition-colors flex items-center gap-3"
        onClick={() => (event ? void install() : setHint((h) => !h))}
      >
        <span aria-hidden className="w-[18px] text-center">⤓</span>
        Install BillBook app
      </button>
      {hint && (
        <p className="mt-1 px-3 text-2xs text-bottle-200/70">Tap the Share button in Safari, then &ldquo;Add to Home Screen&rdquo;.</p>
      )}
    </div>
  );
}

/** Banner at the top of the phone screen, so installing doesn't need the menu. */
export function InstallBanner() {
  const { available, event, install } = useInstall();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (!available || dismissed) return null;

  return (
    <div className="no-print lg:hidden bg-bottle-700 text-white px-3 py-2.5 flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="text-[0.8125rem] leading-tight">Install BillBook on your phone</div>
        <div className="text-2xs text-bottle-100/70 mt-0.5">
          {event ? "Opens like an app, straight from your home screen." : "Tap Share in Safari, then “Add to Home Screen”."}
        </div>
      </div>
      {event && (
        <button className="shrink-0 rounded bg-white text-bottle-800 text-[0.8125rem] font-medium px-3 py-1.5 active:bg-bottle-50" onClick={() => void install()}>
          Install
        </button>
      )}
      <button
        className="shrink-0 p-1.5 text-bottle-100/70 hover:text-white"
        aria-label="Dismiss"
        onClick={() => {
          setDismissed(true);
          try {
            localStorage.setItem(DISMISS_KEY, "1");
          } catch {
            /* private mode: it just comes back next visit */
          }
        }}
      >
        ✕
      </button>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * "Install app" button. Chrome, Edge and Android offer a real install prompt;
 * iPhone and iPad have no prompt, so we show the two taps instead. Hidden once
 * BillBook is already running as an installed app.
 */
export default function InstallApp() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(true); // hidden until we know
  const [hint, setHint] = useState(false);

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

  if (installed || (!event && !ios)) return null;

  return (
    <div className="px-2 pb-2">
      <button
        className="w-full rounded px-3 py-2 text-left text-[0.8125rem] text-bottle-100/80 hover:text-white hover:bg-bottle-800/50 transition-colors flex items-center gap-3"
        onClick={async () => {
          if (event) {
            await event.prompt();
            await event.userChoice.catch(() => undefined);
            setEvent(null);
          } else {
            setHint((h) => !h);
          }
        }}
      >
        <span aria-hidden className="w-[18px] text-center">⤓</span>
        Install BillBook app
      </button>
      {hint && (
        <p className="mt-1 px-3 text-2xs text-bottle-200/70">
          Tap the Share button in Safari, then &ldquo;Add to Home Screen&rdquo;.
        </p>
      )}
    </div>
  );
}

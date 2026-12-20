import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPwaBanner() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!promptEvent || dismissed) return null;

  const handleInstall = async () => {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') setPromptEvent(null);
  };

  return (
    <div className="bg-[#1F1A17] text-[#FAF7F2] px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
      <div className="flex items-center gap-2 min-w-0">
        <Download className="w-4 h-4 text-[#F3A88B] shrink-0" />
        <span className="truncate">Pasang aplikasi di layar utama Android untuk akses cepat.</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleInstall}
          className="rounded-lg bg-[#B8421F] hover:bg-[#963417] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
        >
          Pasang
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Tutup banner instalasi"
          className="p-1 text-stone-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

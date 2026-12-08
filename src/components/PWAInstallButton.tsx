import { useState } from 'react';
import { Check, Download, Smartphone, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (variant === 'compact') {
    if (isInstalled || (!isInstallable && !isIOS)) {
      return null;
    }

    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            if (isInstallable) {
              void promptInstall();
            } else {
              setShowIOSGuide((prev) => !prev);
            }
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
          <span className="hidden sm:inline">Install app</span>
          <span className="sm:hidden">Install</span>
        </button>

        {showIOSGuide && isIOS && (
          <div
            role="dialog"
            aria-label="Install Folio on iPhone or iPad"
            className="absolute right-0 mt-2 w-64 rounded-lg border border-zinc-200 bg-white p-3.5 shadow-lg z-50 text-xs text-zinc-700 space-y-2"
          >
            <p className="font-semibold text-zinc-950">Add Folio to your Home Screen</p>
            <p className="leading-relaxed">
              In Safari, tap the <strong>Share</strong> icon, then tap{' '}
              <strong>Add to Home Screen</strong>. Folio will open full-screen and work offline.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="text-xs font-medium text-[#1D4ED8] cursor-pointer"
            >
              Got it
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <section
      aria-labelledby="pwa-install-heading"
      className="bg-white border border-zinc-200 rounded-lg p-4 sm:p-6 space-y-3"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-zinc-700" aria-hidden="true" />
            <h2
              id="pwa-install-heading"
              className="font-display text-base font-semibold text-zinc-950"
            >
              Install Folio for offline use
            </h2>
          </div>
          <p className="text-xs text-zinc-500 leading-relaxed">
            Add Folio to your phone or desktop home screen. Create invoices and download PDFs even without mobile data or Wi-Fi.
          </p>
        </div>
      </div>

      {isInstalled ? (
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <Check className="w-4 h-4" aria-hidden="true" />
          <span>Installed on this device — ready for offline invoicing.</span>
        </p>
      ) : isInstallable ? (
        <button
          type="button"
          onClick={() => void promptInstall()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Install Folio</span>
        </button>
      ) : isIOS ? (
        <p className="text-xs text-zinc-700 bg-zinc-50 border border-zinc-200 rounded-md p-3 leading-relaxed">
          On iPhone or iPad: tap the <strong>Share</strong> button in Safari, then choose{' '}
          <strong>Add to Home Screen</strong>.
        </p>
      ) : (
        <p className="text-xs text-zinc-600">
          Open your browser menu and choose <strong>Install app</strong> or{' '}
          <strong>Add to Home Screen</strong> to use Folio like a native app.
        </p>
      )}
    </section>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print bg-zinc-900 text-white text-xs px-4 py-2 text-center flex items-center justify-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-400" aria-hidden="true" />
      <span>Offline mode — your invoices and PDF exports still work on this device.</span>
    </div>
  );
}

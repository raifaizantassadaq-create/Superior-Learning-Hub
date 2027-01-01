import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export function PWAInstallButton({ compact = false, fullWidth = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Install Superior Learning Hub app"
        title="Install Superior Learning Hub app"
        className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 text-xs font-medium text-[#8C1D7D] bg-[#F4EEF8] hover:bg-[#ECE0F4] border border-[#E9D8EE] rounded-xl transition-colors whitespace-nowrap shrink-0 ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        {!compact && <span>Install App</span>}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install Superior Learning Hub on iOS"
          title="Install Superior Learning Hub on iOS"
          className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 text-xs font-medium text-[#8C1D7D] bg-[#F4EEF8] hover:bg-[#ECE0F4] border border-[#E9D8EE] rounded-xl transition-colors whitespace-nowrap shrink-0 ${
            fullWidth ? 'w-full' : ''
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          {!compact && <span>Install App</span>}
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install Superior Learning Hub on iPhone or iPad"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B24]/55 backdrop-blur-xs p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white border border-[#E9D8EE] p-5 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[#1E1B24]">
                  Install Superior Learning Hub
                </h3>
                <button
                  type="button"
                  aria-label="Close install instructions"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-2 text-[#787086] hover:text-[#1E1B24] rounded-xl"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-[#524B5E] leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs font-semibold text-[#8C1D7D] mt-0.5">1.</span>
                  <span>
                    Tap the{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-[#1E1B24]">
                      <Share className="w-3.5 h-3.5 text-[#8C1D7D]" />
                      Share
                    </span>{' '}
                    button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs font-semibold text-[#8C1D7D] mt-0.5">2.</span>
                  <span>
                    Scroll down and tap <strong className="text-[#1E1B24]">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs font-semibold text-[#8C1D7D] mt-0.5">3.</span>
                  <span>
                    Tap <strong className="text-[#1E1B24]">Add</strong> to launch SLH full-screen like
                    a native app.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#8C1D7D] hover:bg-[#7A186D] text-white text-sm font-medium transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

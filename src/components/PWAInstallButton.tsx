import React, { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'drawer' | 'compact';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'drawer',
  className = '',
}) => {
  const { isInstalled, isIOS, canPromptNatively, promptInstall } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  // Never show install affordance when already running as an installed standalone app
  if (isInstalled) return null;

  const handleClick = async () => {
    if (canPromptNatively) {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') {
        setGuideOpen(true);
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      {variant === 'drawer' ? (
        <button
          type="button"
          onClick={handleClick}
          className={`w-full min-h-[44px] px-3 inline-flex items-center justify-between gap-2 text-xs font-semibold text-[#111216] bg-[#D4AF37] hover:bg-[#E0BE5D] active:scale-[0.99] rounded-lg transition-all touch-manipulation ${className}`}
        >
          <span className="inline-flex items-center gap-2">
            <Download className="w-4 h-4 shrink-0" />
            Install The T App
          </span>
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#111216]/15">
            {isIOS ? 'iPhone' : 'App'}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className={`min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#E8C96D] bg-[#1A1D24] hover:bg-[#232730] border border-[#C9A44C]/35 rounded-lg transition-colors touch-manipulation whitespace-nowrap ${className}`}
        >
          <Smartphone className="w-3.5 h-3.5 text-[#D4AF37]" />
          Install App
        </button>
      )}

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setGuideOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div
            className="w-full sm:max-w-sm bg-[#14161B] border border-[#C9A44C]/40 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden w-10 h-1.5 bg-[#3A3C45] rounded-full mx-auto mt-3" />

            <div className="px-5 pt-4 pb-3 border-b border-[#C9A44C]/20 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/pwa-192x192.png"
                  alt="The T app icon"
                  className="w-11 h-11 rounded-xl border border-[#C9A44C]/40 shrink-0"
                />
                <div className="min-w-0">
                  <h2
                    id="pwa-install-title"
                    className="font-display text-base font-bold text-[#E8C96D] truncate"
                  >
                    Install The T
                  </h2>
                  <p className="text-xs text-[#A8A399]">Full-screen app with offline history</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install instructions"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-[#A8A399] hover:bg-[#1E2128] hover:text-[#F3EFE6] touch-manipulation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs text-[#D6D0C4] leading-relaxed">
              {isIOS ? (
                <>
                  <p className="text-[#F3EFE6] font-medium">
                    Add <span className="text-[#E8C96D]">The T</span> to your Home Screen in Safari:
                  </p>
                  <ol className="space-y-2.5">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#D4AF37]/20 border border-[#C9A44C]/40 text-[#E8C96D] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <span className="flex-1">
                        Tap the{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-[#F3EFE6]">
                          <Share className="w-3.5 h-3.5 text-[#E8C96D]" />
                          Share
                        </span>{' '}
                        button in Safari&apos;s toolbar.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#D4AF37]/20 border border-[#C9A44C]/40 text-[#E8C96D] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span className="flex-1">
                        Scroll down and choose{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-[#F3EFE6]">
                          <PlusSquare className="w-3.5 h-3.5 text-[#E8C96D]" />
                          Add to Home Screen
                        </span>
                        .
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#D4AF37]/20 border border-[#C9A44C]/40 text-[#E8C96D] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span className="flex-1">
                        Tap <strong className="text-[#F3EFE6]">Add</strong> in the top-right corner to launch it with the Gold <strong className="text-[#E8C96D]">T</strong> icon.
                      </span>
                    </li>
                  </ol>
                </>
              ) : (
                <>
                  <p className="text-[#F3EFE6] font-medium">
                    Install <span className="text-[#E8C96D]">The T</span> directly from your browser:
                  </p>
                  <ul className="space-y-2 text-[#C8C2B6]">
                    <li>
                      <strong className="text-[#F3EFE6]">Android Chrome / Edge:</strong> Open the browser menu (⋮) and tap <strong className="text-[#F3EFE6]">Install app</strong> or <strong className="text-[#F3EFE6]">Add to Home screen</strong>.
                    </li>
                    <li>
                      <strong className="text-[#F3EFE6]">Desktop Chrome / Edge:</strong> Click the install icon in the right side of the address bar.
                    </li>
                    <li>
                      <strong className="text-[#F3EFE6]">iPhone / iPad Safari:</strong> Tap <strong className="text-[#F3EFE6]">Share → Add to Home Screen</strong>.
                    </li>
                  </ul>
                </>
              )}

              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="mt-2 w-full min-h-[44px] bg-[#1F222A] hover:bg-[#282C36] border border-[#C9A44C]/35 text-[#F3EFE6] text-sm font-semibold rounded-xl transition-colors touch-manipulation"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

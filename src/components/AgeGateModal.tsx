import React, { useState } from 'react';
import { ShieldAlert, ArrowRight } from 'lucide-react';

const AGE_KEY = 'the_t_messenger_age_verified_18';

export function isAgeVerified(): boolean {
  try {
    return localStorage.getItem(AGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveAgeVerified(): void {
  try {
    localStorage.setItem(AGE_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

interface AgeGateModalProps {
  onConfirm: () => void;
}

export const AgeGateModal: React.FC<AgeGateModalProps> = ({ onConfirm }) => {
  const [declined, setDeclined] = useState(false);

  return (
    <div
      className="min-h-[100dvh] w-full bg-[#0E0F12] flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="18+ Age Verification"
    >
      <div className="w-full max-w-md bg-[#14161B] border border-[#C9A44C]/40 rounded-xl p-6 sm:p-8 shadow-2xl text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#1C1A13] border border-[#D4AF37]/50 flex items-center justify-center text-[#E8C96D] mb-4">
          <span className="font-display text-xl font-bold tracking-tight">18+</span>
        </div>

        <h1 className="font-display text-2xl font-bold tracking-tight text-[#E8C96D]">
          The T Messenger
        </h1>

        {!declined ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A44C] mt-2">
              Adults Only · Age Verification
            </p>
            <p className="text-sm text-[#D6D0C4] mt-4 leading-relaxed">
              This messenger, photo gallery, YouTube watch lounge, and profile linking space are
              intended exclusively for adults who are <strong className="text-[#F3EFE6]">18 years of age or older</strong>.
            </p>
            <p className="text-xs text-[#8C867A] mt-3 leading-relaxed">
              By entering, you confirm that you are at least 18 years old and agree to interact
              respectfully with other adults in the community.
            </p>

            <div className="mt-6 flex flex-col sm:flex-row items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDeclined(true)}
                className="w-full sm:w-auto sm:flex-1 h-10 px-4 text-xs font-medium text-[#A8A399] hover:text-[#F3EFE6] bg-[#0E0F12] hover:bg-[#1E2128] border border-[#2C2D33] rounded-lg transition-colors whitespace-nowrap"
              >
                No, I am under 18
              </button>
              <button
                type="button"
                onClick={() => {
                  saveAgeVerified();
                  onConfirm();
                }}
                className="w-full sm:w-auto sm:flex-1 h-10 px-4 inline-flex items-center justify-center gap-1.5 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                Yes, I am 18+
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="rounded-lg bg-rose-950/35 border border-rose-500/35 p-4 text-left flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-100 leading-relaxed">
                Access is restricted to adults aged 18 and older. Please close this tab if you do
                not meet the minimum age requirement.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDeclined(false)}
              className="text-xs font-medium text-[#E0BE5D] hover:text-[#F0D685] hover:underline"
            >
              Go back to verification
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

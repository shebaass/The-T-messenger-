import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { BUILT_IN_EMOTICONS } from '../emoticons';
import type { CustomEmoticon } from '../types';

interface EmoticonPickerProps {
  customEmoticons: CustomEmoticon[];
  onInsert: (code: string) => void;
  onOpenStudio: () => void;
}

export const EmoticonPicker: React.FC<EmoticonPickerProps> = ({
  customEmoticons,
  onInsert,
  onOpenStudio,
}) => {
  const [tab, setTab] = useState<'classic' | 'custom'>('classic');

  return (
    <div className="w-72 bg-[#14161B] border border-[#C9A44C]/35 rounded-xl shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#C9A44C]/18 bg-[#0E0F12]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('classic')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'classic'
                ? 'bg-[#1F222A] text-[#E8C96D] border border-[#C9A44C]/30'
                : 'text-[#A8A399] hover:text-[#F3EFE6]'
            }`}
          >
            Classic
          </button>
          <button
            type="button"
            onClick={() => setTab('custom')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'custom'
                ? 'bg-[#1F222A] text-[#E8C96D] border border-[#C9A44C]/30'
                : 'text-[#A8A399] hover:text-[#F3EFE6]'
            }`}
          >
            Custom ({customEmoticons.length})
          </button>
        </div>
        <button
          type="button"
          onClick={onOpenStudio}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#E0BE5D] hover:text-[#F0D685] whitespace-nowrap"
        >
          <Plus className="w-3 h-3" />
          New
        </button>
      </div>

      <div className="p-2.5 max-h-56 overflow-y-auto messenger-scroll">
            {tab === 'classic' ? (
          <div className="space-y-2">
            <div className="grid grid-cols-4 gap-1.5">
              {BUILT_IN_EMOTICONS.map((em) => (
                <button
                  key={em.code}
                  type="button"
                  onClick={() => onInsert(em.code)}
                  title={`${em.label} (${em.code})`}
                  className="flex flex-col items-center justify-center gap-1 p-2 rounded-lg hover:bg-[#1E2128] transition-colors"
                >
                  {em.render(24)}
                  <span className="text-[10px] font-mono text-[#A8A399] truncate max-w-full">
                    {em.code}
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[10px] text-center text-[#7E7970] px-1">
              Includes animated nightlife icons. Upload custom GIFs under Custom.
            </p>
          </div>
        ) : customEmoticons.length === 0 ? (
          <div className="py-6 px-3 text-center">
            <p className="text-xs text-[#A8A399]">No custom emoticons or GIFs yet.</p>
            <p className="text-[10.5px] text-[#7E7970] mt-1">Upload animated GIFs up to 450 KB.</p>
            <button
              type="button"
              onClick={onOpenStudio}
              className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-xs font-semibold rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Custom GIF / Icon
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-1.5">
            {customEmoticons.map((ce) => (
              <button
                key={ce.id}
                type="button"
                onClick={() => onInsert(`:${ce.code}:`)}
                title={`${ce.label} (:${ce.code}:)`}
                className="flex flex-col items-center justify-center gap-1 p-2 rounded-lg hover:bg-[#1E2128] transition-colors"
              >
                <img
                  src={ce.dataUrl}
                  alt={`:${ce.code}:`}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 object-contain"
                />
                <span className="text-[10px] font-mono text-[#A8A399] truncate max-w-full">
                  :{ce.code}:
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

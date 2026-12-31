import React, { useState } from 'react';
import { X } from 'lucide-react';

interface CreateRoomModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: { name: string; category: string; topic: string; voicePreferred: boolean }) => void;
}

const CATEGORIES = ['Lounge', 'Culture', 'Tech', 'Gaming', 'Voice', 'Community'];

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({ open, onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Lounge');
  const [topic, setTopic] = useState('');
  const [voicePreferred, setVoicePreferred] = useState(false);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) return;
    onCreate({
      name: cleaned.slice(0, 40),
      category,
      topic: topic.trim().slice(0, 120),
      voicePreferred,
    });
    setName('');
    setTopic('');
    setVoicePreferred(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create Chat Room"
    >
      <div className="w-full max-w-md bg-[#14161B] border border-[#C9A44C]/35 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#C9A44C]/20">
          <h2 className="font-display text-base font-semibold text-[#E8C96D]">Create Chat Room</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[#A8A399] hover:bg-[#1E2128] hover:text-[#F3EFE6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label htmlFor="room-name" className="block text-xs font-medium text-[#D6D0C4] mb-1.5">
              Room name
            </label>
            <input
              id="room-name"
              type="text"
              autoFocus
              required
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Weekend Watch Party"
              className="w-full h-10 px-3 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="room-category" className="block text-xs font-medium text-[#D6D0C4] mb-1.5">
              Category
            </label>
            <select
              id="room-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-10 px-2.5 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] focus:border-[#D4AF37] focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-[#14161B] text-[#F3EFE6]">
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="room-topic" className="block text-xs font-medium text-[#D6D0C4] mb-1.5">
              Topic (optional)
            </label>
            <input
              id="room-topic"
              type="text"
              maxLength={120}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="What is this room about?"
              className="w-full h-10 px-3 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[#D6D0C4] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={voicePreferred}
              onChange={(e) => setVoicePreferred(e.target.checked)}
              className="rounded border-[#3A3C45] accent-[#D4AF37]"
            />
            Mark as voice chat room
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-xs font-medium text-[#A8A399] hover:text-[#F3EFE6] hover:bg-[#1E2128] rounded-lg whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-xs font-semibold rounded-lg whitespace-nowrap"
            >
              Create Room
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

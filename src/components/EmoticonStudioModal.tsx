import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, Paintbrush, Trash2, Eraser, RotateCcw } from 'lucide-react';
import type { CustomEmoticon } from '../types';

interface EmoticonStudioModalProps {
  open: boolean;
  customEmoticons: CustomEmoticon[];
  onClose: () => void;
  onCreate: (payload: { code: string; label: string; dataUrl: string }) => void;
  onDelete: (id: string) => void;
}

const BRUSH_COLORS = [
  '#D4AF37',
  '#F3EFE6',
  '#111216',
  '#F87171',
  '#34D399',
  '#60A5FA',
  '#F5B971',
  '#C4B5FD',
];

export const EmoticonStudioModal: React.FC<EmoticonStudioModalProps> = ({
  open,
  customEmoticons,
  onClose,
  onCreate,
  onDelete,
}) => {
  const [mode, setMode] = useState<'upload' | 'draw'>('upload');
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [brushColor, setBrushColor] = useState('#D4AF37');
  const [brushSize, setBrushSize] = useState(6);
  const [eraser, setEraser] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && mode === 'draw' && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx && !previewUrl) {
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
    }
  }, [open, mode, previewUrl]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|gif|webp)$/i.test(file.type)) {
      setError('Use a PNG, JPG, GIF, or WebP image.');
      return;
    }

    if (file.type === 'image/gif' && file.size <= 450 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        setPreviewUrl(String(reader.result));
        setError(null);
      };
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 96;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const scale = Math.min(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        setPreviewUrl(canvas.toDataURL('image/png'));
        setError(null);
      };
      img.onerror = () => setError('Could not load that image.');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize;
    ctx.globalCompositeOperation = eraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = brushColor;
    ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
    ctx.stroke();
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (canvasRef.current) {
      setPreviewUrl(canvasRef.current.toDataURL('image/png'));
    }
  };

  const clearCanvas = () => {
    if (!canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    setPreviewUrl(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = code
      .trim()
      .toLowerCase()
      .replace(/:/g, '')
      .replace(/[^a-z0-9_]/g, '');

    if (cleanedCode.length < 2) {
      setError('Shortcode must be at least 2 letters, numbers, or underscores.');
      return;
    }

    const finalDataUrl =
      mode === 'draw' && canvasRef.current
        ? canvasRef.current.toDataURL('image/png')
        : previewUrl;

    if (!finalDataUrl) {
      setError(mode === 'draw' ? 'Draw something on the canvas first.' : 'Upload an image first.');
      return;
    }

    onCreate({
      code: cleanedCode,
      label: label.trim() || cleanedCode,
      dataUrl: finalDataUrl,
    });

    setCode('');
    setLabel('');
    setPreviewUrl(null);
    setError(null);
    if (mode === 'draw') clearCanvas();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Custom Emoticons Studio"
    >
      <div className="w-full max-w-2xl max-h-[90vh] bg-[#14161B] border border-[#C9A44C]/35 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#C9A44C]/20">
          <div>
            <h2 className="font-display text-base font-semibold text-[#E8C96D]">
              Custom Emoticons
            </h2>
            <p className="text-xs text-[#A8A399] mt-0.5">
              Upload an image or sketch a sticker. Shared live with everyone in the room.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[#A8A399] hover:bg-[#1E2128] hover:text-[#F3EFE6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto messenger-scroll p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex items-center gap-1 p-1 bg-[#0E0F12] border border-[#26282F] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('upload');
                  setError(null);
                }}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 h-8 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'upload'
                    ? 'bg-[#1F222A] text-[#E8C96D] border border-[#C9A44C]/30'
                    : 'text-[#A8A399] hover:text-[#F3EFE6]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Image
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('draw');
                  setError(null);
                }}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 h-8 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'draw'
                    ? 'bg-[#1F222A] text-[#E8C96D] border border-[#C9A44C]/30'
                    : 'text-[#A8A399] hover:text-[#F3EFE6]'
                }`}
              >
                <Paintbrush className="w-3.5 h-3.5" />
                Draw Sticker
              </button>
            </div>

            {mode === 'upload' ? (
              <div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-36 border border-dashed border-[#C9A44C]/35 hover:border-[#D4AF37] rounded-lg bg-[#0E0F12] flex flex-col items-center justify-center gap-2 transition-colors"
                >
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="Preview"
                      className="w-20 h-20 object-contain rounded"
                    />
                  ) : (
                    <Upload className="w-5 h-5 text-[#C9A44C]" />
                  )}
                  <span className="text-xs font-medium text-[#D6D0C4]">
                    {previewUrl ? 'Click to replace image' : 'Choose PNG, JPG, GIF, or WebP'}
                  </span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-center bg-[repeating-conic-gradient(#1a1d24_0%_25%,#12141a_0%_50%)_50%/16px_16px] border border-[#C9A44C]/30 rounded-lg p-2">
                  <canvas
                    ref={canvasRef}
                    width={96}
                    height={96}
                    onPointerDown={startDraw}
                    onPointerMove={moveDraw}
                    onPointerUp={endDraw}
                    onPointerCancel={endDraw}
                    className="w-32 h-32 touch-none cursor-crosshair bg-transparent"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {BRUSH_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setBrushColor(c);
                          setEraser(false);
                        }}
                        aria-label={`Color ${c}`}
                        className={`w-5 h-5 rounded-full border border-[#3A3C45] ${
                          brushColor === c && !eraser ? 'ring-2 ring-[#D4AF37] ring-offset-1 ring-offset-[#14161B]' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEraser((v) => !v)}
                      title="Eraser"
                      className={`p-1.5 rounded-md border text-xs ${
                        eraser
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#E8C96D]'
                          : 'border-[#2C2D33] text-[#A8A399] hover:bg-[#1E2128]'
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={clearCanvas}
                      title="Clear canvas"
                      className="p-1.5 rounded-md border border-[#2C2D33] text-[#A8A399] hover:bg-[#1E2128]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-[#A8A399]">
                  <span>Brush</span>
                  <input
                    type="range"
                    min={2}
                    max={14}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="flex-1 accent-[#D4AF37]"
                  />
                  <span className="font-mono-tabular w-6 text-right text-[#D6D0C4]">{brushSize}px</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="em-code" className="block text-xs font-medium text-[#D6D0C4] mb-1">
                  Shortcode
                </label>
                <input
                  id="em-code"
                  type="text"
                  maxLength={24}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="partyhat"
                  className="w-full h-9 px-2.5 text-sm font-mono bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="em-label" className="block text-xs font-medium text-[#D6D0C4] mb-1">
                  Label
                </label>
                <input
                  id="em-label"
                  type="text"
                  maxLength={32}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Party Hat"
                  className="w-full h-9 px-2.5 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              className="w-full h-9 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              Save Emoticon
            </button>
          </form>

          <div className="border-t md:border-t-0 md:border-l border-[#C9A44C]/18 pt-5 md:pt-0 md:pl-6 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-[#D6D0C4]">
                Saved Custom Emoticons
              </h3>
              <span className="text-xs text-[#A8A399] tabular-nums">
                {customEmoticons.length}
              </span>
            </div>

            {customEmoticons.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 border border-dashed border-[#2C2D33] rounded-lg bg-[#0E0F12]">
                <p className="text-xs font-medium text-[#D6D0C4]">No custom emoticons yet</p>
                <p className="text-xs text-[#8C867A] mt-1">
                  Create one on the left, then type <span className="font-mono text-[#E0BE5D]">:shortcode:</span> in any chat room.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-72 overflow-y-auto messenger-scroll pr-1">
                {customEmoticons.map((ce) => (
                  <div
                    key={ce.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[#26282F] bg-[#0E0F12]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={ce.dataUrl}
                        alt={`:${ce.code}:`}
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 object-contain rounded shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F3EFE6] truncate">{ce.label}</div>
                        <div className="text-[11px] font-mono text-[#A8A399] truncate">
                          :{ce.code}: · by {ce.createdByName}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDelete(ce.id)}
                      aria-label={`Delete ${ce.code}`}
                      className="p-1.5 rounded text-[#8C867A] hover:text-rose-400 hover:bg-rose-500/10 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

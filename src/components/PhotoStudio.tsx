import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Download,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  Menu,
  Paintbrush,
  RotateCcw,
  RotateCw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { GALLERY_ALBUMS, type GalleryPhoto } from '../types';

type FrameStyle = 'none' | 'gold-hairline' | 'gold-double' | 'obsidian-matte';
type TextPosition = 'bottom' | 'center' | 'top';

interface Adjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  sepia: number;
  vignette: number;
  blur: number;
  rotate: number;
  flipX: boolean;
  flipY: boolean;
  frame: FrameStyle;
  preset: string;
}

interface BrushStroke {
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>;
}

const DEFAULT_ADJ: Adjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  sepia: 0,
  vignette: 0,
  blur: 0,
  rotate: 0,
  flipX: false,
  flipY: false,
  frame: 'none',
  preset: 'Original',
};

const STUDIO_PRESETS: Array<{ name: string; patch: Partial<Adjustments> }> = [
  {
    name: 'Original',
    patch: { brightness: 100, contrast: 100, saturation: 100, sepia: 0, vignette: 0, blur: 0 },
  },
  {
    name: 'Obsidian Gold',
    patch: { brightness: 94, contrast: 122, saturation: 82, sepia: 28, vignette: 48, blur: 0, frame: 'gold-hairline' },
  },
  {
    name: 'Noir',
    patch: { brightness: 96, contrast: 132, saturation: 0, sepia: 0, vignette: 35, blur: 0 },
  },
  {
    name: 'Champagne',
    patch: { brightness: 106, contrast: 108, saturation: 88, sepia: 32, vignette: 20, blur: 0 },
  },
  {
    name: 'Vintage 90s',
    patch: { brightness: 98, contrast: 92, saturation: 78, sepia: 24, vignette: 40, blur: 0 },
  },
  {
    name: 'Warm Glow',
    patch: { brightness: 110, contrast: 112, saturation: 128, sepia: 14, vignette: 18, blur: 0 },
  },
];

const BRUSH_SWATCHES = ['#D4AF37', '#F3EFE6', '#111216', '#FDA4AF', '#7DD3C8', '#93C5FD'];

interface PhotoStudioProps {
  initialPhoto: GalleryPhoto | null;
  galleryPhotos: GalleryPhoto[];
  activeChannelLabel: string;
  onOpenMenu: () => void;
  onSaveToGallery: (payload: { blob: Blob; title: string; caption: string; album: string }) => Promise<void>;
  onPostToChat: (payload: { blob: Blob; title: string }) => Promise<void>;
  onOpenGallery: () => void;
}

export const PhotoStudio: React.FC<PhotoStudioProps> = ({
  initialPhoto,
  galleryPhotos,
  activeChannelLabel,
  onOpenMenu,
  onSaveToGallery,
  onPostToChat,
  onOpenGallery,
}) => {
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [adj, setAdj] = useState<Adjustments>(DEFAULT_ADJ);
  const [toolTab, setToolTab] = useState<'adjust' | 'frame' | 'markup'>('adjust');

  // Text stamp state
  const [stampText, setStampText] = useState('');
  const [stampColor, setStampColor] = useState('#E8C96D');
  const [stampPos, setStampPos] = useState<TextPosition>('bottom');

  // Freehand brush state
  const [drawEnabled, setDrawEnabled] = useState(false);
  const [brushColor, setBrushColor] = useState('#D4AF37');
  const [brushSize, setBrushSize] = useState(5);
  const [strokes, setStrokes] = useState<BrushStroke[]>([]);
  const drawingRef = useRef(false);

  // Camera capture modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Publish modal state
  const [publishOpen, setPublishOpen] = useState(false);
  const [pubTitle, setPubTitle] = useState('');
  const [pubCaption, setPubCaption] = useState('');
  const [pubAlbum, setPubAlbum] = useState<string>('Edited');
  const [busy, setBusy] = useState(false);

  // Gallery picker inside Studio
  const [pickerOpen, setPickerOpen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadImageUrl = useCallback((url: string, suggestedTitle?: string) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setSourceImg(img);
      setStrokes([]);
      setAdj(DEFAULT_ADJ);
      if (suggestedTitle) setPubTitle(suggestedTitle);
    };
    img.src = url;
  }, []);

  useEffect(() => {
    if (initialPhoto) {
      loadImageUrl(initialPhoto.url, `${initialPhoto.title} (Edit)`);
    }
  }, [initialPhoto, loadImageUrl]);

  // Draw the composed studio image onto the preview canvas
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const baseW = sourceImg ? sourceImg.naturalWidth : 960;
    const baseH = sourceImg ? sourceImg.naturalHeight : 640;
    const maxDim = 1080;
    const scale = Math.min(1, maxDim / Math.max(baseW, baseH));
    const drawW = Math.round(baseW * scale);
    const drawH = Math.round(baseH * scale);

    const rotated = Math.abs(adj.rotate) % 180 === 90;
    const contentW = rotated ? drawH : drawW;
    const contentH = rotated ? drawW : drawH;

    const pad =
      adj.frame === 'obsidian-matte'
        ? Math.round(Math.min(contentW, contentH) * 0.06)
        : adj.frame === 'gold-double'
          ? 24
          : adj.frame === 'gold-hairline'
            ? 14
            : 0;
    const bottomExtra = adj.frame === 'obsidian-matte' ? Math.round(pad * 1.6) : pad;

    canvas.width = contentW + pad * 2;
    canvas.height = contentH + pad + bottomExtra;

    // Frame backdrop
    ctx.fillStyle = '#0D0E12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Clip to image area
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, contentW, contentH);
    ctx.clip();

    if (sourceImg) {
      ctx.filter = `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturation}%) sepia(${adj.sepia}%) blur(${adj.blur}px)`;
      ctx.translate(pad + contentW / 2, pad + contentH / 2);
      ctx.rotate((adj.rotate * Math.PI) / 180);
      ctx.scale(adj.flipX ? -1 : 1, adj.flipY ? -1 : 1);
      ctx.drawImage(sourceImg, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.filter = 'none';
    } else {
      // Blank Obsidian & Gold Studio canvas
      const grad = ctx.createRadialGradient(
        canvas.width / 2,
        canvas.height / 2,
        40,
        canvas.width / 2,
        canvas.height / 2,
        Math.max(contentW, contentH) * 0.65
      );
      grad.addColorStop(0, '#1D1F26');
      grad.addColorStop(1, '#0E0F12');
      ctx.fillStyle = grad;
      ctx.fillRect(pad, pad, contentW, contentH);
    }

    // Vignette
    if (adj.vignette > 0) {
      const vg = ctx.createRadialGradient(
        pad + contentW / 2,
        pad + contentH / 2,
        Math.min(contentW, contentH) * 0.25,
        pad + contentW / 2,
        pad + contentH / 2,
        Math.max(contentW, contentH) * 0.65
      );
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(8,9,12,${adj.vignette / 100})`);
      ctx.fillStyle = vg;
      ctx.fillRect(pad, pad, contentW, contentH);
    }

    // Freehand brush strokes (normalized 0..1 coordinates)
    for (const stroke of strokes) {
      if (stroke.points.length === 0) continue;
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size * (contentW / 600);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      stroke.points.forEach((pt, idx) => {
        const x = pad + pt.x * contentW;
        const y = pad + pt.y * contentH;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      if (stroke.points.length === 1) {
        const x = pad + stroke.points[0].x * contentW;
        const y = pad + stroke.points[0].y * contentH;
        ctx.lineTo(x + 0.5, y + 0.5);
      }
      ctx.stroke();
    }

    // Text stamp overlay
    if (stampText.trim()) {
      const fontSize = Math.max(20, Math.round(contentW * 0.052));
      ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      const y =
        stampPos === 'top'
          ? pad + fontSize * 1.15
          : stampPos === 'center'
            ? pad + contentH / 2
            : pad + contentH - fontSize * 1.05;
      ctx.fillText(stampText.trim(), pad + contentW / 2 + 2, y + 2);
      ctx.fillStyle = stampColor;
      ctx.fillText(stampText.trim(), pad + contentW / 2, y);
    }

    ctx.restore();

    // Brushed gold frame trims
    if (adj.frame === 'gold-hairline') {
      ctx.strokeStyle = '#C9A44C';
      ctx.lineWidth = 3;
      ctx.strokeRect(pad - 1.5, pad - 1.5, contentW + 3, contentH + 3);
    } else if (adj.frame === 'gold-double') {
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 3;
      ctx.strokeRect(pad - 2, pad - 2, contentW + 4, contentH + 4);
      ctx.strokeStyle = 'rgba(212,175,55,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
    } else if (adj.frame === 'obsidian-matte') {
      ctx.strokeStyle = 'rgba(201,164,76,0.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, contentW, contentH);
      ctx.strokeStyle = 'rgba(201,164,76,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
    }
  }, [sourceImg, adj, strokes, stampText, stampColor, stampPos]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) return;
    const reader = new FileReader();
    reader.onload = () => {
      loadImageUrl(
        String(reader.result),
        file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 60)
      );
    };
    reader.readAsDataURL(file);
  };

  // Pointer drawing handlers
  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawEnabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getNormalizedPoint(e);
    setStrokes((prev) => [...prev, { color: brushColor, size: brushSize, points: [pt] }]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawEnabled || !drawingRef.current) return;
    const pt = getNormalizedPoint(e);
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const copy = [...prev];
      const last = copy[copy.length - 1];
      copy[copy.length - 1] = { ...last, points: [...last.points, pt] };
      return copy;
    });
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const exportBlob = (format: 'image/jpeg' | 'image/png' = 'image/jpeg'): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Failed to export image'));
        },
        format,
        0.92
      );
    });
  };

  const handleDownload = async () => {
    const blob = await exportBlob('image/png');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(pubTitle || 'the-t-studio').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Webcam capture
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setCameraOpen(false);
    setCameraError(null);
  }, []);

  const openCamera = async () => {
    setCameraError(null);
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch {
      setCameraError('Could not access camera. Check browser permissions or upload a photo instead.');
    }
  };

  const snapCamera = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const temp = document.createElement('canvas');
    temp.width = video.videoWidth || 640;
    temp.height = video.videoHeight || 480;
    const ctx = temp.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, temp.width, temp.height);
    loadImageUrl(temp.toDataURL('image/png'), 'Studio Snapshot');
    stopCamera();
  };

  useEffect(() => () => stopCamera(), [stopCamera]);

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-[#0E0F12] overflow-hidden">
      {/* Studio Top Bar */}
      <header className="min-h-[56px] pt-[env(safe-area-inset-top)] px-3 sm:px-4 border-b border-[#C9A44C]/22 bg-[#14161B] flex items-center justify-between gap-3 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open sidebar"
            className="min-w-[44px] min-h-[44px] -ml-1.5 inline-flex items-center justify-center rounded-lg text-[#E8C96D] hover:bg-[#1E2128] lg:hidden shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-[#E8C96D] truncate flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#D4AF37] shrink-0" />
              Photo Studio
            </h2>
            <p className="text-xs text-[#A8A399] truncate">
              Filter, frame, sketch, and publish directly to the gallery or chat
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenGallery}
            className="h-8 px-2.5 text-xs font-medium text-[#D6D0C4] hover:bg-[#1E2128] rounded-lg hidden sm:inline-flex items-center whitespace-nowrap"
          >
            Gallery
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title="Download edited image"
            className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#D6D0C4] bg-[#1A1D24] hover:bg-[#232730] border border-[#2C2D33] rounded-lg whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Download</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const blob = await exportBlob('image/jpeg');
                await onPostToChat({ blob, title: pubTitle || 'Studio Photo' });
              } finally {
                setBusy(false);
              }
            }}
            className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#E8C96D] bg-[#1A1D24] hover:bg-[#232730] border border-[#C9A44C]/35 rounded-lg whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Post to Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setPublishOpen(true)}
            className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#111216] bg-[#D4AF37] hover:bg-[#E0BE5D] rounded-lg whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Save to Gallery
          </button>
        </div>
      </header>

      {/* Studio Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Canvas Stage */}
        <div className="flex-1 min-w-0 flex flex-col bg-[#090A0D] overflow-hidden">
          {/* Source Bar */}
          <div className="px-4 py-2.5 border-b border-[#C9A44C]/15 bg-[#111318] flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-7 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#E8C96D] bg-[#1A1D24] hover:bg-[#232730] border border-[#C9A44C]/30 rounded-md whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Photo
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => {
                  handleFileUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={openCamera}
                className="h-7 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#D6D0C4] bg-[#1A1D24] hover:bg-[#232730] border border-[#2C2D33] rounded-md whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" />
                Camera
              </button>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="h-7 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#D6D0C4] bg-[#1A1D24] hover:bg-[#232730] border border-[#2C2D33] rounded-md whitespace-nowrap"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                From Gallery
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                disabled={strokes.length === 0}
                title="Undo stroke"
                className="h-7 px-2 inline-flex items-center gap-1 text-xs text-[#A8A399] hover:text-[#F3EFE6] disabled:opacity-40 rounded-md hover:bg-[#1E2128]"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdj(DEFAULT_ADJ);
                  setStrokes([]);
                  setStampText('');
                }}
                className="h-7 px-2.5 text-xs text-[#A8A399] hover:text-[#E8C96D] rounded-md hover:bg-[#1E2128] whitespace-nowrap"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Live Canvas Viewport */}
          <div className="flex-1 overflow-auto flex items-center justify-center p-4 sm:p-6">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`max-w-full max-h-[68vh] object-contain rounded shadow-2xl border border-[#C9A44C]/22 ${
                drawEnabled ? 'cursor-crosshair touch-none' : 'cursor-default'
              }`}
            />
          </div>
        </div>

        {/* Studio Controls Sidebar */}
        <aside className="w-full lg:w-[300px] shrink-0 bg-[#14161B] border-t lg:border-t-0 lg:border-l border-[#C9A44C]/22 flex flex-col max-h-[42vh] lg:max-h-none">
          <div className="p-3 border-b border-[#C9A44C]/18 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-[#0E0F12] border border-[#25272E] rounded-lg">
              {([
                { id: 'adjust', label: 'Adjust' },
                { id: 'frame', label: 'Frame' },
                { id: 'markup', label: 'Markup' },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setToolTab(t.id);
                    setDrawEnabled(t.id === 'markup');
                  }}
                  className={`flex-1 h-7 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    toolTab === t.id
                      ? 'bg-[#1F222A] text-[#E8C96D] border border-[#C9A44C]/30'
                      : 'text-[#A8A399] hover:text-[#F3EFE6]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto messenger-scroll p-4 space-y-5">
            {toolTab === 'adjust' && (
              <>
                <div>
                  <div className="text-xs font-semibold text-[#D6D0C4] mb-2">Studio Presets</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {STUDIO_PRESETS.map((preset) => {
                      const active = adj.preset === preset.name;
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() =>
                            setAdj((prev) => ({ ...prev, ...preset.patch, preset: preset.name }))
                          }
                          className={`h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors text-left truncate ${
                            active
                              ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8C96D]'
                              : 'bg-[#0E0F12] border-[#26282F] text-[#C8C2B6] hover:border-[#C9A44C]/40'
                          }`}
                        >
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  {([
                    { key: 'brightness', label: 'Brightness', min: 50, max: 150, unit: '%' },
                    { key: 'contrast', label: 'Contrast', min: 50, max: 150, unit: '%' },
                    { key: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%' },
                    { key: 'sepia', label: 'Warmth', min: 0, max: 100, unit: '%' },
                    { key: 'vignette', label: 'Vignette', min: 0, max: 80, unit: '%' },
                    { key: 'blur', label: 'Soft Blur', min: 0, max: 8, unit: 'px' },
                  ] as const).map((s) => (
                    <div key={s.key}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-[#D6D0C4]">{s.label}</span>
                        <span className="font-mono-tabular text-[#A8A399]">
                          {adj[s.key]}
                          {s.unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={s.min}
                        max={s.max}
                        value={adj[s.key]}
                        onChange={(e) =>
                          setAdj((prev) => ({ ...prev, [s.key]: Number(e.target.value), preset: 'Custom' }))
                        }
                        className="w-full accent-[#D4AF37]"
                      />
                    </div>
                  ))}
                </div>
              </>
            )}

            {toolTab === 'frame' && (
              <>
                <div>
                  <div className="text-xs font-semibold text-[#D6D0C4] mb-2">Transform</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAdj((p) => ({ ...p, rotate: (p.rotate - 90) % 360 }))}
                      title="Rotate left"
                      className="h-9 flex items-center justify-center bg-[#0E0F12] border border-[#2C2D33] hover:border-[#D4AF37] rounded-lg text-[#D6D0C4]"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdj((p) => ({ ...p, rotate: (p.rotate + 90) % 360 }))}
                      title="Rotate right"
                      className="h-9 flex items-center justify-center bg-[#0E0F12] border border-[#2C2D33] hover:border-[#D4AF37] rounded-lg text-[#D6D0C4]"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdj((p) => ({ ...p, flipX: !p.flipX }))}
                      title="Flip horizontal"
                      className={`h-9 flex items-center justify-center border rounded-lg ${
                        adj.flipX
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8C96D]'
                          : 'bg-[#0E0F12] border-[#2C2D33] text-[#D6D0C4] hover:border-[#D4AF37]'
                      }`}
                    >
                      <FlipHorizontal2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdj((p) => ({ ...p, flipY: !p.flipY }))}
                      title="Flip vertical"
                      className={`h-9 flex items-center justify-center border rounded-lg ${
                        adj.flipY
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8C96D]'
                          : 'bg-[#0E0F12] border-[#2C2D33] text-[#D6D0C4] hover:border-[#D4AF37]'
                      }`}
                    >
                      <FlipVertical2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#D6D0C4] mb-2">Border & Gold Trim</div>
                  <div className="space-y-1.5">
                    {([
                      { id: 'none', label: 'No Frame' },
                      { id: 'gold-hairline', label: 'Hairline Gold' },
                      { id: 'gold-double', label: 'Double Gold Trim' },
                      { id: 'obsidian-matte', label: 'Obsidian Matte Gallery' },
                    ] as const).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setAdj((p) => ({ ...p, frame: f.id }))}
                        className={`w-full h-9 px-3 text-xs font-medium rounded-lg border text-left transition-colors ${
                          adj.frame === f.id
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8C96D]'
                            : 'bg-[#0E0F12] border-[#26282F] text-[#C8C2B6] hover:border-[#C9A44C]/40'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {toolTab === 'markup' && (
              <>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#D6D0C4] inline-flex items-center gap-1.5">
                      <Paintbrush className="w-3.5 h-3.5 text-[#D4AF37]" />
                      Freehand Brush
                    </span>
                    <button
                      type="button"
                      onClick={() => setDrawEnabled((v) => !v)}
                      className={`text-xs font-medium px-2.5 py-1 rounded-md border ${
                        drawEnabled
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8C96D]'
                          : 'bg-[#0E0F12] border-[#2C2D33] text-[#A8A399]'
                      }`}
                    >
                      {drawEnabled ? 'Active' : 'Paused'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {BRUSH_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setBrushColor(c)}
                        className={`w-6 h-6 rounded-full border border-[#3A3C45] ${
                          brushColor === c ? 'ring-2 ring-[#D4AF37] ring-offset-1 ring-offset-[#14161B]' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-[#A8A399]">Brush size</span>
                      <span className="font-mono-tabular text-[#D6D0C4]">{brushSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={20}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-full accent-[#D4AF37]"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-[#C9A44C]/18 space-y-3">
                  <div className="text-xs font-semibold text-[#D6D0C4] inline-flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-[#D4AF37]" />
                    Text Stamp
                  </div>
                  <input
                    type="text"
                    maxLength={60}
                    value={stampText}
                    onChange={(e) => setStampText(e.target.value)}
                    placeholder="Add watermark or caption..."
                    className="w-full h-9 px-2.5 text-xs bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] focus:border-[#D4AF37] focus:outline-none"
                  />
                  <div className="flex items-center gap-1.5">
                    {(['top', 'center', 'bottom'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setStampPos(pos)}
                        className={`flex-1 h-7 text-xs font-medium capitalize rounded-md border ${
                          stampPos === pos
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8C96D]'
                            : 'bg-[#0E0F12] border-[#26282F] text-[#A8A399]'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {BRUSH_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setStampColor(c)}
                        className={`w-5 h-5 rounded-full border border-[#3A3C45] ${
                          stampColor === c ? 'ring-2 ring-[#D4AF37] ring-offset-1 ring-offset-[#14161B]' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {/* Camera Capture Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-[#14161B] border border-[#C9A44C]/35 rounded-xl overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-[#C9A44C]/20 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#E8C96D]">Studio Camera</h3>
              <button type="button" onClick={stopCamera} className="p-1 text-[#A8A399] hover:text-[#F3EFE6]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#090A0D] flex items-center justify-center min-h-[260px]">
              {cameraError ? (
                <p className="text-xs text-rose-300 text-center max-w-xs">{cameraError}</p>
              ) : (
                <video ref={videoRef} playsInline muted className="max-h-72 rounded-lg w-auto" />
              )}
            </div>
            <div className="px-4 py-3 border-t border-[#C9A44C]/20 flex justify-end gap-2">
              <button
                type="button"
                onClick={stopCamera}
                className="h-8 px-3 text-xs text-[#A8A399] hover:text-[#F3EFE6] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(cameraError)}
                onClick={snapCamera}
                className="h-8 px-4 bg-[#D4AF37] hover:bg-[#E0BE5D] disabled:opacity-40 text-[#111216] text-xs font-semibold rounded-lg"
              >
                Capture Photo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pick From Gallery Modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl bg-[#14161B] border border-[#C9A44C]/35 rounded-xl overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-[#C9A44C]/20 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#E8C96D]">Pick a Photo from Gallery</h3>
              <button type="button" onClick={() => setPickerOpen(false)} className="p-1 text-[#A8A399]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto messenger-scroll">
              {galleryPhotos.length === 0 ? (
                <p className="text-xs text-[#8C867A] text-center py-8">No gallery photos uploaded yet.</p>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  {galleryPhotos.map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => {
                        loadImageUrl(photo.url, `${photo.title} (Edit)`);
                        setPickerOpen(false);
                      }}
                      className="group aspect-square rounded-lg overflow-hidden border border-[#2C2D33] hover:border-[#D4AF37]"
                    >
                      <img
                        src={photo.url}
                        alt={photo.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Save Edited Photo to Gallery Modal */}
      {publishOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-[#14161B] border border-[#C9A44C]/35 rounded-xl overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[#C9A44C]/20 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#E8C96D]">Save Studio Creation</h3>
              <button type="button" onClick={() => setPublishOpen(false)} className="p-1 text-[#A8A399]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const blob = await exportBlob('image/jpeg');
                  await onSaveToGallery({
                    blob,
                    title: pubTitle.trim() || 'Studio Edit',
                    caption: pubCaption.trim(),
                    album: pubAlbum,
                  });
                  setPublishOpen(false);
                  onOpenGallery();
                } finally {
                  setBusy(false);
                }
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label htmlFor="st-title" className="block text-xs font-medium text-[#D6D0C4] mb-1">
                  Title
                </label>
                <input
                  id="st-title"
                  type="text"
                  required
                  maxLength={80}
                  value={pubTitle}
                  onChange={(e) => setPubTitle(e.target.value)}
                  placeholder="Midnight Gold Edit"
                  className="w-full h-9 px-3 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="st-album" className="block text-xs font-medium text-[#D6D0C4] mb-1">
                  Album
                </label>
                <select
                  id="st-album"
                  value={pubAlbum}
                  onChange={(e) => setPubAlbum(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] focus:border-[#D4AF37] focus:outline-none"
                >
                  {GALLERY_ALBUMS.map((a) => (
                    <option key={a} value={a} className="bg-[#14161B]">
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="st-caption" className="block text-xs font-medium text-[#D6D0C4] mb-1">
                  Caption (optional)
                </label>
                <textarea
                  id="st-caption"
                  rows={2}
                  maxLength={280}
                  value={pubCaption}
                  onChange={(e) => setPubCaption(e.target.value)}
                  placeholder={`Edited in The T Studio · Ready for ${activeChannelLabel}`}
                  className="w-full p-2.5 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] resize-none focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPublishOpen(false)}
                  className="h-9 px-4 text-xs text-[#A8A399] hover:text-[#F3EFE6] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-4 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-xs font-semibold rounded-lg"
                >
                  {busy ? 'Saving...' : 'Publish to Gallery'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

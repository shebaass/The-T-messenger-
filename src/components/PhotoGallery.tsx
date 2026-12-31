import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Heart,
  Image as ImageIcon,
  Menu,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatFileSize,
  formatTime,
  GALLERY_ALBUMS,
  type GalleryPhoto,
  type UserProfile,
} from '../types';
import { Avatar } from './Avatar';

interface PhotoGalleryProps {
  photos: GalleryPhoto[];
  self: UserProfile;
  activeChannelLabel: string;
  onOpenMenu: () => void;
  onOpenStudio: (sourcePhoto?: GalleryPhoto) => void;
  onUploadPhoto: (payload: { file: File; title: string; caption: string; album: string }) => Promise<void>;
  onToggleLike: (photoId: string) => void;
  onDeletePhoto: (photoId: string) => void;
  onShareToChat: (photo: GalleryPhoto) => void;
}

export const PhotoGallery: React.FC<PhotoGalleryProps> = ({
  photos,
  self,
  activeChannelLabel,
  onOpenMenu,
  onOpenStudio,
  onUploadPhoto,
  onToggleLike,
  onDeletePhoto,
  onShareToChat,
}) => {
  const [albumFilter, setAlbumFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState<GalleryPhoto | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  // Upload form state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [album, setAlbum] = useState<string>(GALLERY_ALBUMS[0]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredPhotos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return photos.filter((p) => {
      if (albumFilter !== 'All' && p.album !== albumFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q) ||
        p.uploadedByName.toLowerCase().includes(q)
      );
    });
  }, [photos, albumFilter, search]);

  const currentSelected = useMemo(() => {
    if (!selectedPhoto) return null;
    return photos.find((p) => p.id === selectedPhoto.id) || null;
  }, [photos, selectedPhoto]);

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|gif|webp)$/i.test(file.type)) {
      setUploadError('Choose a PNG, JPG, GIF, or WebP image.');
      return;
    }
    setUploadFile(file);
    setUploadError(null);
    if (!title) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 60));
    }
    const reader = new FileReader();
    reader.onload = () => setUploadPreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const resetUploadModal = () => {
    setUploadOpen(false);
    setUploadFile(null);
    setUploadPreview(null);
    setTitle('');
    setCaption('');
    setAlbum(GALLERY_ALBUMS[0]);
    setUploadError(null);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setUploadError('Select an image to upload.');
      return;
    }
    setUploading(true);
    try {
      await onUploadPhoto({
        file: uploadFile,
        title: title.trim() || 'Untitled Photo',
        caption: caption.trim(),
        album,
      });
      resetUploadModal();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-[#0E0F12] overflow-hidden">
      {/* Gallery Header */}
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
              <ImageIcon className="w-4 h-4 text-[#D4AF37] shrink-0" />
              Photo Gallery
            </h2>
            <p className="text-xs text-[#A8A399] truncate">
              <span className="tabular-nums">{photos.length}</span> photos · Shared live across The T Messenger
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenStudio()}
            className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#E8C96D] bg-[#1A1D24] hover:bg-[#232730] border border-[#C9A44C]/35 rounded-lg transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Photo Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#111216] bg-[#D4AF37] hover:bg-[#E0BE5D] rounded-lg transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Photo
          </button>
        </div>
      </header>

      {/* Filter & Search Bar */}
      <div className="px-4 sm:px-6 py-3 border-b border-[#C9A44C]/15 bg-[#111318] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1 p-1 bg-[#0E0F12] border border-[#25272E] rounded-lg overflow-x-auto max-w-full">
          {['All', ...GALLERY_ALBUMS].map((item) => {
            const active = albumFilter === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setAlbumFilter(item)}
                className={`px-3 h-7 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1F222A] text-[#E8C96D] border border-[#C9A44C]/30'
                    : 'text-[#A8A399] hover:text-[#F3EFE6]'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-56">
          <Search className="w-3.5 h-3.5 text-[#7E7970] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search photos..."
            className="w-full h-8 pl-8 pr-3 text-xs bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
          />
        </div>
      </div>

      {/* Gallery Grid */}
      <div className="flex-1 overflow-y-auto messenger-scroll p-4 sm:p-6">
        {filteredPhotos.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-16 px-4">
            <div className="w-12 h-12 rounded-xl bg-[#181B22] border border-[#C9A44C]/30 flex items-center justify-center text-[#E0BE5D] mb-3">
              <Camera className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-semibold text-[#F3EFE6]">
              {photos.length === 0 ? 'Your gallery is ready' : 'No matching photos'}
            </h3>
            <p className="text-sm text-[#A8A399] mt-1 max-w-sm leading-relaxed">
              {photos.length === 0
                ? 'Upload a favorite photo or step into the Photo Studio to edit, frame, and publish straight to the gallery.'
                : 'Try another album filter or clear your search query.'}
            </p>
            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="h-9 px-4 inline-flex items-center gap-1.5 bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] text-xs font-semibold rounded-lg whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload First Photo
              </button>
              <button
                type="button"
                onClick={() => onOpenStudio()}
                className="h-9 px-4 inline-flex items-center gap-1.5 bg-[#1A1D24] hover:bg-[#232730] border border-[#C9A44C]/35 text-[#E8C96D] text-xs font-medium rounded-lg whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Open Studio
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
            {filteredPhotos.map((photo) => {
              const liked = photo.likes.includes(self.id);
              const isOwner = photo.uploadedBy === self.id;
              return (
                <article
                  key={photo.id}
                  className="bg-[#14161B] border border-[#C9A44C]/25 hover:border-[#D4AF37]/55 rounded-xl overflow-hidden flex flex-col transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPhoto(photo)}
                    className="block aspect-[4/3] w-full bg-[#0A0B0E] overflow-hidden focus:outline-none"
                  >
                    <img
                      src={photo.url}
                      alt={photo.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-200"
                    />
                  </button>

                  <div className="p-3.5 flex flex-col flex-1 gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#F3EFE6] truncate">{photo.title}</h3>
                      <p className="text-[11px] text-[#8C867A] truncate mt-0.5">
                        {photo.uploadedByName} · {photo.album} ·{' '}
                        <span className="tabular-nums">{formatTime(photo.createdAt)}</span>
                      </p>
                      {photo.caption && (
                        <p className="text-xs text-[#C8C2B6] line-clamp-2 mt-1.5 leading-relaxed">
                          {photo.caption}
                        </p>
                      )}
                    </div>

                    <div className="mt-auto pt-2.5 border-t border-[#C9A44C]/12 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleLike(photo.id)}
                        className={`inline-flex items-center gap-1 text-xs font-medium tabular-nums transition-colors ${
                          liked ? 'text-[#E8C96D]' : 'text-[#A8A399] hover:text-[#F3EFE6]'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-[#D4AF37] text-[#D4AF37]' : ''}`} />
                        {photo.likes.length}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenStudio(photo)}
                          title="Edit in Photo Studio"
                          className="p-1.5 rounded-md text-[#A8A399] hover:text-[#E8C96D] hover:bg-[#1E2128]"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onShareToChat(photo)}
                          title={`Post to ${activeChannelLabel}`}
                          className="p-1.5 rounded-md text-[#A8A399] hover:text-[#E8C96D] hover:bg-[#1E2128]"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={`${photo.url}?download=1`}
                          download={`${photo.title}.jpg`}
                          title="Download photo"
                          className="p-1.5 rounded-md text-[#A8A399] hover:text-[#F3EFE6] hover:bg-[#1E2128]"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => onDeletePhoto(photo.id)}
                            title="Delete photo"
                            className="p-1.5 rounded-md text-[#8C867A] hover:text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload Photo Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Upload Photo to Gallery"
        >
          <div className="w-full max-w-md bg-[#14161B] border border-[#C9A44C]/35 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#C9A44C]/20">
              <h2 className="font-display text-base font-semibold text-[#E8C96D]">Upload to Gallery</h2>
              <button
                type="button"
                onClick={resetUploadModal}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#A8A399] hover:bg-[#1E2128]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="p-5 space-y-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-40 border border-dashed border-[#C9A44C]/35 hover:border-[#D4AF37] rounded-lg bg-[#0E0F12] flex flex-col items-center justify-center gap-2 overflow-hidden transition-colors"
              >
                {uploadPreview ? (
                  <img
                    src={uploadPreview}
                    alt="Selected preview"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <>
                    <Upload className="w-5 h-5 text-[#C9A44C]" />
                    <span className="text-xs font-medium text-[#D6D0C4]">
                      Choose PNG, JPG, GIF, or WebP
                    </span>
                  </>
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                onChange={(e) => pickFile(e.target.files?.[0])}
                className="hidden"
              />

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label htmlFor="gal-title" className="block text-xs font-medium text-[#D6D0C4] mb-1">
                    Title
                  </label>
                  <input
                    id="gal-title"
                    type="text"
                    maxLength={80}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Golden hour skyline"
                    className="w-full h-9 px-3 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="gal-album" className="block text-xs font-medium text-[#D6D0C4] mb-1">
                    Album
                  </label>
                  <select
                    id="gal-album"
                    value={album}
                    onChange={(e) => setAlbum(e.target.value)}
                    className="w-full h-9 px-2 text-xs bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] focus:border-[#D4AF37] focus:outline-none"
                  >
                    {GALLERY_ALBUMS.map((a) => (
                      <option key={a} value={a} className="bg-[#14161B]">
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="gal-caption" className="block text-xs font-medium text-[#D6D0C4] mb-1">
                  Caption (optional)
                </label>
                <textarea
                  id="gal-caption"
                  rows={2}
                  maxLength={280}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a short note..."
                  className="w-full p-2.5 text-sm bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] resize-none focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              {uploadError && <p className="text-xs text-rose-400">{uploadError}</p>}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetUploadModal}
                  className="h-9 px-4 text-xs font-medium text-[#A8A399] hover:text-[#F3EFE6] hover:bg-[#1E2128] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || !uploadFile}
                  className="h-9 px-4 bg-[#D4AF37] hover:bg-[#E0BE5D] disabled:bg-[#22242B] disabled:text-[#6B675E] text-[#111216] text-xs font-semibold rounded-lg"
                >
                  {uploading ? 'Publishing...' : 'Publish Photo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Gallery Detail Lightbox */}
      {currentSelected && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setSelectedPhoto(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-5xl max-h-[92vh] bg-[#14161B] border border-[#C9A44C]/35 rounded-xl overflow-hidden shadow-2xl grid grid-cols-1 lg:grid-cols-[1fr_290px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#090A0D] flex items-center justify-center p-4 min-h-[300px] max-h-[65vh] lg:max-h-[88vh]">
              <img
                src={currentSelected.url}
                alt={currentSelected.title}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain rounded"
              />
            </div>

            <div className="border-t lg:border-t-0 lg:border-l border-[#C9A44C]/22 flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    src={currentSelected.uploadedByAvatar}
                    name={currentSelected.uploadedByName}
                    size={34}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F3EFE6] truncate">
                      {currentSelected.uploadedByName}
                    </div>
                    <div className="text-[11px] text-[#8C867A] tabular-nums">
                      {currentSelected.album} · {formatTime(currentSelected.createdAt)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPhoto(null)}
                  className="p-1 rounded-lg text-[#A8A399] hover:bg-[#1E2128]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-5 flex-1">
                <h3 className="font-display text-lg font-semibold text-[#E8C96D]">
                  {currentSelected.title}
                </h3>
                {currentSelected.caption && (
                  <p className="text-sm text-[#D6D0C4] mt-2 leading-relaxed">
                    {currentSelected.caption}
                  </p>
                )}
                <p className="text-[11px] font-mono-tabular text-[#7E7970] mt-4">
                  {formatFileSize(currentSelected.size)}
                </p>
              </div>

              <div className="pt-4 border-t border-[#C9A44C]/18 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleLike(currentSelected.id)}
                    className={`h-9 inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      currentSelected.likes.includes(self.id)
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8C96D]'
                        : 'bg-[#1A1D24] border-[#2C2D33] text-[#D6D0C4] hover:border-[#C9A44C]/40'
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        currentSelected.likes.includes(self.id) ? 'fill-[#D4AF37] text-[#D4AF37]' : ''
                      }`}
                    />
                    Like ({currentSelected.likes.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = currentSelected;
                      setSelectedPhoto(null);
                      onOpenStudio(target);
                    }}
                    className="h-9 inline-flex items-center justify-center gap-1.5 text-xs font-medium bg-[#1A1D24] hover:bg-[#232730] border border-[#C9A44C]/35 text-[#E8C96D] rounded-lg"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Edit in Studio
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onShareToChat(currentSelected)}
                  className="w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] rounded-lg"
                >
                  <Send className="w-3.5 h-3.5" />
                  Share to {activeChannelLabel}
                </button>

                <a
                  href={`${currentSelected.url}?download=1`}
                  download={`${currentSelected.title}.jpg`}
                  className="w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#A8A399] hover:text-[#F3EFE6] hover:bg-[#1E2128] rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

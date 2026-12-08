import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Upload, X } from 'lucide-react';
import { processLogoFile } from '../utils/storage';

interface LogoUploaderProps {
  logoDataUrl: string | null;
  logoHeightPx: number;
  onChangeLogo: (dataUrl: string | null) => void;
  onChangeLogoHeight: (heightPx: number) => void;
  idPrefix: string;
}

export function LogoUploader({
  logoDataUrl,
  logoHeightPx,
  onChangeLogo,
  onChangeLogoHeight,
  idPrefix,
}: LogoUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const optimized = await processLogoFile(file);
      onChangeLogo(optimized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload logo.');
    }
  };

  const handleInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    await handleFile(file);
    e.target.value = '';
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    await handleFile(file);
  };

  const inputId = `${idPrefix}-logo-upload`;
  const sizeId = `${idPrefix}-logo-size`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-medium text-zinc-900">
          Company logo
        </label>
        {logoDataUrl && (
          <button
            type="button"
            onClick={() => {
              onChangeLogo(null);
              setError(null);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-red-700 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Remove logo</span>
          </button>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative border border-dashed rounded-lg p-4 transition-colors ${
          isDragging
            ? 'border-[#1D4ED8] bg-blue-50/50'
            : 'border-zinc-300 bg-zinc-50/60 hover:border-zinc-400'
        }`}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={handleInputChange}
          className="sr-only"
        />

        {logoDataUrl ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="bg-white border border-zinc-200 rounded-md px-3 py-2 flex items-center justify-center shrink-0">
                <img
                  src={logoDataUrl}
                  alt="Uploaded company logo"
                  referrerPolicy="no-referrer"
                  style={{ height: `${Math.min(logoHeightPx, 52)}px` }}
                  className="max-w-[160px] object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-800">Logo ready for print</p>
                <p className="text-xs text-zinc-500">PNG, SVG, JPG, or WebP</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="w-full sm:w-auto px-3 py-2 sm:py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Replace logo
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-md bg-white border border-zinc-200 flex items-center justify-center text-zinc-500 shrink-0">
                <Upload className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-800">Add your business logo</p>
                <p className="text-xs text-zinc-500">
                  Upload PNG, SVG, JPG, or WebP (up to 4 MB)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="w-full sm:w-auto px-3.5 py-2.5 sm:py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Upload file
            </button>
          </div>
        )}
      </div>

      {logoDataUrl && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 pt-1">
          <label htmlFor={sizeId} className="text-xs text-zinc-600 whitespace-nowrap">
            Logo height on invoice
          </label>
          <div className="flex items-center gap-3 w-full sm:flex-1 sm:max-w-[220px]">
            <input
              id={sizeId}
              type="range"
              min={24}
              max={84}
              step={2}
              value={logoHeightPx}
              onChange={(e) => onChangeLogoHeight(Number(e.target.value))}
              className="w-full accent-[#1D4ED8]"
            />
            <span className="font-mono text-xs tabular-nums text-zinc-600 w-10 text-right">
              {logoHeightPx}px
            </span>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-700 font-medium">
          {error}
        </p>
      )}
    </div>
  );
}

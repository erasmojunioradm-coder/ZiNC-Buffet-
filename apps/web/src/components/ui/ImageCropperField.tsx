import { useRef, useState } from 'react';
import { Check, ImagePlus, Trash2, ZoomIn, ZoomOut } from 'lucide-react';

export interface ImageCropperFieldProps {
  label: string;
  value: string;
  onChange: (dataUrl: string) => void;
  shape?: 'square' | 'circle';
  helperText?: string;
}

export function ImageCropperField({
  label,
  value,
  onChange,
  shape = 'square',
  helperText,
}: ImageCropperFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [rawImageSrc, setRawImageSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Selecione um arquivo de imagem (PNG, JPG ou WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('A imagem deve ter no máximo 5 MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawImageSrc(reader.result);
        setZoom(1);
        setOffsetX(0);
        setOffsetY(0);
      }
    };
    reader.readAsDataURL(file);
  };

  const applyCrop = () => {
    if (!rawImageSrc) return;
    const img = new Image();
    img.onload = () => {
      const size = 320;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, size, size);
      const baseScale = Math.max(size / img.width, size / img.height);
      const drawWidth = img.width * baseScale * zoom;
      const drawHeight = img.height * baseScale * zoom;
      const dx = (size - drawWidth) / 2 + offsetX;
      const dy = (size - drawHeight) / 2 + offsetY;

      ctx.drawImage(img, dx, dy, drawWidth, drawHeight);
      const dataUrl = canvas.toDataURL('image/png', 0.92);
      onChange(dataUrl);
      setRawImageSrc(null);
    };
    img.src = rawImageSrc;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <div
          className={`flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden border border-stone-300 bg-stone-50 dark:border-stone-700 dark:bg-stone-900 ${
            shape === 'circle' ? 'rounded-full' : 'rounded-2xl'
          }`}
        >
          {value ? (
            <img src={value} alt={label} className="h-full w-full object-cover" />
          ) : (
            <ImagePlus className="h-7 w-7 text-stone-400" aria-hidden="true" />
          )}
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-stone-800 dark:text-stone-200">{label}</p>
          {helperText && (
            <p className="text-xs text-stone-500 dark:text-stone-400">{helperText}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800"
            >
              <ImagePlus className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>{value ? 'Trocar imagem' : 'Enviar imagem'}</span>
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Remover</span>
              </button>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => {
              handleFileChange(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

      {rawImageSrc && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/30 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Ajustar recorte e prévia
            </p>
            <span className="text-xs text-stone-600 dark:text-stone-400">
              Ajuste o zoom e a posição antes de aplicar
            </span>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div
              className={`relative h-40 w-40 shrink-0 overflow-hidden border-2 border-amber-500 bg-white dark:bg-stone-950 ${
                shape === 'circle' ? 'rounded-full' : 'rounded-2xl'
              }`}
            >
              <img
                src={rawImageSrc}
                alt="Prévia de recorte"
                className="h-full w-full object-cover select-none"
                style={{
                  transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
              />
            </div>

            <div className="flex-1 space-y-3">
              <label className="block text-xs font-medium text-stone-700 dark:text-stone-300">
                <span className="flex items-center gap-1.5 mb-1">
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Zoom ({zoom.toFixed(1)}x)
                </span>
                <div className="flex items-center gap-2">
                  <ZoomOut className="h-4 w-4 text-stone-500" />
                  <input
                    type="range"
                    min="1"
                    max="2.5"
                    step="0.05"
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                  <ZoomIn className="h-4 w-4 text-stone-500" />
                </div>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-stone-700 dark:text-stone-300">
                  Posição horizontal
                  <input
                    type="range"
                    min="-80"
                    max="80"
                    step="2"
                    value={offsetX}
                    onChange={(e) => setOffsetX(Number(e.target.value))}
                    className="mt-1 w-full accent-amber-500"
                  />
                </label>
                <label className="block text-xs font-medium text-stone-700 dark:text-stone-300">
                  Posição vertical
                  <input
                    type="range"
                    min="-80"
                    max="80"
                    step="2"
                    value={offsetY}
                    onChange={(e) => setOffsetY(Number(e.target.value))}
                    className="mt-1 w-full accent-amber-500"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={applyCrop}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-stone-950 hover:bg-amber-400"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Aplicar recorte</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRawImageSrc(null)}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

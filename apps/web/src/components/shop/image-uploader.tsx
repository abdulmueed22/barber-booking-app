'use client';

import type { UploadPurpose, UploadSignature } from '@barber/shared';
import { IMAGE_MIME_TYPES } from '@barber/shared';
import { ImageUp, Loader2, RotateCcw, X } from 'lucide-react';
import Image from 'next/image';
import { useId, useRef, useState, type DragEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ApiError, api } from '@/lib/api';
import {
  UploadAbortedError,
  checkImageFile,
  cloudinaryImageUrl,
  uploadToCloudinary,
} from '@/lib/cloudinary';
import { cn } from '@/lib/utils';

type Props = {
  purpose: UploadPurpose;
  /** Visible label, also the accessible name of the drop zone. */
  label: string;
  /** Alt text for the current image preview. */
  alt: string;
  currentUrl?: string | null;
  aspect: 'square' | 'wide';
  /** Saves the uploaded image. The uploader stays busy until it settles. */
  onUploaded: (publicId: string) => Promise<void>;
  disabled?: boolean;
  /** Short help shown under the zone. */
  hint?: string;
};

type Phase = 'idle' | 'uploading' | 'saving';

function messageOf(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'The upload failed';
}

/**
 * Picks an image, checks type and size, uploads it straight to Cloudinary with a signed request,
 * then hands the public id to `onUploaded` (which saves it through the API).
 */
export function ImageUploader({
  purpose,
  label,
  alt,
  currentUrl,
  aspect,
  onUploaded,
  disabled = false,
  hint = 'JPG, PNG or WebP, up to 5 MB',
}: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [retryFile, setRetryFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [dragging, setDragging] = useState(false);

  const busy = phase !== 'idle';
  const blocked = disabled || unavailable;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  async function start(file: File) {
    setRetryFile(null);
    const problem = checkImageFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setProgress(0);
    setPhase('uploading');
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const signature = await api.post<UploadSignature>('/api/v1/uploads/signature', { purpose });
      const { publicId } = await uploadToCloudinary(file, signature, {
        onProgress: setProgress,
        signal: controller.signal,
      });
      setPhase('saving');
      await onUploaded(publicId);
    } catch (err) {
      if (err instanceof UploadAbortedError) {
        // Cancelled by the user: back to idle without an error.
      } else if (err instanceof ApiError && err.code === 'UPLOADS_UNAVAILABLE') {
        setUnavailable(true);
        setError('Image uploads are not set up yet');
      } else {
        setError(messageOf(err));
        setRetryFile(file);
      }
    } finally {
      abortRef.current = null;
      setPhase('idle');
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (busy || blocked) return;
    const file = event.dataTransfer.files[0];
    if (file) void start(file);
  }

  const describedBy = [hintId, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className="flex flex-col gap-2">
      <span id={`${id}-label`} className="text-sm font-medium">
        {label}
      </span>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy && !blocked) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'relative w-full overflow-hidden rounded-xl border-2 border-dashed border-border bg-muted transition-colors duration-200 motion-reduce:transition-none',
          aspect === 'square' ? 'aspect-square max-w-48' : 'aspect-[3/1] min-h-32',
          dragging && 'border-brand bg-brand/10',
          error && 'border-destructive',
        )}
      >
        {currentUrl && phase === 'idle' ? (
          <Image
            src={cloudinaryImageUrl(currentUrl, aspect === 'square' ? 384 : 1200)}
            alt={alt}
            fill
            sizes={aspect === 'square' ? '192px' : '(min-width: 1024px) 800px, 100vw'}
            className="object-cover"
          />
        ) : null}

        {busy ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-card/90 p-4">
            {phase === 'uploading' ? (
              <>
                <p className="text-sm tabular-nums" aria-live="polite">
                  Uploading… {progress}%
                </p>
                <Progress
                  value={progress}
                  aria-label={`Uploading ${label}`}
                  aria-valuenow={progress}
                  className="w-full max-w-xs [&>[data-slot=progress-indicator]]:bg-brand"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 cursor-pointer"
                  onClick={() => abortRef.current?.abort()}
                >
                  <X aria-hidden="true" />
                  Cancel
                </Button>
              </>
            ) : (
              <p className="flex items-center gap-2 text-sm" aria-live="polite">
                <Loader2
                  className="size-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
                Saving…
              </p>
            )}
          </div>
        ) : (
          <div
            className={cn(
              'absolute inset-0 flex items-center justify-center p-3',
              currentUrl ? 'items-end justify-end' : '',
            )}
          >
            <Button
              type="button"
              variant={currentUrl ? 'secondary' : 'outline'}
              disabled={blocked}
              aria-labelledby={`${id}-label ${id}-action`}
              aria-describedby={describedBy}
              onClick={() => inputRef.current?.click()}
              className="min-h-11 cursor-pointer shadow-sm"
            >
              <ImageUp aria-hidden="true" />
              <span id={`${id}-action`}>{currentUrl ? 'Replace image' : 'Upload image'}</span>
            </Button>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_MIME_TYPES.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void start(file);
        }}
      />

      <p id={hintId} className="text-sm text-muted-foreground">
        {hint}
      </p>
      {error ? (
        <div className="flex flex-wrap items-center gap-2">
          <p id={errorId} role="alert" className="text-sm text-destructive-text">
            {error}
          </p>
          {retryFile && !unavailable ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 cursor-pointer"
              onClick={() => void start(retryFile)}
            >
              <RotateCcw aria-hidden="true" />
              Try again
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

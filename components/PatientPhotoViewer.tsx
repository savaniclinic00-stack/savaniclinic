'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { Camera, Loader2, X } from 'lucide-react';

interface PatientPhoto {
  url: string;
  takenAt: string;
}

function isPatientPhoto(value: unknown): value is PatientPhoto {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const photo = value as Record<string, unknown>;
  return typeof photo.url === 'string' && typeof photo.takenAt === 'string';
}

export default function PatientPhotoViewer({
  patientId,
  patientName,
  children,
  className = '',
}: {
  patientId: string;
  patientName: string;
  children: ReactNode;
  className?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [photos, setPhotos] = useState<PatientPhoto[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isOpen]);

  async function openGallery() {
    setIsOpen(true);
    setIsLoading(true);
    setError('');
    setPhotos([]);
    try {
      const response = await fetch(
        `/api/patients/${encodeURIComponent(patientId)}/photos`,
        { cache: 'no-store' }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result
          ? result.error
          : 'Could not load patient photos.';
        throw new Error(typeof message === 'string' ? message : 'Could not load patient photos.');
      }
      if (!Array.isArray(result) || !result.every(isPatientPhoto)) {
        throw new Error('Received an invalid patient photos response.');
      }
      setPhotos(result);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load patient photos.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label={`View progress photos for ${patientName}`}
        title={`View progress photos for ${patientName}`}
        onClick={() => void openGallery()}
        className={`pointer-events-auto inline-flex shrink-0 cursor-zoom-in border-0 bg-transparent p-0 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${className}`}
      >
        {children}
      </button>
      {isOpen && createPortal(
        <div
          className="pointer-events-auto fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setIsOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <Camera className="h-5 w-5 shrink-0 text-indigo-600" />
                <div className="min-w-0">
                  <h2 id={titleId} className="truncate text-sm font-semibold text-slate-900">
                    {patientName}&apos;s progress photos
                  </h2>
                  {!isLoading && !error && (
                    <p className="text-xs text-slate-500">{photos.length} photo{photos.length === 1 ? '' : 's'}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close photo gallery"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="min-h-40 flex-1 overflow-y-auto p-4 sm:p-5">
              {isLoading ? (
                <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin" /> Loading progress photos...
                </div>
              ) : error ? (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  {error}
                </div>
              ) : photos.length ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {photos.map((photo, index) => (
                    <figure
                      key={`${photo.url}-${photo.takenAt}-${index}`}
                      className="overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-200"
                    >
                      <Image
                        src={photo.url}
                        alt={`${patientName} progress photo dated ${photo.takenAt.slice(0, 10)}`}
                        width={1000}
                        height={750}
                        unoptimized
                        className="max-h-[55vh] w-full bg-slate-100 object-contain"
                      />
                      <figcaption className="px-3 py-2 text-xs font-medium text-slate-600">
                        {photo.takenAt.slice(0, 10)}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              ) : (
                <p className="flex min-h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                  No progress photos saved for this patient.
                </p>
              )}
            </div>
          </section>
        </div>,
        document.body
      )}
    </>
  );
}

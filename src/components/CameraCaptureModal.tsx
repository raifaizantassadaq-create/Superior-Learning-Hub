import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, RefreshCw, Upload, X } from 'lucide-react';
import type { StudyAttachment } from '../services/geminiService';

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (attachment: StudyAttachment) => void;
  onFallbackUpload?: () => void;
}

const MAX_CAPTURE_DIMENSION = 1024;

export function CameraCaptureModal({
  open,
  onClose,
  onCapture,
  onFallbackUpload,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (preferredFacing: 'environment' | 'user') => {
      stopStream();
      setCameraError(null);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Live camera access is not supported in this browser. You can upload a photo from your device instead.'
        );
        return;
      }

      setStarting(true);
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: preferredFacing },
              width: { ideal: 1600 },
              height: { ideal: 1200 },
            },
            audio: false,
          });
        } catch {
          // Fallback to any available camera if the requested facingMode isn't present
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {
            // Autoplay promise may reject silently if user closes modal immediately
          });
        }

        if (navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput');
          setHasMultipleCameras(videoInputs.length > 1);
        }
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Camera permission was denied. Please allow camera access in your browser settings or upload a photo instead.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError(
            'No camera was detected on this device. You can upload a photo or screenshot instead.'
          );
        } else {
          setCameraError(
            'Unable to start the camera right now. Please try again or attach a photo from your device.'
          );
        }
      } finally {
        setStarting(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (open) {
      void startCamera(facingMode);
    } else {
      stopStream();
    }
    return () => {
      stopStream();
    };
  }, [open, facingMode, startCamera, stopStream]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopStream();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, stopStream]);

  if (!open) return null;

  const handleClose = () => {
    stopStream();
    onClose();
  };

  const handleSwitchCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    let targetWidth = video.videoWidth;
    let targetHeight = video.videoHeight;
    if (targetWidth > MAX_CAPTURE_DIMENSION || targetHeight > MAX_CAPTURE_DIMENSION) {
      const scale = MAX_CAPTURE_DIMENSION / Math.max(targetWidth, targetHeight);
      targetWidth = Math.round(targetWidth * scale);
      targetHeight = Math.round(targetHeight * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    const base64Data = dataUrl.split(',')[1] ?? '';

    const timeStamp = new Date()
      .toTimeString()
      .slice(0, 8)
      .replace(/:/g, '');

    onCapture({
      id: `cam-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: `study-photo-${timeStamp}.jpg`,
      mimeType: 'image/jpeg',
      base64Data,
      previewUrl: dataUrl,
      sizeBytes: Math.round((base64Data.length * 3) / 4),
    });

    stopStream();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Capture study photo"
      className="fixed inset-0 z-50 bg-[#1E1B24]/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-xl bg-white border border-[#E9D8EE] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#F1E6F5] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#1E1B24]">
                Capture Notes or Diagram
              </h2>
              <p className="text-xs text-[#787086]">
                Frame your textbook page, whiteboard, or handwritten notes clearly.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close camera modal"
            className="p-2 rounded-xl text-[#787086] hover:text-[#1E1B24] hover:bg-[#FAF7FC] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Camera Feed Stage */}
        <div className="p-5 bg-[#FAF7FC]">
          <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#1E1B24] border border-[#E9D8EE] flex items-center justify-center">
            {cameraError ? (
              <div className="p-6 text-center max-w-sm space-y-3">
                <div className="w-11 h-11 rounded-xl bg-red-500/15 text-red-300 flex items-center justify-center mx-auto">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <p className="text-sm text-white font-medium">Camera unavailable</p>
                <p className="text-xs text-white/75 leading-relaxed">{cameraError}</p>
                {onFallbackUpload && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onFallbackUpload();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white text-[#8C1D7D] rounded-xl hover:bg-[#F4EEF8] transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Choose Photo From Device
                  </button>
                )}
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {starting && (
                  <div className="absolute inset-0 bg-[#1E1B24]/60 flex items-center justify-center">
                    <span className="text-xs font-medium text-white px-3 py-1.5 rounded-lg bg-[#1E1B24]/80 border border-white/15">
                      Starting camera...
                    </span>
                  </div>
                )}
                {/* Subtle framing corners */}
                <div className="pointer-events-none absolute inset-4 border border-white/25 rounded-lg" />
              </>
            )}
          </div>
        </div>

        {/* Controls Footer */}
        <div className="px-5 py-4 border-t border-[#F1E6F5] bg-white flex items-center justify-between gap-3">
          <div>
            {hasMultipleCameras && !cameraError && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#524B5E] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/50 hover:text-[#8C1D7D] transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Switch Camera
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:bg-[#FAF7FC] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={starting || Boolean(cameraError)}
              onClick={handleSnapPhoto}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              Capture Photo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import { ChevronLeft, ChevronUp, Lock, Mic, Send, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { useToast } from '../../hooks/useToast';
import { formatDurationSeconds } from '../../lib/timeUtils';

interface VoiceRecorderProps {
  onSendVoice: (blob: Blob, seconds: number, mimeType: string) => void;
  onRecordingStateChange?: (recording: boolean) => void;
}

const MAX_VOICE_SECONDS = 120;

export function VoiceRecorder({ onSendVoice, onRecordingStateChange }: VoiceRecorderProps) {
  const { showToast } = useToast();

  const [recording, setRecording] = useState(false);
  const [locked, setLocked] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [slideX, setSlideX] = useState(0);
  const [slideY, setSlideY] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const cancelledRef = useRef(false);
  const lockedRef = useRef(false);
  const recordingRef = useRef(false);
  const mimeRef = useRef('audio/webm');

  useEffect(() => {
    onRecordingStateChange?.(recording);
  }, [onRecordingStateChange, recording]);

  const cleanupStream = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    recordingRef.current = false;
    setRecording(false);
    setLocked(false);
    lockedRef.current = false;
    setSlideX(0);
    setSlideY(0);
    setSeconds(0);
  }, []);

  useEffect(() => {
    return () => {
      cleanupStream();
    };
  }, [cleanupStream]);

  const stopRecording = useCallback(
    (shouldCancel: boolean) => {
      cancelledRef.current = shouldCancel;
      const mr = mediaRecorderRef.current;
      if (mr && mr.state !== 'inactive') {
        mr.stop();
      } else {
        cleanupStream();
      }
    },
    [cleanupStream]
  );

  const startRecording = async (e: PointerEvent<HTMLButtonElement>) => {
    if (recordingRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Voice notes are not supported in this browser.', 'error');
      return;
    }

    startPosRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    cancelledRef.current = false;
    lockedRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      mimeRef.current = mimeType || 'audio/webm';
      const mr = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      mr.onstop = () => {
        const elapsedSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const wasCancelled = cancelledRef.current;
        const actualMime = mr.mimeType || mimeRef.current || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: actualMime });
        cleanupStream();

        if (wasCancelled) return;
        if (elapsedSec < 1 || blob.size < 400) {
          showToast('Hold the mic button to record a voice note.', 'info');
          return;
        }
        onSendVoice(blob, Math.min(MAX_VOICE_SECONDS, elapsedSec), actualMime);
      };

      mediaRecorderRef.current = mr;
      startTimeRef.current = Date.now();
      recordingRef.current = true;
      setRecording(true);
      setSeconds(0);
      mr.start(250);

      timerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setSeconds(sec);
        if (sec >= MAX_VOICE_SECONDS) {
          stopRecording(false);
        }
      }, 250);
    } catch {
      cleanupStream();
      showToast('Microphone permission is needed to record voice notes.', 'info');
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!recordingRef.current || lockedRef.current || !startPosRef.current) return;
    const dx = e.clientX - startPosRef.current.x;
    const dy = e.clientY - startPosRef.current.y;

    setSlideX(Math.min(0, Math.max(-110, dx)));
    setSlideY(Math.min(0, Math.max(-90, dy)));

    if (dx < -78) {
      stopRecording(true);
      showToast('Recording cancelled', 'info');
      return;
    }

    if (dy < -64) {
      lockedRef.current = true;
      setLocked(true);
      setSlideX(0);
      setSlideY(0);
    }
  };

  const handlePointerUp = () => {
    startPosRef.current = null;
    if (!recordingRef.current || lockedRef.current) return;
    stopRecording(false);
  };

  if (recording && locked) {
    return (
      <div className="flex flex-1 items-center justify-between gap-2 rounded-2xl border border-[#EC4899]/40 bg-[#EC4899]/10 px-3 py-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <Lock size={14} className="shrink-0 text-[#EC4899]" />
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500 animate-pulse" />
          <span className="text-sm font-bold tabular-nums">{formatDurationSeconds(seconds)}</span>
          <span className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">/ 2:00</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stopRecording(true)}
            aria-label="Discard voice note"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-500/15 text-rose-500 cursor-pointer"
          >
            <Trash2 size={17} />
          </button>
          <button
            type="button"
            onClick={() => stopRecording(false)}
            aria-label="Send voice note"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow cursor-pointer"
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex items-center gap-2">
      {recording && (
        <div className="fixed inset-x-0 bottom-16 z-40 mx-auto flex max-w-[480px] items-center justify-between px-4 pointer-events-none">
          <div className="flex items-center gap-2 rounded-full border border-black/10 dark:border-white/15 bg-white dark:bg-[#15151F] px-3.5 py-2 shadow-xl">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
            <span className="text-xs font-bold tabular-nums">
              {formatDurationSeconds(seconds)} / 2:00
            </span>
          </div>

          <div className="flex items-center gap-1 rounded-full bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
            <ChevronLeft size={14} />
            <span>Slide left to cancel</span>
          </div>

          <div className="flex flex-col items-center rounded-full bg-black/75 px-2.5 py-1.5 text-[10px] font-bold text-white backdrop-blur-md">
            <ChevronUp size={13} />
            <Lock size={11} />
          </div>
        </div>
      )}

      <button
        type="button"
        onPointerDown={startRecording}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => stopRecording(true)}
        style={{
          transform: recording ? `translate(${slideX}px, ${slideY}px) scale(1.12)` : undefined,
        }}
        aria-label="Hold to record voice message"
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform touch-none select-none cursor-pointer ${
          recording
            ? 'bg-rose-500 text-white shadow-lg ring-4 ring-rose-500/30'
            : 'bg-brand-gradient text-white shadow-brand-glow'
        }`}
      >
        <Mic size={19} />
      </button>
    </div>
  );
}

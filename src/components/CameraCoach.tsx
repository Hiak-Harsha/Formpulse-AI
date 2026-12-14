import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import {
  Camera,
  CheckCircle2,
  FlipHorizontal,
  RotateCcw,
  Upload,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BiomechProfile, ExerciseSpec } from '../data/program';
import {
  createInitialTrackerState,
  evaluateFrame,
  type FrameEvaluation,
  type Landmark,
  type TrackerState,
} from '../engine/biomechanics';
import {
  classifyExercisePattern,
  createMotionWindow,
  isMajorCategoryMismatch,
  pushMotionSample,
  type ExerciseClassification,
  type MotionWindow,
} from '../engine/exerciseClassifier';
import { LandmarkSmoother } from '../engine/oneEuroFilter';
import { ExerciseFormDemo } from './ExerciseFormDemo';

interface CameraCoachProps {
  exercise: ExerciseSpec;
  onSaveSet: (reps: number, formScore: number, faults: string[]) => void;
  onClose?: () => void;
}

const POSE_CONNECTIONS: [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
  [27, 31],
  [28, 32],
];

const STATUS_HEX: Record<'teal' | 'amber' | 'red', string> = {
  teal: '#3b82f6',
  amber: '#f59e0b',
  red: '#ef4444',
};

export function CameraCoach({ exercise, onSaveSet, onClose }: CameraCoachProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const stateRef = useRef<TrackerState>(createInitialTrackerState());
  const smoother2DRef = useRef<LandmarkSmoother>(new LandmarkSmoother());
  const motionWinRef = useRef<MotionWindow>(createMotionWindow());
  const lastVideoTimeRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastVideoTsRef = useRef<number>(0);
  const lastSpokenRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const lastRepSpokenRef = useRef<number>(0);

  const [activeProfile, setActiveProfile] = useState<BiomechProfile>(exercise.biomechProfile);
  const [autoDetect, setAutoDetect] = useState(true);
  const [detectedExercise, setDetectedExercise] = useState<ExerciseClassification | null>(null);
  const [scanProgress, setScanProgress] = useState<number | null>(null);
  const [visionKey, setVisionKey] = useState<string>(
    () => localStorage.getItem('formpulse_gemini_key') || '',
  );
  const [showVisionBox, setShowVisionBox] = useState(false);
  const [visionCritique, setVisionCritique] = useState<string | null>(null);
  const [visionLoading, setVisionLoading] = useState(false);
  const [mode, setMode] = useState<'camera' | 'video'>('camera');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [showDemo, setShowDemo] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [evalResult, setEvalResult] = useState<FrameEvaluation>(() =>
    evaluateFrame(exercise.biomechProfile, [], createInitialTrackerState(), 0),
  );

  const speak = useCallback(
    (text: string, force = false) => {
      if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const now = Date.now();
      if (!force && lastSpokenRef.current.text === text && now - lastSpokenRef.current.at < 3500) {
        return;
      }
      if (!force && now - lastSpokenRef.current.at < 1800) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.08;
      window.speechSynthesis.speak(utter);
      lastSpokenRef.current = { text, at: now };
    },
    [voiceEnabled],
  );

  useEffect(() => {
    setActiveProfile(exercise.biomechProfile);
    setDetectedExercise(null);
    stateRef.current = createInitialTrackerState();
    smoother2DRef.current.reset();
    motionWinRef.current = createMotionWindow();
    lastVideoTimeRef.current = 0;
    lastRepSpokenRef.current = 0;
    setEvalResult(evaluateFrame(exercise.biomechProfile, [], stateRef.current, 0));
  }, [exercise]);

  // Load MediaPipe PoseLandmarker (Full accuracy model with automatic Lite/CPU fallback)
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm',
        );
        const fullModel =
          'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
        const liteModel =
          'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

        let landmarker: PoseLandmarker;
        try {
          landmarker = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: fullModel, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numPoses: 1,
          });
        } catch {
          try {
            landmarker = await PoseLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath: fullModel, delegate: 'CPU' },
              runningMode: 'VIDEO',
              numPoses: 1,
            });
          } catch {
            landmarker = await PoseLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath: liteModel, delegate: 'CPU' },
              runningMode: 'VIDEO',
              numPoses: 1,
            });
          }
        }

        if (!cancelled) {
          landmarkerRef.current = landmarker;
          setModelReady(true);
        } else {
          landmarker.close();
        }
      } catch (err) {
        if (!cancelled) {
          setModelError(
            err instanceof Error
              ? `Pose model failed to load (${err.message}). Check internet connection.`
              : 'Pose model failed to load.',
          );
        }
      }
    }
    init();
    return () => {
      cancelled = true;
      landmarkerRef.current?.close();
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const drawSkeleton = useCallback(
    (
      landmarks: Landmark[],
      color: string,
      width: number,
      height: number,
      trackedJoints: [number, number, number],
      angleDeg: number,
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.clearRect(0, 0, width, height);

      // Subtle base skeleton
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      for (const [aIdx, bIdx] of POSE_CONNECTIONS) {
        const a = landmarks[aIdx];
        const b = landmarks[bIdx];
        if (!a || !b || (a.visibility ?? 1) < 0.35 || (b.visibility ?? 1) < 0.35) continue;
        ctx.beginPath();
        ctx.moveTo(a.x * width, a.y * height);
        ctx.lineTo(b.x * width, b.y * height);
        ctx.stroke();
      }

      // Highlight active exercise's tracked 3-joint lever
      const [jA, jB, jC] = trackedJoints;
      const pA = landmarks[jA];
      const pB = landmarks[jB];
      const pC = landmarks[jC];
      if (pA && pB && pC) {
        ctx.lineWidth = 5;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(pA.x * width, pA.y * height);
        ctx.lineTo(pB.x * width, pB.y * height);
        ctx.lineTo(pC.x * width, pC.y * height);
        ctx.stroke();

        // Draw live degree badge at vertex joint pB
        const bx = pB.x * width;
        const by = pB.y * height;
        ctx.fillStyle = 'rgba(9, 9, 11, 0.85)';
        ctx.beginPath();
        ctx.roundRect(bx + 10, by - 16, 46, 24, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(`${angleDeg}°`, bx + 17, by + 1);
      }

      ctx.fillStyle = '#ffffff';
      for (let i = 11; i < landmarks.length; i++) {
        const lm = landmarks[i];
        if (!lm || (lm.visibility ?? 1) < 0.35) continue;
        const isTracked = i === jA || i === jB || i === jC;
        ctx.beginPath();
        ctx.arc(lm.x * width, lm.y * height, isTracked ? 6 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isTracked ? color : 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    },
    [],
  );

  const processLoop = useCallback(() => {
    const video = videoRef.current;
    const landmarker = landmarkerRef.current;
    if (!video || !landmarker) return;

    if (video.readyState >= 2 && !video.paused && !video.ended) {
      // If video looped or replayed from start, reset state so analysis is 100% deterministic
      if (mode === 'video' && video.currentTime < lastVideoTimeRef.current - 0.5) {
        stateRef.current = createInitialTrackerState();
        smoother2DRef.current.reset();
        motionWinRef.current = createMotionWindow();
        lastRepSpokenRef.current = 0;
      }
      if (mode === 'video') {
        lastVideoTimeRef.current = video.currentTime;
      }

      // Strictly monotonic integer timestamp required by MediaPipe detectForVideo
      const mpTs = Math.max(lastVideoTsRef.current + 1, Math.round(performance.now()));
      lastVideoTsRef.current = mpTs;
      // Deterministic video-time timestamp in video mode, wall-clock in live camera mode
      const evalTs = mode === 'video' ? Math.round(video.currentTime * 1000) : mpTs;

      try {
        const result = landmarker.detectForVideo(video, mpTs);
        const raw2D = (result.landmarks?.[0] ?? []) as Landmark[];

        if (raw2D.length >= 29) {
          const vw = video.videoWidth || 640;
          const vh = video.videoHeight || 480;
          const aspectRatio = vw / vh;
          const smoothed2D = smoother2DRef.current.smooth(raw2D, evalTs);
          const videoTimeSec = mode === 'video' ? Number(video.currentTime.toFixed(1)) : undefined;

          pushMotionSample(motionWinRef.current, smoothed2D, aspectRatio);
          const cls = classifyExercisePattern(motionWinRef.current);
          if (cls) setDetectedExercise(cls);

          const nextEval = evaluateFrame(
            activeProfile,
            smoothed2D,
            stateRef.current,
            evalTs,
            aspectRatio,
            videoTimeSec,
          );
          stateRef.current = nextEval.state;
          setEvalResult(nextEval);

          drawSkeleton(
            smoothed2D,
            STATUS_HEX[nextEval.statusColor],
            vw,
            vh,
            nextEval.trackedJoints,
            nextEval.primaryAngle,
          );

          if (nextEval.repCount > lastRepSpokenRef.current) {
            lastRepSpokenRef.current = nextEval.repCount;
            if (nextEval.faults.length > 0) {
              speak(`Rep ${nextEval.repCount}. ${nextEval.faults[0]}`, true);
            } else {
              speak(`${nextEval.repCount}`, true);
            }
          } else if (nextEval.faults.length > 0) {
            speak(nextEval.faults[0]);
          }
        }
      } catch {
        // Skip single-frame decode error during seek
      }
    }
    rafRef.current = requestAnimationFrame(processLoop);
  }, [activeProfile, drawSkeleton, mode, speak]);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.src = '';
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      rafRef.current = requestAnimationFrame(processLoop);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera access denied or unavailable: ${err.message}. Try "Upload Gym Video" mode instead!`
          : 'Camera unavailable.',
      );
    }
  }, [facingMode, processLoop, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [stopCamera, videoUrl]);

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setMode('video');
    stateRef.current = createInitialTrackerState();
    lastRepSpokenRef.current = 0;
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
  };

  useEffect(() => {
    if (mode === 'video' && videoUrl && videoRef.current && modelReady) {
      const vid = videoRef.current;
      vid.srcObject = null;
      vid.src = videoUrl;
      const onPlay = () => {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(processLoop);
      };
      vid.addEventListener('play', onPlay);
      return () => {
        vid.removeEventListener('play', onPlay);
      };
    }
  }, [mode, modelReady, processLoop, videoUrl]);

  const resetSet = () => {
    stateRef.current = createInitialTrackerState();
    smoother2DRef.current.reset();
    motionWinRef.current = createMotionWindow();
    lastVideoTimeRef.current = 0;
    lastRepSpokenRef.current = 0;
    setDetectedExercise(null);
    setEvalResult(evaluateFrame(activeProfile, [], stateRef.current, 0));
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  /**
   * Two-pass deterministic full-video analyzer:
   * Pass 1: Extracts pose landmarks across the clip & classifies the true exercise.
   * Pass 2: Evaluates every frame using the classified exercise & One Euro Filter.
   */
  const analyzeFullVideo = async () => {
    const video = videoRef.current;
    const landmarker = landmarkerRef.current;
    if (!video || !landmarker || !video.duration || Number.isNaN(video.duration)) return;

    video.pause();
    const duration = video.duration;
    const step = Math.max(0.06, Math.min(0.1, duration / 180));
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const aspectRatio = vw / vh;

    const samples: { tSec: number; landmarks: Landmark[] }[] = [];
    const win = createMotionWindow();
    setScanProgress(1);

    for (let t = 0; t <= duration; t += step) {
      video.currentTime = t;
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked, { once: true });
      });

      const mpTs = Math.max(lastVideoTsRef.current + 1, Math.round(performance.now()));
      lastVideoTsRef.current = mpTs;
      try {
        const res = landmarker.detectForVideo(video, mpTs);
        const raw2D = (res.landmarks?.[0] ?? []) as Landmark[];
        if (raw2D.length >= 29) {
          samples.push({ tSec: Number(t.toFixed(1)), landmarks: raw2D });
          pushMotionSample(win, raw2D, aspectRatio);
        }
      } catch {
        // skip bad frame
      }
      setScanProgress(Math.min(99, Math.round((t / duration) * 100)));
    }

    const cls = classifyExercisePattern(win);
    if (cls) {
      setDetectedExercise(cls);
      if (autoDetect && cls.confidence >= 70 && isMajorCategoryMismatch(activeProfile, cls.detectedProfile)) {
        setActiveProfile(cls.detectedProfile);
      }
    }

    const evalProfile =
      autoDetect && cls && cls.confidence >= 70 && isMajorCategoryMismatch(activeProfile, cls.detectedProfile)
        ? cls.detectedProfile
        : activeProfile;

    const smoother = new LandmarkSmoother();
    let st = createInitialTrackerState();
    let finalEval = evaluateFrame(evalProfile, [], st, 0, aspectRatio);

    for (const s of samples) {
      const evalTs = Math.round(s.tSec * 1000);
      const smoothed = smoother.smooth(s.landmarks, evalTs);
      finalEval = evaluateFrame(evalProfile, smoothed, st, evalTs, aspectRatio, s.tSec);
      st = finalEval.state;
    }

    stateRef.current = st;
    setEvalResult(finalEval);
    setScanProgress(null);
    video.currentTime = 0;
  };

  /**
   * Optional Deep AI Vision Critique: captures 4 keyframes from the uploaded video
   * and asks Gemini Vision to inspect dumbbells/barbell, grip, bench angle, and form.
   */
  const runDeepVisionCritique = async () => {
    const video = videoRef.current;
    if (!video || !visionKey.trim() || !video.duration) return;

    localStorage.setItem('formpulse_gemini_key', visionKey.trim());
    setVisionLoading(true);
    setVisionCritique(null);
    video.pause();

    try {
      const offscreen = document.createElement('canvas');
      offscreen.width = 480;
      offscreen.height = Math.round((480 * (video.videoHeight || 480)) / (video.videoWidth || 640));
      const ctx = offscreen.getContext('2d');
      const framesB64: string[] = [];

      for (const frac of [0.15, 0.4, 0.65, 0.85]) {
        video.currentTime = video.duration * frac;
        await new Promise<void>((resolve) => {
          video.addEventListener('seeked', () => resolve(), { once: true });
        });
        ctx?.drawImage(video, 0, 0, offscreen.width, offscreen.height);
        framesB64.push(offscreen.toDataURL('image/jpeg', 0.75).split(',')[1]);
      }

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(visionKey.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `You are an expert strength & hypertrophy coach. The user selected "${exercise.name}". Look at these 4 sequential frames from their set. 1) Confirm what exercise and equipment you actually see. 2) Rate their form (bar/dumbbell path, elbow/knee alignment, depth/ROM, symmetry). 3) Give 2-3 specific, actionable form fixes (or praise what looks clean). Keep it concise.`,
                  },
                  ...framesB64.map((data) => ({
                    inline_data: { mime_type: 'image/jpeg', data },
                  })),
                ],
              },
            ],
          }),
        },
      );

      const json = await resp.json();
      const text =
        json?.candidates?.[0]?.content?.parts?.[0]?.text ||
        json?.error?.message ||
        'Could not generate critique.';
      setVisionCritique(text);
    } catch (err) {
      setVisionCritique(err instanceof Error ? err.message : 'Vision request failed.');
    } finally {
      setVisionLoading(false);
    }
  };

  return (
    <div className="coach-panel">
      <div className="coach-header">
        <div>
          <span className="pill-badge">AI BIOMECHANICS COACH</span>
          <h3>{exercise.name}</h3>
          <p className="muted">
            Best Camera Angle: <strong>{exercise.recommendedCameraAngle}</strong> &nbsp;•&nbsp; Target Tempo:{' '}
            <strong>{exercise.tempo}</strong>
          </p>
        </div>
        <div className="coach-actions">
          <button
            type="button"
            className={`icon-btn ${voiceEnabled ? 'active' : ''}`}
            onClick={() => setVoiceEnabled((v) => !v)}
            title="Toggle Voice Coach"
          >
            {voiceEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            <span>{voiceEnabled ? 'Voice On' : 'Muted'}</span>
          </button>
          {onClose && (
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close camera coach">
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      <div className="mode-tabs">
        <button
          type="button"
          className={`tab-btn ${mode === 'camera' ? 'active' : ''}`}
          onClick={() => {
            setMode('camera');
            setVideoUrl(null);
          }}
        >
          <Camera size={16} /> Live Camera
        </button>
        <label className={`tab-btn ${mode === 'video' ? 'active' : ''}`} style={{ cursor: 'pointer' }}>
          <Upload size={16} /> Upload Gym Video
          <input type="file" accept="video/*" onChange={handleVideoUpload} hidden />
        </label>
        {mode === 'camera' && (
          <button
            type="button"
            className="tab-btn"
            onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
          >
            <FlipHorizontal size={16} /> {facingMode === 'user' ? 'Front Cam' : 'Rear Cam'}
          </button>
        )}
        <button
          type="button"
          className={`tab-btn ${showDemo ? 'active' : ''}`}
          onClick={() => setShowDemo((s) => !s)}
        >
          <Video size={16} /> {showDemo ? 'Hide Form Demo' : 'Reference Form Demo'}
        </button>
        <button
          type="button"
          className={`tab-btn ${autoDetect ? 'active' : ''}`}
          onClick={() => setAutoDetect((v) => !v)}
          title="Automatically identify exercise from movement"
        >
          Auto-Detect: {autoDetect ? 'ON' : 'OFF'}
        </button>
        {mode === 'video' && videoUrl && (
          <>
            <button
              type="button"
              className="primary-btn"
              disabled={!modelReady || scanProgress !== null}
              onClick={analyzeFullVideo}
            >
              {scanProgress !== null ? `Scanning ${scanProgress}%...` : 'Analyze Full Video'}
            </button>
            <button
              type="button"
              className={`tab-btn ${showVisionBox ? 'active' : ''}`}
              onClick={() => setShowVisionBox((v) => !v)}
            >
              AI Vision Critique
            </button>
          </>
        )}
      </div>

      {showVisionBox && mode === 'video' && videoUrl && (
        <div className="preview-box" style={{ marginBottom: '12px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="password"
              className="text-input"
              placeholder="Optional Gemini API Key (saved locally)"
              value={visionKey}
              onChange={(e) => setVisionKey(e.target.value)}
              style={{ flex: 1, minWidth: '200px' }}
            />
            <button
              type="button"
              className="primary-btn"
              disabled={!visionKey.trim() || visionLoading}
              onClick={runDeepVisionCritique}
            >
              {visionLoading ? 'Analyzing Frames...' : 'Inspect 4 Keyframes'}
            </button>
          </div>
          {visionCritique && (
            <p style={{ marginTop: '8px', whiteSpace: 'pre-wrap', fontSize: '0.84rem' }}>
              {visionCritique}
            </p>
          )}
        </div>
      )}

      {showDemo && (
        <div style={{ marginBottom: '12px' }}>
          <ExerciseFormDemo
            exerciseId={exercise.id}
            profile={exercise.biomechProfile}
            exerciseName={exercise.name}
          />
        </div>
      )}

      {modelError && <div className="alert error">{modelError}</div>}
      {cameraError && <div className="alert warn">{cameraError}</div>}
      {detectedExercise &&
        detectedExercise.detectedProfile !== activeProfile &&
        isMajorCategoryMismatch(activeProfile, detectedExercise.detectedProfile) && (
        <div className="alert warn" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span>
            Detected movement looks like <strong>{detectedExercise.label}</strong> ({detectedExercise.confidence}% match) — currently checking <strong>{activeProfile.replace('_', ' ')}</strong>.
          </span>
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              const nextProf = detectedExercise.detectedProfile;
              setActiveProfile(nextProf);
              stateRef.current = createInitialTrackerState();
              smoother2DRef.current.reset();
              lastRepSpokenRef.current = 0;
              setEvalResult(evaluateFrame(nextProf, [], stateRef.current, 0));
            }}
          >
            Switch to {detectedExercise.label}
          </button>
        </div>
      )}
      {evalResult.cameraGuidance && (cameraActive || mode === 'video') && (
        <div className="alert warn">{evalResult.cameraGuidance}</div>
      )}

      <div className="video-stage">
        <video
          ref={videoRef}
          playsInline
          controls={mode === 'video'}
          muted={mode === 'camera'}
          className="coach-video"
          onPlay={() => {
            if (mode === 'video' && videoRef.current && videoRef.current.currentTime < 0.35) {
              stateRef.current = createInitialTrackerState();
              smoother2DRef.current.reset();
              motionWinRef.current = createMotionWindow();
              lastVideoTimeRef.current = 0;
              lastRepSpokenRef.current = 0;
              setEvalResult(evaluateFrame(activeProfile, [], stateRef.current, 0));
            }
          }}
        />
        <canvas ref={canvasRef} className="coach-canvas" />

        <div className="hud-overlay">
          <div className="hud-stat">
            <span className="hud-lbl">REPS</span>
            <span className="hud-val">{evalResult.repCount}</span>
          </div>
          <div className="hud-stat">
            <span className="hud-lbl">FORM</span>
            <span className={`hud-val text-${evalResult.statusColor}`}>{evalResult.formScore}%</span>
          </div>
          <div className="hud-stat">
            <span className="hud-lbl">ANGLE</span>
            <span className="hud-val">{evalResult.primaryAngle}°</span>
          </div>
          <div className="hud-stat">
            <span className="hud-lbl">PHASE</span>
            <span className="hud-val small">{evalResult.phase.replace('_', ' ').toUpperCase()}</span>
          </div>
        </div>

        {!cameraActive && mode === 'camera' && (
          <div className="stage-placeholder">
            <Video size={36} />
            <p>
              {modelReady
                ? `Place phone at ${exercise.recommendedCameraAngle} so your full body is visible.`
                : 'Loading MediaPipe Pose AI model...'}
            </p>
            <button
              type="button"
              className="primary-btn"
              disabled={!modelReady}
              onClick={startCamera}
            >
              <Camera size={16} /> Start Live Form Check
            </button>
          </div>
        )}
      </div>

      <div className={`feedback-bar border-${evalResult.statusColor}`}>
        {evalResult.faults.length === 0 ? (
          <div className="fb-good">
            <CheckCircle2 size={18} />
            <span>
              Clean mechanics!{' '}
              {evalResult.eccentricMs > 0
                ? `Last lowering: ${(evalResult.eccentricMs / 1000).toFixed(1)}s`
                : 'Keep lowering controlled (2–3s).'}
            </span>
          </div>
        ) : (
          <div className="fb-warn">
            <strong>Form Cue:</strong> {evalResult.faults.join(' • ')}
          </div>
        )}
      </div>

      {evalResult.state.repHistory.length > 0 && (
        <div className="rep-breakdown">
          {evalResult.state.repHistory.map((r) => (
            <button
              key={r.repNumber}
              type="button"
              className={`rep-pill ${r.clean ? 'clean' : 'fault'}`}
              title={
                r.videoTimeSec !== undefined
                  ? `Jump to ${r.videoTimeSec}s in video`
                  : undefined
              }
              onClick={() => {
                if (r.videoTimeSec !== undefined && videoRef.current) {
                  videoRef.current.currentTime = Math.max(0, r.videoTimeSec - 1.5);
                  videoRef.current.play().catch(() => {});
                }
              }}
            >
              R{r.repNumber}: {(r.eccentricMs / 1000).toFixed(1)}s • {r.minAngle}°–{r.maxAngle}°
              {r.videoTimeSec !== undefined && ` @ ${r.videoTimeSec}s`}
              {!r.clean && ` (${r.faults[0]})`}
            </button>
          ))}
        </div>
      )}

      <div className="coach-footer">
        {cameraActive && (
          <button type="button" className="secondary-btn" onClick={stopCamera}>
            Stop Camera
          </button>
        )}
        <button type="button" className="secondary-btn" onClick={resetSet}>
          <RotateCcw size={15} /> Reset Set
        </button>
        <button
          type="button"
          className="primary-btn"
          onClick={() => {
            const faults = Array.from(
              new Set(evalResult.state.repHistory.flatMap((r) => r.faults)),
            );
            onSaveSet(evalResult.repCount || exercise.repMin, evalResult.formScore, faults);
            resetSet();
          }}
        >
          <CheckCircle2 size={16} /> Save Set ({evalResult.repCount} reps • {evalResult.formScore}%)
        </button>
      </div>
    </div>
  );
}

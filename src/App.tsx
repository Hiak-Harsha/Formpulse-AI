import { Activity, Camera, Dumbbell, FolderSync } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { CameraCoach } from './components/CameraCoach';
import { RoutineManagerModal } from './components/RoutineManagerModal';
import { WorkoutView } from './components/WorkoutView';
import type { BodyMetricEntry, WorkoutSessionLog } from './engine/progression';
import { DEFAULT_ROUTINE, type RoutineProgram } from './engine/routineParser';

const LOGS_KEY = 'formpulse_workout_logs_v1';
const METRICS_KEY = 'formpulse_body_metrics_v1';
const ROUTINES_KEY = 'formpulse_custom_routines_v1';
const ACTIVE_ROUTINE_KEY = 'formpulse_active_routine_v1';

export function App() {
  const [tab, setTab] = useState<'workout' | 'camera' | 'analytics'>('workout');
  const [showRoutineModal, setShowRoutineModal] = useState(false);

  const [customRoutines, setCustomRoutines] = useState<RoutineProgram[]>(() => {
    try {
      const raw = localStorage.getItem(ROUTINES_KEY);
      return raw ? (JSON.parse(raw) as RoutineProgram[]) : [];
    } catch {
      return [];
    }
  });
  const [activeRoutineId, setActiveRoutineId] = useState<string>(() => {
    return localStorage.getItem(ACTIVE_ROUTINE_KEY) || DEFAULT_ROUTINE.id;
  });

  const routines = [DEFAULT_ROUTINE, ...customRoutines];
  const activeRoutine = routines.find((r) => r.id === activeRoutineId) ?? DEFAULT_ROUTINE;

  const [logs, setLogs] = useState<WorkoutSessionLog[]>(() => {
    try {
      const raw = localStorage.getItem(LOGS_KEY);
      return raw ? (JSON.parse(raw) as WorkoutSessionLog[]) : [];
    } catch {
      return [];
    }
  });
  const [metrics, setMetrics] = useState<BodyMetricEntry[]>(() => {
    try {
      const raw = localStorage.getItem(METRICS_KEY);
      return raw ? (JSON.parse(raw) as BodyMetricEntry[]) : [];
    } catch {
      return [];
    }
  });

  const allExercises = activeRoutine.days.flatMap((d) => d.exercises);
  const [quickExId, setQuickExId] = useState(allExercises[0]?.id ?? '');

  useEffect(() => {
    if (!allExercises.some((e) => e.id === quickExId) && allExercises[0]) {
      setQuickExId(allExercises[0].id);
    }
  }, [activeRoutine.id, allExercises, quickExId]);

  useEffect(() => {
    localStorage.setItem(LOGS_KEY, JSON.stringify(logs));
  }, [logs]);

  useEffect(() => {
    localStorage.setItem(METRICS_KEY, JSON.stringify(metrics));
  }, [metrics]);

  useEffect(() => {
    localStorage.setItem(ROUTINES_KEY, JSON.stringify(customRoutines));
  }, [customRoutines]);

  useEffect(() => {
    localStorage.setItem(ACTIVE_ROUTINE_KEY, activeRoutineId);
  }, [activeRoutineId]);

  const handleSaveSession = (session: WorkoutSessionLog) => {
    setLogs((prev) => [...prev, session]);
  };

  const handleAddMetric = (entry: BodyMetricEntry) => {
    setMetrics((prev) => {
      const filtered = prev.filter((m) => m.dateIso !== entry.dateIso);
      return [...filtered, entry];
    });
  };

  const quickExercise = allExercises.find((e) => e.id === quickExId) ?? allExercises[0];

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div className="brand">
          <div className="brand-mark">
            <div className="brand-dot" />
          </div>
          <div>
            <h1>FormPulse AI</h1>
            <span>{activeRoutine.name}</span>
          </div>
        </div>
        <nav className="nav-tabs">
          <button
            type="button"
            className="routine-switch-btn"
            onClick={() => setShowRoutineModal(true)}
            title="Upload or Switch Routine"
          >
            <FolderSync size={15} /> Routines
          </button>
          <button
            type="button"
            className={tab === 'workout' ? 'active' : ''}
            onClick={() => setTab('workout')}
          >
            <Dumbbell size={16} /> Workout
          </button>
          <button
            type="button"
            className={tab === 'camera' ? 'active' : ''}
            onClick={() => setTab('camera')}
          >
            <Camera size={16} /> Camera Coach
          </button>
          <button
            type="button"
            className={tab === 'analytics' ? 'active' : ''}
            onClick={() => setTab('analytics')}
          >
            <Activity size={16} /> Progress
          </button>
        </nav>
      </header>

      {showRoutineModal && (
        <RoutineManagerModal
          routines={routines}
          activeRoutineId={activeRoutine.id}
          onSelectRoutine={setActiveRoutineId}
          onAddRoutine={(r) => setCustomRoutines((prev) => [...prev, r])}
          onDeleteRoutine={(id) => {
            setCustomRoutines((prev) => prev.filter((r) => r.id !== id));
            if (activeRoutineId === id) setActiveRoutineId(DEFAULT_ROUTINE.id);
          }}
          onClose={() => setShowRoutineModal(false)}
        />
      )}

      <main className="main-content">
        {tab === 'workout' && (
          <WorkoutView
            routine={activeRoutine}
            logs={logs}
            onSaveSession={handleSaveSession}
          />
        )}

        {tab === 'camera' && quickExercise && (
          <div className="standalone-coach">
            <div className="coach-picker">
              <label>
                Select Exercise to Analyze:
                <select value={quickExId} onChange={(e) => setQuickExId(e.target.value)}>
                  {activeRoutine.days.map((day, idx) => (
                    <optgroup key={`${day.id}_${idx}`} label={day.title}>
                      {day.exercises.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            </div>
            <CameraCoach
              exercise={quickExercise}
              onSaveSet={(reps, formScore, faults) => {
                const today = new Date().toISOString().slice(0, 10);
                handleSaveSession({
                  id: `cam_${Date.now()}`,
                  dateIso: today,
                  dayId: 'camera_check',
                  sleepUnder6h: false,
                  entries: [
                    {
                      exerciseId: quickExercise.id,
                      exerciseName: quickExercise.name,
                      sets: [
                        {
                          setNumber: 1,
                          weightKg: quickExercise.defaultWeightKg,
                          reps,
                          rir: 2,
                          formScore,
                          faults,
                        },
                      ],
                    },
                  ],
                });
                setTab('analytics');
              }}
            />
          </div>
        )}

        {tab === 'analytics' && (
          <AnalyticsView
            routine={activeRoutine}
            logs={logs}
            metrics={metrics}
            onAddMetric={handleAddMetric}
            onImportData={(data) => {
              setLogs(data.logs);
              setMetrics(data.metrics);
            }}
          />
        )}
      </main>
    </div>
  );
}

export default App;

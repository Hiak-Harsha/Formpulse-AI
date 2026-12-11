import { Download, Scale, TrendingUp, Upload } from 'lucide-react';
import { useState } from 'react';
import type { MuscleGroup } from '../data/program';
import {
  compute7DayAverage,
  computeWeeklyFractionalVolume,
  computeWeeklyGainRate,
  type BodyMetricEntry,
  type WorkoutSessionLog,
} from '../engine/progression';
import type { RoutineProgram } from '../engine/routineParser';

interface AnalyticsViewProps {
  routine: RoutineProgram;
  logs: WorkoutSessionLog[];
  metrics: BodyMetricEntry[];
  onAddMetric: (entry: BodyMetricEntry) => void;
  onImportData: (data: { logs: WorkoutSessionLog[]; metrics: BodyMetricEntry[] }) => void;
}

const TARGET_WEEKLY_SETS: Record<MuscleGroup, number> = {
  Chest: 10,
  Back: 12,
  'Side Delts': 5,
  'Rear Delts': 6,
  'Front Delts': 4,
  Quads: 12,
  Hamstrings: 8,
  Glutes: 8,
  Biceps: 12,
  Triceps: 10,
  Calves: 6,
  'Abs & Obliques': 9,
};

export function AnalyticsView({ routine, logs, metrics, onAddMetric, onImportData }: AnalyticsViewProps) {
  const [weightInput, setWeightInput] = useState('61.5');
  const [waistInput, setWaistInput] = useState('');

  const avg7 = compute7DayAverage(metrics);
  const gainRate = computeWeeklyGainRate(metrics);
  const allExercises = routine.days.flatMap((d) => d.exercises);
  const todayIso = new Date().toISOString().slice(0, 10);
  const weeklyVol = computeWeeklyFractionalVolume(logs, allExercises, todayIso);

  const handleSaveMetric = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Number(weightInput);
    if (!w || w < 30) return;
    const waist = waistInput ? Number(waistInput) : undefined;
    onAddMetric({
      dateIso: todayIso,
      weightKg: w,
      waistCm: waist,
    });
    setWaistInput('');
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify({ logs, metrics }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `formpulse-backup-${todayIso}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.logs) && Array.isArray(parsed.metrics)) {
          onImportData(parsed);
        }
      } catch {
        // ignore invalid JSON
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="analytics-view">
      <div className="card-grid">
        <div className="panel-card">
          <div className="panel-head">
            <Scale size={18} />
            <h3>6-Pack &amp; Lean-Gain Tracker</h3>
          </div>
          <div className="stat-row">
            <div>
              <span className="muted-sm">7-Day Avg Weight</span>
              <div className="big-stat">{avg7 !== null ? `${avg7} kg` : '—'}</div>
            </div>
            <div>
              <span className="muted-sm">Weekly Rate</span>
              <div className="big-stat">
                {gainRate.rateKgPerWeek !== null
                  ? `${gainRate.rateKgPerWeek >= 0 ? '+' : ''}${gainRate.rateKgPerWeek} kg/wk`
                  : 'Need 8+ days'}
              </div>
            </div>
          </div>
          <p className="verdict-text">{gainRate.verdict}</p>

          <form className="metric-form" onSubmit={handleSaveMetric}>
            <label>
              Morning Weight (kg)
              <input
                type="number"
                step="0.1"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
              />
            </label>
            <label>
              Waist (cm, optional)
              <input
                type="number"
                step="0.5"
                placeholder="e.g. 74"
                value={waistInput}
                onChange={(e) => setWaistInput(e.target.value)}
              />
            </label>
            <button type="submit" className="primary-btn">
              Log Today
            </button>
          </form>
        </div>

        <div className="panel-card">
          <div className="panel-head">
            <TrendingUp size={18} />
            <h3>Weekly Fractional Volume (Last 7 Days)</h3>
          </div>
          <div className="vol-bars">
            {(Object.keys(TARGET_WEEKLY_SETS) as MuscleGroup[]).map((muscle) => {
              const current = weeklyVol[muscle] ?? 0;
              const target = TARGET_WEEKLY_SETS[muscle];
              const pct = Math.min(100, Math.round((current / target) * 100));
              return (
                <div key={muscle} className="vol-row">
                  <div className="vol-lbl">
                    <span>{muscle}</span>
                    <span>
                      {current} / {target} sets
                    </span>
                  </div>
                  <div className="vol-track">
                    <div className="vol-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="panel-card" style={{ marginTop: '16px' }}>
        <div className="panel-head spread">
          <h3>Recent Sessions ({logs.length})</h3>
          <div className="backup-btns">
            <button type="button" className="secondary-btn" onClick={handleExport}>
              <Download size={15} /> Export Backup
            </button>
            <label className="secondary-btn" style={{ cursor: 'pointer' }}>
              <Upload size={15} /> Import Backup
              <input type="file" accept="application/json" onChange={handleImport} hidden />
            </label>
          </div>
        </div>
        {logs.length === 0 ? (
          <p className="muted">No workouts logged yet. Complete a session in the Workout tab!</p>
        ) : (
          <div className="history-list">
            {[...logs]
              .reverse()
              .slice(0, 10)
              .map((session) => (
                <div key={session.id} className="history-item">
                  <div>
                    <strong>{session.dayId.replace('_', ' ').toUpperCase()}</strong>
                    <span className="muted"> • {session.dateIso}</span>
                    {session.sleepUnder6h && <span className="tag-warn">Sleep &lt;6h</span>}
                  </div>
                  <div className="muted-sm">
                    {session.entries.length} exercises •{' '}
                    {session.entries.reduce((acc, e) => acc + e.sets.length, 0)} sets logged
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

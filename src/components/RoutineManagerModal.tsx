import { FileUp, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { parseRoutineText, type RoutineProgram } from '../engine/routineParser';

interface RoutineManagerModalProps {
  routines: RoutineProgram[];
  activeRoutineId: string;
  onSelectRoutine: (id: string) => void;
  onAddRoutine: (routine: RoutineProgram) => void;
  onDeleteRoutine: (id: string) => void;
  onClose: () => void;
}

const PPL_TEMPLATE = `Day 1: Push (Chest, Shoulders, Triceps)
- Flat Barbell Bench Press: 3x6-8 @ 2 RIR
- Incline Dumbbell Press: 3x8-12 @ 1-2 RIR
- Cable Lateral Raise: 4x12-15 @ 0-1 RIR
- Overhead Cable Triceps Extension: 3x10-15 @ 0-1 RIR

Day 2: Pull (Back, Rear Delts, Biceps)
- Lat Pulldown: 3x8-12 @ 1-2 RIR
- Chest-Supported Row: 3x8-12 @ 1-2 RIR
- Face Pull: 3x12-15 @ 1 RIR
- Incline Dumbbell Curl: 3x10-14 @ 0-1 RIR

Day 3: Legs (Quads, Hams, Calves, Abs)
- High-Bar Back Squat: 3x6-10 @ 2 RIR
- Romanian Deadlift: 3x8-10 @ 2 RIR
- Seated Leg Curl: 3x10-15 @ 0-1 RIR
- Standing Calf Raise: 4x12-15 @ 0-1 RIR
- Hanging Leg Raise: 3x10-15 @ 1 RIR`;

export function RoutineManagerModal({
  routines,
  activeRoutineId,
  onSelectRoutine,
  onAddRoutine,
  onDeleteRoutine,
  onClose,
}: RoutineManagerModalProps) {
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<RoutineProgram | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!name) setName(file.name.replace(/\.[^.]+$/, ''));
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setText(content);
      try {
        setPreview(parseRoutineText(content, name || file.name.replace(/\.[^.]+$/, '')));
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not parse file.');
        setPreview(null);
      }
    };
    reader.readAsText(file);
  };

  const handleParsePreview = () => {
    try {
      const parsed = parseRoutineText(text, name || 'Custom Routine');
      setPreview(parsed);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse routine.');
      setPreview(null);
    }
  };

  const handleSave = () => {
    try {
      const parsed = preview ?? parseRoutineText(text, name || 'Custom Routine');
      onAddRoutine(parsed);
      onSelectRoutine(parsed.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse routine.');
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="routine-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card routine-modal">
        <div className="coach-header">
          <div>
            <span className="pill-badge">DYNAMIC ROUTINE ENGINE</span>
            <h3 id="routine-modal-title">Switch or Upload Any Workout Routine</h3>
            <p className="muted">
              Upload a `.txt`, `.md`, `.csv`, or `.json` plan — AI automatically maps every exercise to its camera form rules.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close routine manager">
            <X size={18} />
          </button>
        </div>

        <div className="saved-routines-list">
          {routines.map((r) => (
            <div
              key={r.id}
              className={`routine-choice ${r.id === activeRoutineId ? 'active' : ''}`}
            >
              <button
                type="button"
                className="routine-select-btn"
                onClick={() => {
                  onSelectRoutine(r.id);
                  onClose();
                }}
              >
                <div>
                  <strong>{r.name}</strong>
                  <span>{r.description}</span>
                </div>
                {r.id === activeRoutineId && <span className="active-tag">ACTIVE</span>}
              </button>
              {!r.isDefault && (
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={() => onDeleteRoutine(r.id)}
                  title="Delete routine"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="divider-line" />

        <div className="upload-section">
          <div className="upload-top">
            <input
              type="text"
              placeholder="Routine Name (e.g., Push Pull Legs)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="text-input"
            />
            <label className="secondary-btn" style={{ cursor: 'pointer' }}>
              <FileUp size={15} /> Upload File (.txt/.md/.csv/.json)
              <input type="file" accept=".txt,.md,.csv,.json" onChange={handleFile} hidden />
            </label>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setName('Push / Pull / Legs');
                setText(PPL_TEMPLATE);
                setPreview(parseRoutineText(PPL_TEMPLATE, 'Push / Pull / Legs'));
                setError(null);
              }}
            >
              <Sparkles size={15} /> Load PPL Example
            </button>
          </div>

          <textarea
            rows={7}
            className="routine-textarea"
            placeholder={`Paste any routine here, e.g.:\nDay 1: Push\n- Bench Press: 3x6-8 @ 2 RIR\n- Cable Lateral Raise: 3x12-15\n\nDay 2: Pull\n- Lat Pulldown: 3x8-12`}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />

          {error && <div className="alert error">{error}</div>}

          {preview && (
            <div className="preview-box">
              <strong>
                Detected {preview.days.length} Days •{' '}
                {preview.days.reduce((a, d) => a + d.exercises.length, 0)} Exercises:
              </strong>
              <div className="preview-chips">
                {preview.days.map((d) => (
                  <span key={d.title} className="preview-chip">
                    {d.shortName} ({d.exercises.length})
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="coach-footer">
            <button type="button" className="secondary-btn" onClick={handleParsePreview}>
              Preview Mapping
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={!text.trim()}
              onClick={handleSave}
            >
              <Plus size={16} /> Import &amp; Activate Routine
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

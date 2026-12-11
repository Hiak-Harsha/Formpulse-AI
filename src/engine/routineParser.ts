import {
  WORKOUT_DAYS,
  type BiomechProfile,
  type ExerciseSpec,
  type MuscleGroup,
  type WorkoutDay,
} from '../data/program';

export interface RoutineProgram {
  id: string;
  name: string;
  description: string;
  isDefault?: boolean;
  days: WorkoutDay[];
}

export const DEFAULT_ROUTINE: RoutineProgram = {
  id: 'default_upper_lower_4d',
  name: 'My 4-Day Upper/Lower (Verified)',
  description: '61.5 kg • Athletic Physique, 6-Pack & Balanced Structure',
  isDefault: true,
  days: WORKOUT_DAYS,
};

interface ExerciseHeuristic {
  keywords: string[];
  profile: BiomechProfile;
  primary: MuscleGroup[];
  secondary: MuscleGroup[];
  camera: string;
  tempo: string;
  rest: number;
  inc: number;
  howTo: string;
  mistakes: string;
}

const HEURISTICS: ExerciseHeuristic[] = [
  {
    keywords: ['squat', 'leg press', 'split squat', 'lunge', 'step-up', 'step up'],
    profile: 'squat',
    primary: ['Quads'],
    secondary: ['Glutes'],
    camera: 'Side or 45° Front-Side',
    tempo: '2-0-X-0',
    rest: 165,
    inc: 2.5,
    howTo: 'Brace 360°, lower controlled (2–3s) until hip crease is below parallel, drive through whole foot.',
    mistakes: 'Cutting depth high; knees caving inward; heels lifting.',
  },
  {
    keywords: ['rdl', 'romanian', 'deadlift', 'good morning', 'back extension', 'hinge'],
    profile: 'rdl',
    primary: ['Hamstrings', 'Glutes'],
    secondary: ['Back'],
    camera: 'Side (90°)',
    tempo: '3-1-X-0',
    rest: 165,
    inc: 2.5,
    howTo: 'Keep knees softly unlocked (~15°), push hips straight back until deep hamstring stretch, drive hips forward.',
    mistakes: 'Rounding lower back; bending knees into a squat; bar drifting away.',
  },
  {
    keywords: ['leg curl', 'hamstring curl', 'nordic'],
    profile: 'leg_curl',
    primary: ['Hamstrings'],
    secondary: [],
    camera: 'Side (90°)',
    tempo: '2-0-1-1',
    rest: 90,
    inc: 2.5,
    howTo: 'Ankle pad behind heels. Curl smoothly under seat, squeeze 1s, control back to full straight-leg stretch.',
    mistakes: 'Lifting hips off seat; slamming stack.',
  },
  {
    keywords: ['leg extension', 'sissy squat'],
    profile: 'leg_extension',
    primary: ['Quads'],
    secondary: [],
    camera: 'Side (90°)',
    tempo: '2-0-1-1',
    rest: 90,
    inc: 2.5,
    howTo: 'Align knee with pivot, pin hips to seat, extend smoothly to lockout, lower 2–3s.',
    mistakes: 'Swinging torso; snapping knees violently.',
  },
  {
    keywords: ['calf', 'calves', 'gastroc', 'soleus'],
    profile: 'calf_raise',
    primary: ['Calves'],
    secondary: [],
    camera: 'Side (90°)',
    tempo: '2-2-1-1',
    rest: 75,
    inc: 2.5,
    howTo: 'Lower heels slowly into deep stretch, pause 1–2s at bottom, drive up onto big toes.',
    mistakes: 'Bouncing out of bottom; bending knees.',
  },
  {
    keywords: ['lateral raise', 'side raise', 'upright row'],
    profile: 'lateral_raise',
    primary: ['Side Delts'],
    secondary: [],
    camera: 'Front (0°)',
    tempo: '2-0-1-0',
    rest: 60,
    inc: 1.25,
    howTo: 'Sweep arms out in 20–30° scapular plane to shoulder height, thumbs level/up, lower 2–3s.',
    mistakes: 'Shrugging traps; swinging hips.',
  },
  {
    keywords: ['face pull', 'reverse pec', 'rear delt', 'reverse fly'],
    profile: 'row',
    primary: ['Rear Delts'],
    secondary: ['Back'],
    camera: 'Side (90°)',
    tempo: '2-0-1-1',
    rest: 60,
    inc: 2.5,
    howTo: 'Pull toward forehead/upper chest while rotating thumbs back and squeezing rear delts.',
    mistakes: 'Pulling too low; leaning back excessively.',
  },
  {
    keywords: ['overhead press', 'shoulder press', 'ohp', 'military press', 'arnold'],
    profile: 'press',
    primary: ['Front Delts'],
    secondary: ['Triceps'],
    camera: '45° Front-Side',
    tempo: '2-1-X-0',
    rest: 135,
    inc: 2.5,
    howTo: 'Brace core, keep elbows slightly in front of torso, press smoothly overhead without flaring ribs.',
    mistakes: 'Excessive lower-back arch; cutting bottom ROM.',
  },
  {
    keywords: ['bench', 'chest press', 'incline', 'push-up', 'pushup', 'dip', 'fly', 'flye', 'pec deck'],
    profile: 'press',
    primary: ['Chest'],
    secondary: ['Triceps', 'Front Delts'],
    camera: '45° Front-Side',
    tempo: '2-1-X-0',
    rest: 135,
    inc: 2.5,
    howTo: 'Retract shoulder blades, tuck elbows ~45°, lower 2–3s to deep stretch, pause 0.5–1s, press powerfully.',
    mistakes: 'Flaring elbows to 90°; bouncing at bottom.',
  },
  {
    keywords: ['pulldown', 'pull-up', 'pullup', 'chin-up', 'chinup'],
    profile: 'pulldown',
    primary: ['Back'],
    secondary: ['Biceps'],
    camera: '45° Back-Side',
    tempo: '2-1-X-0',
    rest: 120,
    inc: 2.5,
    howTo: 'Depress shoulders first, drive elbows down toward hips to upper chest, control up to full overhead stretch.',
    mistakes: 'Swinging torso; shrugging shoulders.',
  },
  {
    keywords: ['row', 'pullover'],
    profile: 'row',
    primary: ['Back'],
    secondary: ['Biceps', 'Rear Delts'],
    camera: 'Side (90°)',
    tempo: '2-0-X-1',
    rest: 120,
    inc: 2.5,
    howTo: 'Pull elbows back ~45°, squeeze shoulder blades 1s, lower slowly (2–3s) for full stretch.',
    mistakes: 'Shrugging traps; rocking lower back.',
  },
  {
    keywords: ['curl', 'bicep', 'hammer', 'preacher'],
    profile: 'curl',
    primary: ['Biceps'],
    secondary: [],
    camera: 'Side (90°)',
    tempo: '2-0-1-0',
    rest: 60,
    inc: 1,
    howTo: 'Pin elbows at sides, curl to full flexion, lower 2–3s to full straight-arm stretch.',
    mistakes: 'Swinging elbows forward; cutting bottom extension.',
  },
  {
    keywords: ['tricep', 'skullcrusher', 'pushdown', 'extension'],
    profile: 'triceps_overhead',
    primary: ['Triceps'],
    secondary: [],
    camera: 'Side (90°)',
    tempo: '2-1-1-0',
    rest: 60,
    inc: 2.5,
    howTo: 'Keep upper arms fixed, lower slowly for deep triceps stretch, extend smoothly to lockout.',
    mistakes: 'Moving upper arms; flaring elbows.',
  },
  {
    keywords: ['crunch', 'leg raise', 'ab ', 'abs', 'plank', 'rollout', 'woodchopper', 'carry', 'pallof', 'oblique'],
    profile: 'abs_flexion',
    primary: ['Abs & Obliques'],
    secondary: [],
    camera: 'Side (90°)',
    tempo: '2-0-1-1',
    rest: 60,
    inc: 2.5,
    howTo: 'Flex spine by curling ribs toward pelvis (or pelvis toward ribs), exhale hard, control return 2s.',
    mistakes: 'Swinging momentum; hinging only at hips.',
  },
];

export function inferExerciseSpec(
  rawName: string,
  sets: number,
  repMin: number,
  repMax: number,
  rirTarget: string,
  idx: number,
): ExerciseSpec {
  const lower = rawName.toLowerCase();
  const matched =
    HEURISTICS.find((h) => h.keywords.some((kw) => lower.includes(kw))) ?? HEURISTICS[8];

  const isIsolation =
    matched.profile === 'lateral_raise' ||
    matched.profile === 'curl' ||
    matched.profile === 'triceps_overhead' ||
    matched.profile === 'calf_raise' ||
    matched.profile === 'leg_extension' ||
    matched.profile === 'leg_curl' ||
    matched.profile === 'abs_flexion';

  return {
    id: `custom_${idx}_${lower.replace(/[^a-z0-9]+/g, '_').slice(0, 24)}`,
    name: rawName.trim(),
    sets,
    repMin,
    repMax,
    rirTarget: rirTarget || (isIsolation ? '0–1 RIR' : '1–2 RIR'),
    restSeconds: matched.rest,
    tempo: matched.tempo,
    startingWeightLabel: 'Pick weight hitting middle of rep range @ 1–2 RIR',
    defaultWeightKg: 20,
    incrementKg: matched.inc,
    primaryMuscles: matched.primary,
    secondaryMuscles: matched.secondary,
    biomechProfile: matched.profile,
    recommendedCameraAngle: matched.camera,
    howTo: matched.howTo,
    mistakes: matched.mistakes,
    precaution: 'Stop immediately if you feel sharp joint pain.',
    alternatives: [],
    isIsolation,
  };
}

const DAY_IDS: WorkoutDay['id'][] = ['upper_a', 'lower_a', 'upper_b', 'lower_b', 'sat_finisher'];

/**
 * Parses arbitrary workout plans from text, Markdown, CSV, or JSON into a dynamic RoutineProgram.
 */
export function parseRoutineText(rawText: string, customName = 'Uploaded Custom Routine'): RoutineProgram {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Routine text is empty.');
  }

  // Try JSON import first if it looks like JSON
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && Array.isArray(parsed.days) && parsed.days.length > 0) {
        return {
          id: `routine_${Date.now()}`,
          name: parsed.name || customName,
          description: parsed.description || `${parsed.days.length}-Day Custom Routine`,
          days: parsed.days,
        };
      }
    } catch {
      // Fall through to text parser
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const dayBuckets: { title: string; lines: string[] }[] = [];
  const dayHeaderRe =
    /^(?:#{1,4}\s*)?(?:day\s*\d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|push|pull|legs|upper|lower|full\s*body|chest|back|arms|shoulders)\b[:\s\-–—]*(.*)$/i;

  for (const line of lines) {
    // Clean markdown bullets/numbers
    const cleaned = line.replace(/^[-*•]\s*/, '').replace(/^\*\*(.+)\*\*$/, '$1');
    const isDayHeader =
      dayHeaderRe.test(cleaned) && !/\d+\s*[×xX*]\s*\d+/.test(cleaned);

    if (isDayHeader) {
      dayBuckets.push({ title: cleaned.replace(/^#+\s*/, ''), lines: [] });
    } else {
      if (dayBuckets.length === 0) {
        dayBuckets.push({ title: 'Day 1 — Custom Session', lines: [] });
      }
      dayBuckets[dayBuckets.length - 1].lines.push(cleaned);
    }
  }

  const days: WorkoutDay[] = dayBuckets
    .map((bucket, dIdx) => {
      const exercises: ExerciseSpec[] = [];

      bucket.lines.forEach((rawLine, eIdx) => {
        // Ignore pure notes/comments
        if (/^(?:note|warm-?up|rest|cardio)\s*:/i.test(rawLine) && !/\d+\s*[×xX*]\s*\d+/.test(rawLine)) {
          return;
        }

        // Match patterns like: "Bench Press: 3x8-12 @ 2 RIR" or "Squat - 4 sets of 6-8" or "CSV: Squat,3,6,10"
        const csvMatch = rawLine.match(/^([^,]+),\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*(\d+))?/);
        const setRepMatch = rawLine.match(
          /(\d+)\s*(?:sets?\s*(?:of|x|×)|[×xX*])\s*(\d+)(?:\s*[-–to]+\s*(\d+))?/i,
        );
        const rirMatch = rawLine.match(/(\d+(?:\s*[-–]\s*\d+)?\s*(?:RIR|RPE))/i);

        let name = rawLine;
        let sets = 3;
        let repMin = 8;
        let repMax = 12;

        if (csvMatch) {
          name = csvMatch[1];
          sets = Number(csvMatch[2]) || 3;
          repMin = Number(csvMatch[3]) || 8;
          repMax = Number(csvMatch[4]) || repMin;
        } else if (setRepMatch) {
          sets = Number(setRepMatch[1]) || 3;
          repMin = Number(setRepMatch[2]) || 8;
          repMax = Number(setRepMatch[3]) || repMin;
          name = rawLine
            .slice(0, setRepMatch.index)
            .replace(/^\d+[.)]\s*/, '')
            .replace(/[:\-–—|]+$/, '')
            .trim();
        } else {
          name = rawLine.replace(/^\d+[.)]\s*/, '').replace(/[:\-–—|]+$/, '').trim();
        }

        if (!name || name.length < 2) return;

        exercises.push(
          inferExerciseSpec(
            name,
            sets,
            repMin,
            repMax,
            rirMatch ? rirMatch[1].toUpperCase() : '',
            dIdx * 100 + eIdx,
          ),
        );
      });

      return {
        id: DAY_IDS[dIdx % DAY_IDS.length],
        shortName: bucket.title.split(/[:\-–—(]/)[0].trim().slice(0, 14) || `Day ${dIdx + 1}`,
        title: bucket.title,
        scheduleDay: `Day ${dIdx + 1}`,
        focus: `${exercises.length} exercises • Dynamic AI Form Mapping`,
        estMinutes: Math.max(30, exercises.length * 10),
        exercises,
      };
    })
    .filter((d) => d.exercises.length > 0);

  if (days.length === 0) {
    throw new Error('Could not detect any exercises. Try listing one exercise per line, e.g. "Bench Press: 3x8-12".');
  }

  return {
    id: `routine_${Date.now()}`,
    name: customName.trim() || 'Uploaded Routine',
    description: `${days.length}-Day Dynamic Routine (${days.reduce((a, d) => a + d.exercises.length, 0)} exercises)`,
    days,
  };
}

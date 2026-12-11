import type { ExerciseSpec, MuscleGroup } from '../data/program';

export interface LoggedSet {
  setNumber: number;
  weightKg: number;
  reps: number;
  rir: number;
  formScore?: number; // 0-100 from camera coach (optional)
  faults?: string[];
}

export interface WorkoutSessionLog {
  id: string;
  dateIso: string; // YYYY-MM-DD
  dayId: string;
  sleepUnder6h: boolean;
  entries: {
    exerciseId: string;
    exerciseName: string;
    sets: LoggedSet[];
  }[];
}

export interface BodyMetricEntry {
  dateIso: string; // YYYY-MM-DD
  weightKg: number;
  waistCm?: number;
}

export interface ProgressionRecommendation {
  status: 'increase_weight' | 'hold_and_add_reps' | 'hold_fix_form' | 'reduce_or_deload';
  nextWeightKg: number;
  headline: string;
  detail: string;
}

export function evaluateSetProgression(
  exercise: ExerciseSpec,
  sets: LoggedSet[],
  sleepUnder6h: boolean,
): ProgressionRecommendation {
  if (sets.length === 0) {
    return {
      status: 'hold_and_add_reps',
      nextWeightKg: exercise.defaultWeightKg,
      headline: `Start at ${exercise.defaultWeightKg} kg`,
      detail: `Aim for ${exercise.repMin}–${exercise.repMax} reps at ${sleepUnder6h ? '2–3 RIR (low sleep)' : exercise.rirTarget}.`,
    };
  }

  const lastWeight = sets[sets.length - 1].weightKg;
  const allHitMax = sets.length >= exercise.sets && sets.every((s) => s.reps >= exercise.repMax);
  const anyBelowMin = sets.some((s) => s.reps < exercise.repMin);

  const scoredSets = sets.filter((s) => typeof s.formScore === 'number');
  const avgFormScore =
    scoredSets.length > 0
      ? Math.round(scoredSets.reduce((acc, s) => acc + (s.formScore ?? 100), 0) / scoredSets.length)
      : 100;

  if (anyBelowMin && !sleepUnder6h) {
    const reduced = Math.max(0, Math.round((lastWeight * 0.9) / 1.25) * 1.25);
    return {
      status: 'reduce_or_deload',
      nextWeightKg: reduced,
      headline: `Load too heavy — drop to ${reduced} kg`,
      detail: `Reps fell below ${exercise.repMin}. Lower weight ~10% so you hit ${exercise.repMin}–${exercise.repMax} clean reps.`,
    };
  }

  if (allHitMax && avgFormScore < 85) {
    return {
      status: 'hold_fix_form',
      nextWeightKg: lastWeight,
      headline: `Hold ${lastWeight} kg — clean up form (${avgFormScore}%)`,
      detail: `You hit ${exercise.repMax} reps, but camera form score was under 85%. Repeat ${lastWeight} kg until form is >=85%.`,
    };
  }

  if (allHitMax && avgFormScore >= 85) {
    const nextW = Number((lastWeight + exercise.incrementKg).toFixed(2));
    return {
      status: 'increase_weight',
      nextWeightKg: nextW,
      headline: `Add +${exercise.incrementKg} kg next session -> ${nextW} kg`,
      detail: `All ${sets.length} sets hit ${exercise.repMax} reps cleanly (${avgFormScore}% form). Level up!`,
    };
  }

  return {
    status: 'hold_and_add_reps',
    nextWeightKg: lastWeight,
    headline: `Keep ${lastWeight} kg — add 1–2 reps`,
    detail: `Build all ${exercise.sets} sets up to ${exercise.repMax} reps cleanly before adding +${exercise.incrementKg} kg.`,
  };
}

export function compute7DayAverage(entries: BodyMetricEntry[]): number | null {
  if (entries.length === 0) return null;
  const sorted = [...entries].sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  const recent = sorted.slice(0, 7);
  const avg = recent.reduce((sum, e) => sum + e.weightKg, 0) / recent.length;
  return Number(avg.toFixed(2));
}

export function computeWeeklyGainRate(entries: BodyMetricEntry[]): {
  rateKgPerWeek: number | null;
  verdict: string;
} {
  if (entries.length < 8) {
    return {
      rateKgPerWeek: null,
      verdict: 'Log at least 8 morning weigh-ins to calculate your 7-day rolling gain rate.',
    };
  }
  const sorted = [...entries].sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  const thisWeek = sorted.slice(0, 7).reduce((s, e) => s + e.weightKg, 0) / 7;
  const prevWeek = sorted.slice(7, 14).reduce((s, e) => s + e.weightKg, 0) / Math.min(7, sorted.slice(7, 14).length);
  const diff = Number((thisWeek - prevWeek).toFixed(2));

  if (diff > 0.4) {
    return {
      rateKgPerWeek: diff,
      verdict: `Gaining +${diff} kg/wk (too fast for 6-pack visibility — trim 150–200 kcal/day).`,
    };
  }
  if (diff >= 0.15) {
    return {
      rateKgPerWeek: diff,
      verdict: `Gaining +${diff} kg/wk — ideal lean-gain sweet spot (0.15–0.30 kg/wk)!`,
    };
  }
  if (diff >= 0) {
    return {
      rateKgPerWeek: diff,
      verdict: `Weight nearly flat (+${diff} kg/wk). Add ~200 kcal/day if strength stalls.`,
    };
  }
  return {
    rateKgPerWeek: diff,
    verdict: `Losing ${diff} kg/wk — great for cutting, or add +250 kcal/day to lean-bulk.`,
  };
}

export function computeWeeklyFractionalVolume(
  logs: WorkoutSessionLog[],
  allExercises: ExerciseSpec[],
  referenceDateIso: string,
): Record<MuscleGroup, number> {
  const volume: Record<MuscleGroup, number> = {
    Chest: 0,
    Back: 0,
    'Side Delts': 0,
    'Rear Delts': 0,
    'Front Delts': 0,
    Quads: 0,
    Hamstrings: 0,
    Glutes: 0,
    Biceps: 0,
    Triceps: 0,
    Calves: 0,
    'Abs & Obliques': 0,
  };

  const refTime = new Date(referenceDateIso).getTime();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const exMap = new Map(allExercises.map((e) => [e.id, e]));

  for (const session of logs) {
    const t = new Date(session.dateIso).getTime();
    if (Number.isNaN(t) || refTime - t > sevenDaysMs || t > refTime) continue;

    for (const entry of session.entries) {
      const spec = exMap.get(entry.exerciseId);
      if (!spec) continue;
      const setCount = entry.sets.length;
      for (const m of spec.primaryMuscles) {
        volume[m] += setCount;
      }
      for (const m of spec.secondaryMuscles) {
        volume[m] += setCount * 0.5;
      }
    }
  }

  return volume;
}

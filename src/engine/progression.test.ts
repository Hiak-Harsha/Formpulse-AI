import { describe, expect, it } from 'vitest';
import { WORKOUT_DAYS } from '../data/program';
import {
  compute7DayAverage,
  computeWeeklyFractionalVolume,
  computeWeeklyGainRate,
  evaluateSetProgression,
} from './progression';

describe('progression engine', () => {
  const flatPress = WORKOUT_DAYS[0].exercises[0]; // 3 x 6-10, +2.5 kg

  it('recommends +2.5 kg when all sets hit repMax with >=85% form', () => {
    const rec = evaluateSetProgression(
      flatPress,
      [
        { setNumber: 1, weightKg: 35, reps: 10, rir: 2, formScore: 100 },
        { setNumber: 2, weightKg: 35, reps: 10, rir: 2, formScore: 90 },
        { setNumber: 3, weightKg: 35, reps: 10, rir: 1, formScore: 90 },
      ],
      false,
    );
    expect(rec.status).toBe('increase_weight');
    expect(rec.nextWeightKg).toBe(37.5);
  });

  it('holds weight when reps hit repMax but camera formScore < 85%', () => {
    const rec = evaluateSetProgression(
      flatPress,
      [
        { setNumber: 1, weightKg: 35, reps: 10, rir: 2, formScore: 70 },
        { setNumber: 2, weightKg: 35, reps: 10, rir: 2, formScore: 75 },
        { setNumber: 3, weightKg: 35, reps: 10, rir: 1, formScore: 70 },
      ],
      false,
    );
    expect(rec.status).toBe('hold_fix_form');
    expect(rec.nextWeightKg).toBe(35);
  });

  it('calculates 7-day rolling weight average and lean-gain rate', () => {
    const entries = [
      // Week 1 avg = 61.5
      ...Array.from({ length: 7 }, (_, i) => ({
        dateIso: `2026-12-0${i + 1}`,
        weightKg: 61.5,
      })),
      // Week 2 avg = 61.75 (+0.25 kg/wk)
      ...Array.from({ length: 7 }, (_, i) => ({
        dateIso: `2026-12-${String(i + 8).padStart(2, '0')}`,
        weightKg: 61.75,
      })),
    ];
    expect(compute7DayAverage(entries)).toBe(61.75);
    const rate = computeWeeklyGainRate(entries);
    expect(rate.rateKgPerWeek).toBe(0.25);
    expect(rate.verdict).toContain('ideal lean-gain sweet spot');
  });

  it('computes weekly fractional volume accurately across a full week', () => {
    const allEx = WORKOUT_DAYS.flatMap((d) => d.exercises);
    const logs = WORKOUT_DAYS.map((day, idx) => ({
      id: day.id,
      dateIso: `2026-12-${String(idx + 5).padStart(2, '0')}`,
      dayId: day.id,
      sleepUnder6h: false,
      entries: day.exercises.map((ex) => ({
        exerciseId: ex.id,
        exerciseName: ex.name,
        sets: Array.from({ length: ex.sets }, (_, i) => ({
          setNumber: i + 1,
          weightKg: ex.defaultWeightKg,
          reps: ex.repMin,
          rir: 2,
        })),
      })),
    }));

    const vol = computeWeeklyFractionalVolume(logs, allEx, '2026-12-11');
    expect(vol.Chest).toBe(10);
    expect(vol.Back).toBe(15); // 12 direct + 3 face pull * 0.5 + 3 RDL * 0.5
    expect(vol['Side Delts']).toBe(5);
    expect(vol.Hamstrings).toBe(8);
    expect(vol.Calves).toBe(6);
  });
});

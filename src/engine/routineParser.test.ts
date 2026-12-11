import { describe, expect, it } from 'vitest';
import { parseRoutineText } from './routineParser';

describe('dynamic routine parser', () => {
  it('parses a multi-day Push/Pull/Legs routine and maps biomech profiles', () => {
    const sample = `
Day 1: Push
- Barbell Bench Press: 3x6-8 @ 2 RIR
- Overhead Press: 3x8-10
- Cable Lateral Raise: 4x12-15
- Overhead Triceps Extension: 3x10-15

Day 2: Pull
- Lat Pulldown: 3x8-12
- Chest-Supported Row: 3x8-12
- Face Pull: 3x12-15
- Incline Dumbbell Curl: 3x10-14

Day 3: Legs
- High-Bar Back Squat: 3x6-10
- Romanian Deadlift: 3x8-10
- Seated Leg Curl: 3x10-15
- Standing Calf Raise: 4x12-15
`;
    const parsed = parseRoutineText(sample, 'PPL 3-Day');
    expect(parsed.name).toBe('PPL 3-Day');
    expect(parsed.days).toHaveLength(3);
    expect(parsed.days[0].exercises).toHaveLength(4);
    expect(parsed.days[0].exercises[2].biomechProfile).toBe('lateral_raise');
    expect(parsed.days[1].exercises[0].biomechProfile).toBe('pulldown');
    expect(parsed.days[2].exercises[0].biomechProfile).toBe('squat');
    expect(parsed.days[2].exercises[1].biomechProfile).toBe('rdl');
    expect(parsed.days[2].exercises[3].biomechProfile).toBe('calf_raise');
  });

  it('supports CSV format routines', () => {
    const csv = `
Upper Day
Squat,4,6,8
Cable Crunch,3,12,15
`;
    const parsed = parseRoutineText(csv);
    expect(parsed.days[0].exercises[0].sets).toBe(4);
    expect(parsed.days[0].exercises[0].repMin).toBe(6);
    expect(parsed.days[0].exercises[0].repMax).toBe(8);
    expect(parsed.days[0].exercises[1].biomechProfile).toBe('abs_flexion');
  });
});

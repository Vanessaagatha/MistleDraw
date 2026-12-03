export const TIMERS = [0, 3, 5, 10] as const;
export type TimerSeconds = (typeof TIMERS)[number];

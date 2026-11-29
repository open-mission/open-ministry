export interface ClockPort {
  now(): Date;
}

export const systemClock: ClockPort = {
  now: () => new Date(),
};

export class FixedClock implements ClockPort {
  constructor(private readonly fixed: Date | string) {}

  now(): Date {
    return new Date(this.fixed);
  }
}

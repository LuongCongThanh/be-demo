import { Reflector } from '@nestjs/core';
import { HealthController } from '#src/infrastructure/observability/health/health.controller.js';

describe('HealthController', () => {
  // Khoá metadata của `@SkipThrottle()` (@nestjs/throttler: THROTTLER_SKIP + tên throttler).
  it('TC-RL-109: skips rate limiting so probes never touch Redis (ADR 0008)', () => {
    expect(new Reflector().get<boolean>('THROTTLER:SKIPdefault', HealthController)).toBe(true);
  });
});

import { buildCorsOptions } from '#src/bootstrap/cors.js';

describe('buildCorsOptions', () => {
  it('allows the single frontend origin with credentials', () => {
    const options = buildCorsOptions('http://localhost:3000');

    expect(options.origin).toBe('http://localhost:3000');
    expect(options.credentials).toBe(true);
  });

  it('allows X-Client-Surface and every custom header the API reads', () => {
    expect(buildCorsOptions('http://localhost:3000').allowedHeaders).toEqual(
      expect.arrayContaining(['Content-Type', 'Authorization', 'X-Client-Surface', 'X-Cart-Session', 'Idempotency-Key', 'X-Request-Id']),
    );
  });
});

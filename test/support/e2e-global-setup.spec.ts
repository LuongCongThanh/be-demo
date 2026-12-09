import { assertTestDatabase } from './e2e-global-setup.js';

describe('assertTestDatabase', () => {
  it('nhận DB có tên kết thúc bằng _test', () => {
    expect(() => assertTestDatabase('postgresql://u:p@localhost:5432/be_demo_test')).not.toThrow();
    expect(() => assertTestDatabase('postgresql://u:p@localhost:5432/be_demo_test?schema=public')).not.toThrow();
  });

  it('từ chối DB dev và DB có "_test" ở giữa tên', () => {
    expect(() => assertTestDatabase('postgresql://u:p@localhost:5432/nestjs_demo')).toThrow(/nestjs_demo/);
    expect(() => assertTestDatabase('postgresql://u:p@localhost:5432/be_test_demo')).toThrow(/be_test_demo/);
  });

  it('từ chối khi thiếu DATABASE_URL', () => {
    expect(() => assertTestDatabase(undefined)).toThrow(/DATABASE_URL/);
  });
});

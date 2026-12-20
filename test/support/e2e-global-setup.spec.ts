import { createServer, type AddressInfo, type Server } from 'node:net';
import { assertRedisReachable, assertTestDatabase } from './e2e-global-setup.js';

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

describe('assertRedisReachable', () => {
  async function listen(): Promise<{ server: Server; port: number }> {
    const server = createServer().listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    return { server, port: (server.address() as AddressInfo).port };
  }
  const close = (server: Server): Promise<unknown> => new Promise((resolve) => server.close(resolve));

  it('nhận khi có tiến trình nghe ở cổng của REDIS_URL', async () => {
    const { server, port } = await listen();
    await expect(assertRedisReachable(`redis://127.0.0.1:${port}`)).resolves.toBeUndefined();
    await close(server);
  });

  it('từ chối khi Redis không chạy và nhắc lệnh khởi động', async () => {
    const { server, port } = await listen();
    await close(server);
    await expect(assertRedisReachable(`redis://127.0.0.1:${port}`)).rejects.toThrow(/docker compose up -d redis/);
  });

  it('từ chối khi thiếu REDIS_URL', async () => {
    await expect(assertRedisReachable(undefined)).rejects.toThrow(/REDIS_URL/);
  });
});

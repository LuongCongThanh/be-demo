import { AccountPasswordController } from '#src/modules/auth/api/controllers/account-password.controller.js';
import { AuthController } from '#src/modules/auth/api/controllers/auth.controller.js';
import { PasswordController } from '#src/modules/auth/api/controllers/password.controller.js';
import { EmailThrottlerGuard } from '#src/modules/auth/api/guards/email-throttler.guard.js';

// Khoá metadata của @nestjs/throttler (`@Throttle`), @nestjs/common (`@UseGuards`) và @nestjs/swagger (`@ApiResponse`).
const THROTTLE_LIMIT = 'THROTTLER:LIMITdefault';
const GUARDS = '__guards__';
const API_RESPONSES = 'swagger/apiResponse';

type Handler = (...args: unknown[]) => unknown;

function routesOf(controller: { prototype: object }): [string, Handler][] {
  const proto = controller.prototype as Record<string, unknown>;
  return Object.getOwnPropertyNames(proto)
    .filter((name) => name !== 'constructor' && typeof proto[name] === 'function')
    .map((name) => [name, proto[name] as Handler]);
}

function failsClosed(handler: Handler): boolean {
  const guards = (Reflect.getMetadata(GUARDS, handler) as unknown[] | undefined) ?? [];
  return Reflect.getMetadata(THROTTLE_LIMIT, handler) !== undefined || guards.includes(EmailThrottlerGuard);
}

describe('Auth routes that fail closed on the rate limit store declare 503 in OpenAPI', () => {
  const routes = [AuthController, PasswordController, AccountPasswordController].flatMap((controller) =>
    routesOf(controller).map(([name, handler]) => [`${controller.name}.${name}`, handler] as const),
  );

  it('finds the routes with their own limit (login, google, register, resend, refresh, forgot, set, change password)', () => {
    expect(routes.filter(([, handler]) => failsClosed(handler))).toHaveLength(8);
  });

  it.each(routes.filter(([, handler]) => failsClosed(handler)))('TC-RL-111: %s declares 503', (_name, handler) => {
    const responses = Reflect.getMetadata(API_RESPONSES, handler) as Record<string, unknown> | undefined;

    expect(responses?.['503']).toBeDefined();
  });
});

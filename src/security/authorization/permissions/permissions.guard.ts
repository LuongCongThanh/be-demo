import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '#src/security/authorization/permissions/permissions.decorator.js';
import type { Permission } from '#src/security/contracts/permission.enum.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { permissionsOf } from '#src/security/contracts/role-permissions.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);
    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true; // route không khai @Authorize(...Permission) → chỉ cần đăng nhập
    }

    const request = context.switchToHttp().getRequest();
    const user: JwtPayload | undefined = request.user;
    if (!user) return false; // phải chạy sau JwtAuthGuard

    // Phải có MỌI Quyền được khai báo. Quyền tính từ loại Tài khoản mỗi request (hằng số trong code), nên đổi
    // ma trận có hiệu lực ngay khi phát hành; claim `permissions` của token kiểu cũ bị bỏ qua.
    const granted = new Set<Permission>(permissionsOf(user.role));
    return requiredPermissions.every((permission) => granted.has(permission));
  }
}

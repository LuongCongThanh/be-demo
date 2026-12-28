import { Transform, plainToInstance } from 'class-transformer';
import { IsBoolean, IsEmail, IsInt, IsOptional, IsString, IsUrl, Matches, Max, Min, MinLength, validateSync } from 'class-validator';
import { IsStrongPassword } from '#src/common/validation/is-strong-password.decorator.js';

// class-validator's `@IsOptional()` only skips null/undefined, not an empty
// string — an optional numeric env var left blank (as .env.example does)
// would otherwise fail `@IsInt()`/`@Min()` instead of being treated as unset.
// Check the raw `obj[key]`: with `enableImplicitConversion`, `value` has
// already been coerced ('' → 0) before this transform runs.
const emptyStringToUndefined = () =>
  Transform(({ value, obj, key }: { value: unknown; obj: Record<string, unknown>; key: string }) => (obj[key] === '' ? undefined : value));

// Biến bắt buộc: thiếu là app không chạy đúng được, nên không có `@IsOptional()`.
// Biến optional: nơi gọi `ConfigService.get(key, default)` đã tự lo default,
// class này chỉ đảm bảo NẾU được set thì đúng kiểu/format.
export class EnvironmentVariables {
  @IsOptional()
  @IsString()
  NODE_ENV?: string;

  @IsString()
  @MinLength(1)
  DATABASE_URL: string;

  @IsString()
  @MinLength(32, { message: 'JWT_ACCESS_SECRET quá ngắn để an toàn — dùng chuỗi random ít nhất 32 ký tự' })
  JWT_ACCESS_SECRET: string;

  // Khoá HMAC cho dữ liệu cá nhân trong log (số điện thoại đã tìm ở lịch sử truy cập, CMP-07, Ticket 116). Tách
  // khỏi khoá JWT (05-auth-security §7); đổi khoá thì HMAC cũ không so khớp được với lượt tìm mới.
  @IsString()
  @MinLength(32, { message: 'PII_HMAC_SECRET quá ngắn để an toàn — dùng chuỗi random ít nhất 32 ký tự' })
  PII_HMAC_SECRET: string;

  @IsEmail()
  ADMIN_BOOTSTRAP_EMAIL: string;

  @IsStrongPassword()
  ADMIN_BOOTSTRAP_PASSWORD: string;

  // Phiên bản Chính sách quyền riêng tư Backend ghi kèm đồng ý mới (Ticket 103, ADR 0026). Bắt buộc, không có
  // mặc định; client không gửi phiên bản, Backend ghi phiên bản đang hiệu lực.
  @IsString()
  @Matches(/\S/, { message: 'PRIVACY_POLICY_VERSION không được rỗng hoặc chỉ có khoảng trắng' })
  PRIVACY_POLICY_VERSION: string;

  // Bộ đếm rate limit dùng chung mọi instance (Ticket 107). Bắt buộc: thiếu thì không có rate limit
  // chung; Redis chết lúc chạy thì route Auth trả 503 (ADR 0008), app vẫn khởi động.
  @IsUrl({ protocols: ['redis', 'rediss'], require_protocol: true, require_tld: false })
  REDIS_URL: string;

  // Số proxy tin cậy đứng trước app (Express `trust proxy`). 0/trống = không tin `X-Forwarded-For`.
  // Sau load balancer phải đặt đúng số hop, không thì mọi client chung IP proxy trong rate limit.
  @emptyStringToUndefined()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  TRUST_PROXY?: number;

  @emptyStringToUndefined()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT?: number;

  @IsOptional()
  @IsString()
  JWT_ACCESS_TTL?: string;

  @IsOptional()
  @IsString()
  REFRESH_TOKEN_TTL?: string;

  @IsOptional()
  @IsString()
  REFRESH_TOKEN_COOKIE_NAME?: string;

  @IsOptional()
  @IsString()
  SMTP_HOST?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  SMTP_PORT?: number;

  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @IsOptional()
  @IsString()
  SMTP_PASS?: string;

  @IsOptional()
  @IsString()
  SMTP_FROM?: string;

  // Optional: absent means category translations remain pending; manual names still work.
  @IsOptional()
  @IsString()
  GOOGLE_TRANSLATE_API_KEY?: string;

  @IsOptional()
  @IsString()
  GOOGLE_CLIENT_ID?: string;

  // Kho ảnh Sản phẩm. Thiếu thì upload/gắn ảnh trả 503, ảnh không có `url`.
  @IsOptional()
  @IsString()
  CLOUDINARY_CLOUD_NAME?: string;

  @IsOptional()
  @IsString()
  CLOUDINARY_API_KEY?: string;

  @IsOptional()
  @IsString()
  CLOUDINARY_API_SECRET?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  FRONTEND_URL?: string;

  // Gốc URL của CMS, dùng cho link đặt mật khẩu của Tài khoản nội bộ (Ticket 96).
  @emptyStringToUndefined()
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  CMS_URL?: string;

  // Thanh toán online (module payment). Tuỳ chọn: thiếu thì chỉ Cổng đó báo 503 khi người mua chọn, app vẫn chạy.
  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  PUBLIC_API_URL?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  VNPAY_TMN_CODE?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  VNPAY_HASH_SECRET?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  VNPAY_PAYMENT_URL?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  VNPAY_API_URL?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  MOMO_PARTNER_CODE?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  MOMO_ACCESS_KEY?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  MOMO_SECRET_KEY?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  MOMO_ENDPOINT?: string;

  // GHN (Ticket 32): thiếu thì app vẫn chạy, chỉ lần tạo Vận đơn bị từ chối và đơn được gắn Cờ.
  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  GHN_API_URL?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  GHN_TOKEN?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  GHN_SHOP_ID?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  GHN_TIMEOUT?: string;

  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  GHN_REQUIRED_NOTE?: string;

  // Ticket 130: hạn chờ riêng của API tính phí ship; Người mua đang chờ nên ngắn hơn GHN_TIMEOUT.
  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  GHN_FEE_TIMEOUT?: string;

  // Ticket 130: gói mặc định dài x rộng x cao (cm, 1–200 mỗi cạnh) để GHN tính phí ship (BR-SHP-01).
  @emptyStringToUndefined()
  @IsOptional()
  @Matches(/^([1-9]\d?|1\d\d|200)(x([1-9]\d?|1\d\d|200)){2}$/, { message: 'GHN_PACKAGE_SIZE_CM must be LxWxH in whole cm, each 1 to 200' })
  GHN_PACKAGE_SIZE_CM?: string;

  // Ticket 128: secret trong custom header của callback GHN; thiếu thì mọi callback bị từ chối 401.
  @emptyStringToUndefined()
  @IsOptional()
  @IsString()
  GHN_WEBHOOK_SECRET?: string;

  // Đọc chuỗi gốc `obj[key]`: `enableImplicitConversion` biến mọi chuỗi khác
  // rỗng (kể cả 'false') thành `true`. Giá trị lạ giữ nguyên để @IsBoolean() báo lỗi.
  @Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const raw = obj[key];
    if (raw === undefined || raw === '') return undefined;
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return raw;
  })
  @IsOptional()
  @IsBoolean()
  SWAGGER_ENABLED?: boolean;
}

export function validate(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, { enableImplicitConversion: true });
  const errors = validateSync(validated, { skipMissingProperties: false });

  if (errors.length > 0) {
    const message = errors.map((error) => Object.values(error.constraints ?? {}).join(', ')).join('; ');
    throw new Error(`Biến môi trường không hợp lệ — kiểm tra lại .env: ${message}`);
  }

  return validated;
}

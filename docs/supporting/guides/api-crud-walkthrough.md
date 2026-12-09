# CRUD walkthrough: tạo 1 resource từ đầu tới PR

> **Tài liệu bổ trợ**: chỉ tham khảo, không phải luật. Quy tắc (vì sao, khi nào bắt buộc) nằm ở [api-rules.md](../../canonical/conventions/api-rules.md) — file này chỉ là các bước + code mẫu. Thiết kế DB đích: [`11-database.md`](../../canonical/architecture/11-database.md); cách viết schema/Prisma Client: [prisma-conventions.md](../../canonical/conventions/prisma-conventions.md).

Dùng placeholder **`Resource`/`resource`** — class và feature folder dùng số ít (`Product`, `product/`), route dùng số nhiều (`/products`). Business rule cụ thể của resource sống ở `docs/canonical/architecture/modules/<module>.md`.

Các ví dụ trong file này minh họa **trình tự các bước** cho resource CRUD generic, dùng tên thư mục theo [ADR 0024](../../canonical/adr/0024-plain-names-for-module-layer-folders.md) (`api/`, `admin/`, `storefront/`, `services/`, `services/contracts/`, `models/`, `data/`). Service gọi Persistence Port (adapter Prisma nằm ở `data/`), ném lỗi từ `src/common/errors/` và mở giao dịch bằng `TransactionRunner`, theo [module-architecture-conventions.md](../../canonical/conventions/module-architecture-conventions.md). Ví dụ thật theo tên mới: [`src/modules/auth/`](../../../src/modules/auth/); module chưa chuyển (vd. [`src/modules/voucher/`](../../../src/modules/voucher/)) còn tên cũ, bảng đối chiếu ở [module-architecture-conventions.md §2.1](../../canonical/conventions/module-architecture-conventions.md#21-tên-thư-mục-theo-adr-0024-đang-chuyển-dần).

## B0. Requirement / Contract (rút gọn cho CRUD)

- Requirement: quản lý 1 loại dữ liệu (tạo/sửa/xoá/liệt kê).
- Business rule: field nào server tự sinh, field nào unique, FK nào chặn xoá (cascade/restrict/set null) — mỗi resource khác nhau.
- Contract: `POST/GET/GET/PATCH/DELETE /resources`, gần như map 1-1 với model (trừ field server tự sinh). API nghiệp vụ không được rút gọn bước này ([api-rules.md §C](../../canonical/conventions/api-rules.md#c-businessuse-case-api-non-crud)).

## B1. Model trong `prisma/schema/schema.prisma`

Đối chiếu với [`11-database.md`](../../canonical/architecture/11-database.md) trước, rồi khai báo (hoặc kiểm tra) model:

```prisma
model Resource {
  id          String   @id @default(uuid()) @db.Uuid
  name        String   @db.VarChar(255)
  description String?
  createdAt   DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt   DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  @@map("resources")
}
```

Schema tách nhiều file theo [prisma-conventions.md §1](../../canonical/conventions/prisma-conventions.md#1-vị-trí-file); Prisma tự merge cả thư mục (`prisma7.config.ts` trỏ `schema: "prisma/schema"`), không cần import. Kiểu `id` (uuid hay autoincrement) quyết định pipe ở B6. Chi tiết: [prisma-conventions.md](../../canonical/conventions/prisma-conventions.md).

## B2. Migration + generate

Thực hiện migration, generate và seed theo [Prisma conventions §3, §5](../../canonical/conventions/prisma-conventions.md). Ở Prisma v7, `migrate dev` không tự chạy `generate`/seed. Chỉ dùng `migrate dev` trên database dev.

## B3. Scaffold

```bash
nest g resource modules/resource   # thay resource bằng feature name số ít; chọn REST API + CRUD entry points
```

Cấu trúc đích generic (ESM — **mọi import nội bộ có đuôi `.js`**):

```
src/modules/resource/
  models/
    resource.model.ts            # Domain Model: type thuần
  services/
    resource.service.ts
    contracts/
      resource.repository.ts     # abstract class: Port và token DI
  data/
    prisma-resource.repository.ts
  admin/                         # bề mặt Back-office (storefront/ tương tự)
    controllers/
      resource.controller.ts
    dto/
      create-resource.dto.ts
      update-resource.dto.ts
      resource-response.dto.ts
    mappers/
      resource.mapper.ts
  resource.module.ts
```

Nest CLI có thể tạo cấu trúc theo tên resource; đặt các file trong feature folder theo [coding-style-conventions.md](../../canonical/conventions/coding-style-conventions.md). Sau CLI, xoá `entities/` và test rỗng; hoàn thiện validation/Swagger; dùng pagination dùng chung thay vì tạo bản riêng.

## B4. Request DTO

```ts
// create-resource.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateResourceDto {
  @ApiProperty({ maxLength: 255, example: 'Wireless Mouse' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({ example: 'Ergonomic wireless mouse with USB-C charging' })
  @IsOptional()
  @IsString()
  description?: string;
}

// update-resource.dto.ts
import { PartialType } from '@nestjs/swagger';
import { CreateResourceDto } from '#src/modules/resource/admin/dto/create-resource.dto.js';

export class UpdateResourceDto extends PartialType(CreateResourceDto) {}
```

Quy tắc validation và DTO: [api-rules.md §R1](../../canonical/conventions/api-rules.md#r1-request-dto--validation).

## B5. Service, Port và adapter

Quy tắc về Port, lỗi và pre-fetch: [api-rules.md §R2–R3](../../canonical/conventions/api-rules.md#r2-service--use-case); Prisma Client và transaction: [prisma-conventions.md §4](../../canonical/conventions/prisma-conventions.md#4-prisma-client-trong-nestjs).

```ts
// models/resource.model.ts
export type Resource = { id: string; name: string; description: string | null };

// services/contracts/resource.repository.ts — abstract class vừa là kiểu vừa là token DI
export abstract class ResourceRepository {
  abstract create(data: { name: string; description?: string }): Promise<Resource>;
  abstract findPage(skip: number, take: number): Promise<{ items: Resource[]; total: number }>;
  abstract findById(id: string): Promise<Resource | null>;
  abstract update(id: string, data: { name?: string; description?: string }): Promise<Resource>;
  abstract remove(id: string): Promise<void>;
}

// services/resource.service.ts
import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';
import type { Resource } from '#src/modules/resource/models/resource.model.js';
import { ResourceRepository } from '#src/modules/resource/services/contracts/resource.repository.js';

@Injectable()
export class ResourceService {
  constructor(private readonly resources: ResourceRepository) {}

  create(data: { name: string; description?: string }): Promise<Resource> {
    return this.resources.create(data);
  }

  async findAll({ page, limit }: PaginationDto) {
    const { items, total } = await this.resources.findPage((page - 1) * limit, limit);
    return { data: items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string): Promise<Resource> {
    const resource = await this.resources.findById(id);
    if (!resource) throw new NotFoundError(`Resource #${id} not found`);
    return resource;
  }

  update(id: string, data: { name?: string; description?: string }): Promise<Resource> {
    return this.resources.update(id, data);
  }

  remove(id: string): Promise<void> {
    return this.resources.remove(id);
  }
}

// data/prisma-resource.repository.ts — chỗ duy nhất được import PrismaService
@Injectable()
export class PrismaResourceRepository extends ResourceRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findPage(skip: number, take: number) {
    const [items, total] = await Promise.all([
      this.prisma.resource.findMany({ skip, take, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }), // tie-breaker, giữ thứ tự ổn định
      this.prisma.resource.count(),
    ]);
    return { items, total };
  }

  // create, findById, update, remove: cùng kiểu, ánh xạ record Prisma sang Domain Model
}

// resource.module.ts — gắn adapter vào Port
providers: [ResourceService, PrismaResourceRepository, { provide: ResourceRepository, useExisting: PrismaResourceRepository }],
```

Nếu use case cần atomicity, service bọc công việc trong `transactionRunner.run(async () => { ... })` theo [api-rules.md §R4](../../canonical/conventions/api-rules.md#r4-transaction) và [prisma-conventions.md §4.1](../../canonical/conventions/prisma-conventions.md#41-transaction).

## B6. Controller

Ranh giới controller, authorization và response DTO: [api-rules.md §R5, §R7](../../canonical/conventions/api-rules.md#r5-authorization-checkpoint).

```ts
// resource.controller.ts
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { ResourceService } from '#src/modules/resource/services/resource.service.js';
import { CreateResourceDto } from '#src/modules/resource/admin/dto/create-resource.dto.js';
import { ResourceResponseDto, PaginatedResourceResponseDto } from '#src/modules/resource/admin/dto/resource-response.dto.js';
import { UpdateResourceDto } from '#src/modules/resource/admin/dto/update-resource.dto.js';
import { toResourceResponse } from '#src/modules/resource/admin/mappers/resource.mapper.js';
import { PaginationDto } from '#src/common/pagination/pagination.dto.js';

@ApiTags(API_TAGS.RESOURCES.name)
@Controller('resources')
export class ResourceController {
  constructor(private readonly resourceService: ResourceService) {}

  // Write (create/update/remove) → @Authorize gộp JWT + kiểm Quyền + Swagger bearer
  // khi resource cần bảo vệ (không phải mọi resource là public).
  @Post()
  @Authorize(Permission.RESOURCE_MANAGE)
  @ApiOperation({ summary: 'Create a new resource' })
  @ApiCreatedResponse({ type: ResourceResponseDto })
  async create(@Body() createResourceDto: CreateResourceDto) {
    return toResourceResponse(await this.resourceService.create(createResourceDto));
  }

  // Read → public nếu resource không cần bảo vệ, bỏ guard.
  @Get()
  @ApiOperation({ summary: 'List resources (paginated)' })
  @ApiOkResponse({ type: PaginatedResourceResponseDto })
  findAll(@Query() pagination: PaginationDto) {
    return this.resourceService.findAll(pagination);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a resource by id' })
  @ApiOkResponse({ type: ResourceResponseDto })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return toResourceResponse(await this.resourceService.findOne(id));
  }

  @Patch(':id')
  @Authorize(Permission.RESOURCE_MANAGE)
  @ApiOperation({ summary: 'Update a resource' })
  @ApiOkResponse({ type: ResourceResponseDto })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() updateResourceDto: UpdateResourceDto) {
    return toResourceResponse(await this.resourceService.update(id, updateResourceDto));
  }

  @Delete(':id')
  @Authorize(Permission.RESOURCE_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a resource' })
  @ApiNoContentResponse({ description: 'Xoá thành công' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.resourceService.remove(id);
  }
}
```

Controller chỉ nhận request, gọi service và đổi Domain Model sang Response DTO bằng mapper (`admin/mappers/`); `findAll` map từng phần tử của `data` tương tự. Chi tiết route/status, authorization, error mapping và ID pipe nằm ở [api-rules.md §R1, §R5–R6](../../canonical/conventions/api-rules.md#r1-request-dto--validation).

## B7. Response DTO

Khai báo response DTO allow-list khi contract cần ổn định hoặc model có field không được công khai ([quy tắc §R7](../../canonical/conventions/api-rules.md#r7-response-dto--serialization)):

```ts
export class ResourceResponseDto {
  id: string;
  name: string;
  description: string | null;
}

export class PaginatedResourceResponseDto {
  data: ResourceResponseDto[];
  meta: PaginationMetaDto;
}
```

`PaginationMetaDto` được import từ `#src/common/pagination/pagination-meta.dto.js`.

## B8. Swagger

Quy tắc: [§R8](../../canonical/conventions/api-rules.md#r8-swagger--openapi). Mẫu:

```ts
// src/common/swagger/api-tags.ts — nguồn duy nhất, openapi.ts tự addTag từ đây
export const API_TAGS = {
  RESOURCES: { name: 'Resources', description: 'Resource CRUD — writes need RESOURCE_MANAGE, reads public' },
} as const;

@ApiTags(API_TAGS.RESOURCES.name)
@Controller('resources')
export class ResourceController { ... }

@Post('verify-email')
@ApiOperation({ summary: 'Verify email address using the 6-digit code sent by email' })
verify(@Body() dto: VerifyEmailDto) { ... }

@Get(':id')
@ApiOkResponse({ type: ResourceResponseDto })
@ApiErrorResponses(400, [404, 'Resource not found']) // body = ErrorResponseDto
findOne(@Param('id', ParseUUIDPipe) id: string) { ... }
```

Sau khi cập nhật endpoint, đồng bộ Postman theo [api-rules.md §R8](../../canonical/conventions/api-rules.md#r8-swagger--openapi).

## B9. Testing

Chiến lược và mức test cần có: [api-rules.md §R10](../../canonical/conventions/api-rules.md#r10-testing). Các ví dụ dưới đây minh họa cách dựng unit/e2e test trong repository.

### a. Service unit test

```ts
// services/resource.service.spec.ts — fake Port, không dựng Prisma
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { ResourceService } from '#src/modules/resource/services/resource.service.js';
import { ResourceRepository } from '#src/modules/resource/services/contracts/resource.repository.js';

describe('ResourceService', () => {
  let service: ResourceService;
  const repo = {
    create: vi.fn(),
    findPage: vi.fn(),
    findById: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  } satisfies Record<keyof ResourceRepository, unknown>;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ResourceService(repo as unknown as ResourceRepository);
  });

  it('findOne ném NotFoundError khi không tìm thấy', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(service.findOne('missing-id')).rejects.toThrow(NotFoundError);
  });

  it('create chuyển đúng data cho port', async () => {
    const dto = { name: 'Học NestJS' };
    repo.create.mockResolvedValue({ id: '1', description: null, ...dto });
    const result = await service.create(dto);
    expect(repo.create).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ id: '1', description: null, ...dto });
  });
});
```

Service có business rule riêng → thêm case cho nhánh đó (vd. `create` ném `ConflictError` khi trùng unique).

### b. API e2e — `supertest`

```ts
// test/resources.e2e-spec.ts
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '#src/app.module.js';
import { configureApp } from '#src/bootstrap/configure-app.js';

describe('Resources (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app); // dùng chung bootstrap với main.ts
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /resources (không có Bearer token) trả 401', async () => {
    await request(app.getHttpServer()).post('/resources').send({ name: 'x' }).expect(401);
  });

  it('POST /resources tạo mới và trả 201 (ADMIN)', async () => {
    const res = await request(app.getHttpServer())
      .post('/resources')
      .set('Authorization', `Bearer ${adminAccessToken}`) // xem lưu ý bên dưới về seed/login trong e2e
      .send({ name: `Resource ${Date.now()}` })
      .expect(201);

    expect(res.body).toMatchObject({ name: expect.stringContaining('Resource') });
  });

  it('POST /resources với body thiếu field bắt buộc trả 400', async () => {
    await request(app.getHttpServer()).post('/resources').set('Authorization', `Bearer ${adminAccessToken}`).send({}).expect(400);
  });

  it('GET /resources/:id trả 404 khi không tồn tại', async () => {
    await request(app.getHttpServer()).get('/resources/00000000-0000-0000-0000-000000000000').expect(404);
  });

  it('GET /resources/:id với id không phải UUID trả 400', async () => {
    await request(app.getHttpServer()).get('/resources/not-a-uuid').expect(400);
  });
});
```

- `adminAccessToken`: login `POST /auth/login` bằng tài khoản ADMIN từ seed, 1 lần trong `beforeAll`.
- `configureApp()` đã dùng chung cho `main.ts` và e2e; filter được đăng ký qua `APP_FILTER`. Không lặp bootstrap config trong test.

---

## Phụ lục A — Lệnh CLI

### Nest CLI

- CRUD scaffold: `nest g resource modules/resource` — thay `resource` bằng tên feature số ít, chọn REST API và CRUD entry points ([B3](#b3-scaffold)).
- API nghiệp vụ: `nest g controller RESOURCE_NAME --no-spec` hoặc `nest g service RESOURCE_NAME --no-spec`.
- Chỉ dùng `nest g module RESOURCE_NAME` khi thực sự cần một Nest module mới. Kiểm tra folder/file đích theo [coding-style-conventions.md](../../canonical/conventions/coding-style-conventions.md).

### Prisma và npm scripts

Lệnh Prisma, kể cả `--config prisma7.config.ts`, nằm trong [prisma-conventions.md §7](../../canonical/conventions/prisma-conventions.md#7-lệnh-cli-hay-dùng). Các script dự án chuẩn được khai trong `package.json`; thường dùng `npm run test`, `npm run test:e2e`, `npm run lint`, `npm run typecheck` và `npm run build`.

Sau khi cập nhật Swagger endpoint, đồng bộ Postman bằng `npm run start:dev` rồi `npm run postman:sync` ([api-rules.md §R8](../../canonical/conventions/api-rules.md#r8-swagger--openapi)).

Git/PR: xem [git flow](../../agents/git-flow.md).

## Phụ lục B — Ví dụ non-CRUD: `cancelOrder`

Minh hoạ cho [api-rules.md §C](../../canonical/conventions/api-rules.md#c-businessuse-case-api-non-crud) — chưa implement; đối chiếu schema thật trước khi dùng.

```ts
// OrderService.cancelOrder — Port thay cho `tx`: adapter tự nhập vào giao dịch đang mở
return this.transactionRunner.run(async () => {
  const order = await this.orders.findWithItems(id);
  if (!order) throw new NotFoundError('Order not found');
  if (order.userId !== userId) throw new ForbiddenError('Not your order');

  // TODO: refund gọi NGOÀI transaction; TODO: audit log

  // Conditional atomic update: điều kiện status nằm trong WHERE (ở adapter), chống 2 request huỷ đồng thời
  const cancelled = await this.orders.cancelIfPending(id);
  if (!cancelled) throw new ConflictError('Order không ở trạng thái có thể huỷ');

  await this.inventory.restock(order.items); // qua service công khai của module inventory
  return order;
});

// Controller
@Post(':id/cancel')
cancelOrder(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
  return this.ordersService.cancelOrder(id, user.id);
}
```

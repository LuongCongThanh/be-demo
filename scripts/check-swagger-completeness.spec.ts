import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkSwaggerFile } from './check-swagger-completeness.js';

const dir = mkdtempSync(join(tmpdir(), 'swagger-check-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('R8 Swagger completeness', () => {
  it('rejects a controller with fewer summaries than routes', () => {
    const file = join(dir, 'bad.controller.ts');
    writeFileSync(
      file,
      "@ApiTags('Widgets')\nclass WidgetsController {\n@Get()\n@ApiOperation({ summary: 'List' })\n@ApiOkResponse({ type: WidgetListResponse })\nlist() {}\n@Post()\ncreate() {}\n}",
    );
    expect(checkSwaggerFile(file, dir)).toContainEqual('R8: bad.controller.ts route create is missing @ApiOperation(...)');
  });

  it('allows a controller with one summary per route', () => {
    const file = join(dir, 'good.controller.ts');
    writeFileSync(
      file,
      "@ApiTags('Widgets')\nclass WidgetsController {\n@Get()\n@ApiOperation({ summary: 'List' })\n@ApiOkResponse({ type: WidgetResponse })\nlist() {}\n}",
    );
    expect(checkSwaggerFile(file, dir)).toEqual([]);
  });

  it('accepts a route with an explicit schema response', () => {
    const file = join(dir, 'schema.controller.ts');
    writeFileSync(
      file,
      "@ApiTags('Widgets')\nclass WidgetsController {\n@Get()\n@ApiOperation({ summary: 'List' })\n@ApiResponse({ schema: { type: 'string' } })\nlist() {}\n}",
    );
    expect(checkSwaggerFile(file, dir)).toEqual([]);
  });

  it('accepts a documented no-content response', () => {
    const file = join(dir, 'delete.controller.ts');
    writeFileSync(
      file,
      "@ApiTags('Widgets')\nclass WidgetsController {\n@Delete()\n@ApiOperation({ summary: 'Delete' })\n@ApiNoContentResponse()\ndelete() {}\n}",
    );
    expect(checkSwaggerFile(file, dir)).toEqual([]);
  });

  it('rejects a controller route without a typed response', () => {
    const file = join(dir, 'widgets.controller.ts');
    writeFileSync(file, "@ApiTags('Widgets')\nclass WidgetsController {\n@Get()\n@ApiOperation({ summary: 'List' })\nlist() {}\n}");
    expect(checkSwaggerFile(file, dir)).toEqual(['R8: widgets.controller.ts route list is missing a typed or schema Api response']);
  });

  it('checks visible routes when a sibling route is excluded from Swagger', () => {
    const file = join(dir, 'partially-excluded.controller.ts');
    writeFileSync(
      file,
      "@ApiTags('Widgets')\nclass WidgetsController {\n@Get('visible')\nvisible() {}\n@Get('hidden')\n@ApiExcludeEndpoint()\nhidden() {}\n}",
    );
    expect(checkSwaggerFile(file, dir)).toEqual([
      'R8: partially-excluded.controller.ts route visible is missing @ApiOperation(...)',
      'R8: partially-excluded.controller.ts route visible is missing a typed or schema Api response',
    ]);
  });

  it('checks that each route has its own operation even when the totals match', () => {
    const file = join(dir, 'bad.controller.ts');
    writeFileSync(
      file,
      "@ApiTags('Widgets')\nclass WidgetsController {\n@Get()\n@ApiOperation({ summary: 'List' })\n@ApiOperation({ summary: 'Duplicate' })\n@ApiOkResponse({ type: WidgetListResponse })\nlist() {}\n@Post()\n@ApiOkResponse({ type: WidgetResponse })\ncreate() {}\n}",
    );
    expect(checkSwaggerFile(file, dir)).toContainEqual(expect.stringContaining('create'));
  });

  it('checks that each route has a typed response even if another route is typed', () => {
    const file = join(dir, 'bad.controller.ts');
    writeFileSync(
      file,
      "@ApiTags('Widgets')\nclass WidgetsController {\n@Get()\n@ApiOperation({ summary: 'List' })\n@ApiOkResponse({ type: WidgetListResponse })\nlist() {}\n@Post()\n@ApiOperation({ summary: 'Create' })\n@ApiResponse({ status: 201 })\ncreate() {}\n}",
    );
    expect(checkSwaggerFile(file, dir)).toContainEqual(expect.stringContaining('create'));
  });

  it('rejects empty or malformed response type and schema values', () => {
    const file = join(dir, 'invalid-response.controller.ts');
    writeFileSync(
      file,
      "@ApiTags('Widgets')\nclass WidgetsController {\n@Get()\n@ApiOperation({ summary: 'List' })\n@ApiOkResponse({ type: undefined })\nlist() {}\n@Post()\n@ApiOperation({ summary: 'Create' })\n@ApiResponse({ schema: {} })\ncreate() {}\n@Patch()\n@ApiOperation({ summary: 'Update' })\n@ApiResponse({ schema: { type: '' } })\nupdate() {}\n@Delete()\n@ApiOperation({ summary: 'Delete' })\n@ApiResponse({ schema: { type: 'mystery' } })\ndelete() {}\n@Put()\n@ApiOperation({ summary: 'Replace' })\n@ApiResponse({ schema: { type: 'object', properties: { id: {} } } })\nreplace() {}\n}",
    );
    expect(checkSwaggerFile(file, dir)).toEqual([
      'R8: invalid-response.controller.ts route list is missing a typed or schema Api response',
      'R8: invalid-response.controller.ts route create is missing a typed or schema Api response',
      'R8: invalid-response.controller.ts route update is missing a typed or schema Api response',
      'R8: invalid-response.controller.ts route delete is missing a typed or schema Api response',
      'R8: invalid-response.controller.ts route replace is missing a typed or schema Api response',
    ]);
  });

  it('rejects a DTO property without example', () => {
    const file = join(dir, 'create-widget.dto.ts');
    writeFileSync(file, "@ApiProperty({ example: 'A' })\nname!: string;\n@ApiPropertyOptional()\ndescription?: string;\n");
    expect(checkSwaggerFile(file, dir)).toEqual([`R8: create-widget.dto.ts has 2 DTO properties but only 1 examples`]);
  });
});

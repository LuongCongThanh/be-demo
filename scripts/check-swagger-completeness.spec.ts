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
    writeFileSync(file, "@ApiTags('Widgets')\n@Get()\nlist() {}\n@Post()\ncreate() {}\n@ApiOperation({ summary: 'List' })\n");
    expect(checkSwaggerFile(file, dir)).toEqual([`R8: bad.controller.ts has 2 routes but only 1 @ApiOperation summaries`]);
  });

  it('allows a controller with one summary per route', () => {
    const file = join(dir, 'good.controller.ts');
    writeFileSync(file, "@ApiTags('Widgets')\n@Get()\n@ApiOperation({ summary: 'List' })\n@ApiOkResponse({ type: WidgetResponse })\nlist() {}\n");
    expect(checkSwaggerFile(file, dir)).toEqual([]);
  });

  it('rejects a controller route without a typed response', () => {
    const file = join(dir, 'widgets.controller.ts');
    writeFileSync(file, "@ApiTags('Widgets')\n@Get()\n@ApiOperation({ summary: 'List' })\nlist() {}\n");
    expect(checkSwaggerFile(file, dir)).toEqual([`R8: widgets.controller.ts has 1 route(s) but no typed or schema Api response`]);
  });

  it('rejects a DTO property without example', () => {
    const file = join(dir, 'create-widget.dto.ts');
    writeFileSync(file, "@ApiProperty({ example: 'A' })\nname!: string;\n@ApiPropertyOptional()\ndescription?: string;\n");
    expect(checkSwaggerFile(file, dir)).toEqual([`R8: create-widget.dto.ts has 2 DTO properties but only 1 examples`]);
  });
});

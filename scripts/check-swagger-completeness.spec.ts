import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkSwagger, checkSwaggerFile } from './check-swagger-completeness.js';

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

describe('R8 response shapes', () => {
  const check = (response: string) => {
    const file = join(dir, 'shape.controller.ts');
    writeFileSync(file, `@ApiTags('W')\nclass WController {\n@Get()\n@ApiOperation({ summary: 'S' })\n${response}\nget() {}\n}`);
    return checkSwaggerFile(file, dir);
  };

  it.each([
    '{ type: dto.WidgetResponse }',
    '{ type: [WidgetResponse] }',
    '{ type: () => WidgetResponse }',
    '{ type: () => { const type = WidgetResponse; return type; } }',
    '{ type: (WidgetResponse as Type) }',
    "{ status: 200, description: 'OK', type: WidgetResponse }",
    "{ schema: { type: ['string', 'null'] } }",
    "{ schema: { $ref: '#/components/schemas/Widget' } }",
    '{ schema: { $ref: getSchemaPath(Widget) } }',
    "{ schema: { type: 'array', items: { type: 'string' } } }",
    "{ schema: { description: 'text', oneOf: [{ type: 'string' }, { type: 'null' }] } }",
    '{ schema: { allOf: [{ $ref: getSchemaPath(Page) }] } }',
    "{ schema: { anyOf: [{ type: 'string' }] } }",
    "{ schema: ({ type: 'object', properties: { id: { type: 'string' } } }) }",
  ])('accepts %s', (options) => {
    expect(check(`@ApiOkResponse(${options})`)).toEqual([]);
  });

  it.each([
    '@ApiOkResponse()',
    '@ApiOkResponse',
    '@ApiOkResponse(options)',
    "@ApiOkResponse({ description: 'OK' })",
    '@ApiOkResponse({ ...options })',
    '@ApiOkResponse({ type: [] })',
    '@ApiOkResponse({ type: [WidgetResponse, undefined] })',
    "@ApiOkResponse({ type: 'string' })",
    '@ApiOkResponse({ type: () => undefined })',
    '@ApiOkResponse({ type: () => { load(); return; } })',
    '@ApiOkResponse({ type: () => { load(); } })',
    '@ApiOkResponse({ schema: widgetSchema })',
    "@ApiOkResponse({ schema: { description: 'text only' } })",
    '@ApiOkResponse({ schema: { type: [] } })',
    "@ApiOkResponse({ schema: { type: ['string', 'mystery'] } })",
    "@ApiOkResponse({ schema: { $ref: '' } })",
    '@ApiOkResponse({ schema: { $ref: WIDGET } })',
    '@ApiOkResponse({ schema: { properties: {} } })',
    "@ApiOkResponse({ schema: { properties: { id: { type: 'string' }, name: {} } } })",
    '@ApiOkResponse({ schema: { items: {} } })',
    '@ApiOkResponse({ schema: { oneOf: [] } })',
    "@ApiOkResponse({ schema: { oneOf: [{ type: 'string' }, {}] } })",
    '@ApiOkResponse({ schema: { allOf: [{}] } })',
    '@ApiOkResponse({ schema: { anyOf: [{}] } })',
    '@ApiNotFoundResponse({ type: ErrorResponse })',
  ])('rejects %s', (decorator) => {
    expect(check(decorator)).toEqual(['R8: shape.controller.ts route get is missing a typed or schema Api response']);
  });
});

describe('R8 over a whole repository', () => {
  const GOOD = "@ApiTags('W')\nclass WController {\n@Get()\n@ApiOperation({ summary: 'S' })\n@ApiOkResponse({ type: W })\nget() {}\n}";
  const roots: string[] = [];
  afterAll(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));
  function repository(files: Record<string, string>): string {
    const root = mkdtempSync(join(tmpdir(), 'swagger-repo-'));
    roots.push(root);
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    return root;
  }
  const bad = {
    'src/modules/w/w.controller.ts': 'class WController {}',
    'src/modules/w/dto/create-w.dto.ts': '@ApiProperty()\nname!: string;\n',
    'src/modules/w/dto/update-w.dto.ts': '@ApiProperty()\nname!: string;\n',
  };

  it('finds controllers and write DTOs in nested folders, and no other file', () => {
    const root = repository({ ...bad, 'src/modules/w/dto/w-response.dto.ts': '@ApiProperty()\nname!: string;\n' });
    expect(checkSwagger(root).sort()).toEqual([
      'R8: src/modules/w/dto/create-w.dto.ts has 1 DTO properties but only 0 examples',
      'R8: src/modules/w/dto/update-w.dto.ts has 1 DTO properties but only 0 examples',
      'R8: src/modules/w/w.controller.ts is missing @ApiTags(...)',
    ]);
  });

  it('skips a controller hidden from Swagger, also when it has other decorators and the file other statements', () => {
    const root = repository({
      'src/a.controller.ts': "import x from 'x';\n@ApiExcludeController()\n@Controller('a')\nclass A {\n@Get()\nget() {}\n}",
    });
    expect(checkSwagger(root)).toEqual([]);
  });

  it('the CLI exits 1 and lists the problems, 0 when there are none', () => {
    const run = (cwd: string) => spawnSync(process.execPath, [join(import.meta.dirname, 'check-swagger-completeness.ts')], { cwd, encoding: 'utf8' });
    expect(run(repository({ 'src/w.controller.ts': GOOD }))).toMatchObject({ status: 0, stdout: expect.stringContaining('passed') });
    expect(run(repository(bad))).toMatchObject({ status: 1, stderr: expect.stringContaining('R8: src/modules/w/w.controller.ts') });
  });

  it('the --hook mode only reminds: it prints the problems of one file and exits 0', () => {
    const cwd = repository({ ...bad, 'src/w.controller.ts': GOOD });
    const run = (...file: string[]) =>
      spawnSync(process.execPath, [join(import.meta.dirname, 'check-swagger-completeness.ts'), '--hook', ...file], { cwd, encoding: 'utf8' });
    expect(run('src/modules/w/w.controller.ts')).toMatchObject({ status: 0, stdout: expect.stringMatching(/^R8: .*ApiTags.*\n$/) });
    expect(run('src/w.controller.ts')).toMatchObject({ status: 0, stdout: '' });
    expect(run()).toMatchObject({ status: 0, stdout: '' });
  });
});

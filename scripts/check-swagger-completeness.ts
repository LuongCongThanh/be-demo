import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function checkSwaggerFile(file: string, root = resolve('.')): string[] {
  const normalized = file.replace(/\\/g, '/');
  if (!normalized.endsWith('.controller.ts') && !/(?:^|\/)(?:create|update)-.*\.dto\.ts$/.test(normalized)) return [];
  const text = readFileSync(file, 'utf8');
  const rel = relative(root, file).replace(/\\/g, '/');
  if (text.includes('@ApiExcludeController') || text.includes('@ApiExcludeEndpoint')) return [];
  if (normalized.endsWith('.controller.ts')) {
    if (!text.includes('@ApiTags(')) return [`R8: ${rel} is missing @ApiTags(...)`];
    const routes = (text.match(/^\s*@(Get|Post|Put|Patch|Delete)\(/gm) ?? []).length;
    const operations = (text.match(/^\s*@ApiOperation\(/gm) ?? []).length;
    if (routes > operations) return [`R8: ${rel} has ${routes} routes but only ${operations} @ApiOperation summaries`];
    const typedResponses = (
      text.match(/@(?:ApiOkResponse|ApiCreatedResponse|ApiAcceptedResponse|ApiNoContentResponse|ApiResponse)\(\{[^}]*\b(?:type|schema)\s*:/gs) ?? []
    ).length;
    if (routes > 0 && typedResponses === 0) {
      return [`R8: ${rel} has ${routes} route(s) but no typed or schema Api response`];
    }
  }
  if (/(?:^|\/)(?:create|update)-.*\.dto\.ts$/.test(normalized)) {
    const properties = (text.match(/^\s*@ApiProperty(?:Optional)?\(/gm) ?? []).length;
    const examples = (text.match(/example\s*:/gm) ?? []).length;
    if (properties > examples) return [`R8: ${rel} has ${properties} DTO properties but only ${examples} examples`];
  }
  return [];
}

function controllerFiles(root: string): string[] {
  return readdirSync(join(root, 'src'), { recursive: true })
    .filter((entry): entry is string => typeof entry === 'string')
    .filter((entry) => entry.endsWith('.controller.ts') || /(?:^|\/)(?:create|update)-.*\.dto\.ts$/.test(entry))
    .map((entry) => join(root, 'src', entry));
}

export function checkSwagger(root = resolve('.')): string[] {
  return controllerFiles(root).flatMap((file) => checkSwaggerFile(file, root));
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const hookIndex = process.argv.indexOf('--hook');
  if (hookIndex >= 0) {
    const file = process.argv[hookIndex + 1];
    if (file) {
      const errors = checkSwaggerFile(resolve(file));
      if (errors.length) console.log(errors.join('\n'));
    }
  } else {
    const errors = checkSwagger();
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exit(1);
    }
    console.log('Swagger completeness check passed.');
  }
}

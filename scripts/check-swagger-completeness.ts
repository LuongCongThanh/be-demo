import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';

const routeDecorators = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete']);
const responseDecorators = new Set(['ApiOkResponse', 'ApiCreatedResponse', 'ApiAcceptedResponse', 'ApiNoContentResponse', 'ApiResponse']);
const schemaTypes = new Set(['array', 'boolean', 'integer', 'null', 'number', 'object', 'string']);

function decoratorName(decorator: ts.Decorator): string | undefined {
  const expression = decorator.expression;
  const target = ts.isCallExpression(expression) ? expression.expression : expression;
  if (ts.isIdentifier(target)) return target.text;
  return ts.isPropertyAccessExpression(target) ? target.name.text : undefined;
}

function objectPropertyName(property: ts.ObjectLiteralElementLike): string | undefined {
  if (!ts.isPropertyAssignment(property)) return undefined;
  const name = property.name;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
  return undefined;
}

function isNonEmptyType(value: ts.Expression): boolean {
  if (
    ts.isParenthesizedExpression(value) ||
    ts.isAsExpression(value) ||
    ts.isSatisfiesExpression(value) ||
    ts.isTypeAssertionExpression(value) ||
    ts.isNonNullExpression(value)
  ) {
    return isNonEmptyType(value.expression);
  }
  if (ts.isIdentifier(value)) return value.text !== 'undefined';
  if (ts.isPropertyAccessExpression(value)) return true;
  if (ts.isArrayLiteralExpression(value)) return value.elements.length > 0 && value.elements.every(isNonEmptyType);
  if (ts.isArrowFunction(value)) {
    if (!ts.isBlock(value.body)) return isNonEmptyType(value.body);
    return value.body.statements.some(
      (statement) => ts.isReturnStatement(statement) && statement.expression !== undefined && isNonEmptyType(statement.expression),
    );
  }
  return false;
}

function isValidSchema(value: ts.Expression): boolean {
  if (ts.isParenthesizedExpression(value)) return isValidSchema(value.expression);
  if (!ts.isObjectLiteralExpression(value)) return false;

  let hasSchemaShape = false;
  for (const property of value.properties) {
    const name = objectPropertyName(property);
    if (!name || !ts.isPropertyAssignment(property)) continue;
    const schemaValue = property.initializer;
    let isValidShape = true;

    if (name === 'type') {
      isValidShape =
        (ts.isStringLiteral(schemaValue) && schemaTypes.has(schemaValue.text)) ||
        (ts.isArrayLiteralExpression(schemaValue) &&
          schemaValue.elements.length > 0 &&
          schemaValue.elements.every((item) => ts.isStringLiteral(item) && schemaTypes.has(item.text)));
    } else if (name === '$ref') {
      isValidShape = (ts.isStringLiteral(schemaValue) && schemaValue.text.length > 0) || ts.isCallExpression(schemaValue);
    } else if (name === 'properties') {
      isValidShape =
        ts.isObjectLiteralExpression(schemaValue) &&
        schemaValue.properties.length > 0 &&
        schemaValue.properties.every((field) => ts.isPropertyAssignment(field) && isValidSchema(field.initializer));
    } else if (name === 'items') {
      isValidShape = isValidSchema(schemaValue);
    } else if (name === 'allOf' || name === 'oneOf' || name === 'anyOf') {
      isValidShape = ts.isArrayLiteralExpression(schemaValue) && schemaValue.elements.length > 0 && schemaValue.elements.every(isValidSchema);
    } else {
      continue;
    }

    hasSchemaShape = true;
    if (!isValidShape) return false;
  }
  return hasSchemaShape;
}

function hasTypedResponse(decorator: ts.Decorator): boolean {
  if (decoratorName(decorator) === 'ApiNoContentResponse') return true;
  const expression = decorator.expression;
  if (!ts.isCallExpression(expression)) return false;
  return expression.arguments.some(
    (argument) =>
      ts.isObjectLiteralExpression(argument) &&
      argument.properties.some((property) => {
        if (!ts.isPropertyAssignment(property)) return false;
        if (property.name.getText() === 'type') return isNonEmptyType(property.initializer);
        if (property.name.getText() === 'schema') return isValidSchema(property.initializer);
        return false;
      }),
  );
}

export function checkSwaggerFile(file: string, root = resolve('.')): string[] {
  const normalized = file.replace(/\\/g, '/');
  if (!normalized.endsWith('.controller.ts') && !/(?:^|\/)(?:create|update)-.*\.dto\.ts$/.test(normalized)) return [];
  const text = readFileSync(file, 'utf8');
  const rel = relative(root, file).replace(/\\/g, '/');
  if (normalized.endsWith('.controller.ts')) {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const excludedController = source.statements.some(
      (statement) =>
        ts.isClassDeclaration(statement) &&
        (ts.getDecorators(statement) ?? []).some((decorator) => decoratorName(decorator) === 'ApiExcludeController'),
    );
    if (excludedController) return [];
    if (!text.includes('@ApiTags(')) return [`R8: ${rel} is missing @ApiTags(...)`];

    const routes: ts.MethodDeclaration[] = [];
    function collectRoutes(node: ts.Node): void {
      if (ts.isMethodDeclaration(node)) {
        const decorators = ts.getDecorators(node) ?? [];
        if (
          decorators.some((decorator) => routeDecorators.has(decoratorName(decorator) ?? '')) &&
          !decorators.some((decorator) => decoratorName(decorator) === 'ApiExcludeEndpoint')
        ) {
          routes.push(node);
        }
      }
      ts.forEachChild(node, collectRoutes);
    }
    collectRoutes(source);

    const errors: string[] = [];
    for (const route of routes) {
      const decorators = ts.getDecorators(route) ?? [];
      const routeName = route.name.getText(source);
      if (!decorators.some((decorator) => decoratorName(decorator) === 'ApiOperation')) {
        errors.push(`R8: ${rel} route ${routeName} is missing @ApiOperation(...)`);
      }
      if (
        !decorators.some((decorator) => {
          const name = decoratorName(decorator);
          return name !== undefined && responseDecorators.has(name) && hasTypedResponse(decorator);
        })
      ) {
        errors.push(`R8: ${rel} route ${routeName} is missing a typed or schema Api response`);
      }
    }
    return errors;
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
    .map((entry) => entry.replace(/\\/g, '/'))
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

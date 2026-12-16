import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';

// Committed env templates: keys and fake local values only, never real secrets.
const envTemplates = new Set(['.env.example', '.env.test.example']);
const logMethods = new Set(['log', 'debug', 'info', 'warn', 'error', 'verbose', 'fatal']);
const sensitiveNames =
  /(?:^|_)(?:authorization(?:_header)?|password(?:_hash)?|passwd|passphrase|(?:access|refresh|id)?_?token(?:_hash|_value)?|api_key(?:_value)?|secret(?:_key|_hash|_value)?)$/i;
const placeholder =
  /^(?:<[^>]+>|\$\{[^}]+\}|your[-_ ]?(?:token|secret|password|passwd|api[-_ ]?key)|(?:token|secret|api[-_ ]?key)|placeholder|example|sample|redacted|x{3,})$/i;

function isSensitiveName(name: string): boolean {
  const normalized = name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
  // A bare `token` may be a non-secret cursor; credential context is required.
  return normalized !== 'token' && sensitiveNames.test(normalized);
}

function isSensitiveFieldName(name: string): boolean {
  const normalized = name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
  return normalized === 'token' || isSensitiveName(normalized);
}

function propertyName(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  return undefined;
}

function isPlaceholderExpression(expression: ts.Expression): boolean {
  while (
    ts.isParenthesizedExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isSatisfiesExpression(expression) ||
    ts.isTypeAssertionExpression(expression) ||
    ts.isNonNullExpression(expression)
  ) {
    expression = expression.expression;
  }
  return (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) && placeholder.test(expression.text);
}

function isLogCall(expression: ts.Expression): boolean {
  if (!ts.isPropertyAccessExpression(expression) || !logMethods.has(expression.name.text.toLowerCase())) return false;
  const receiver = expression.expression;
  if (ts.isIdentifier(receiver)) return receiver.text.toLowerCase() === 'console' || /log|logger/i.test(receiver.text);
  return ts.isPropertyAccessExpression(receiver) && /log|logger/i.test(receiver.name.text);
}

function containsCredentialLiteral(value: string): boolean {
  const credentials = [
    /\b(?:authorization|password|passwd|token|api[-_ ]?key|secret)\s*[:=]\s*(?:bearer\s+)?["']?([^\s,;"']+)/gi,
    /\bbearer\s+([^\s,;"']+)/gi,
  ];
  return credentials.some((pattern) => {
    for (const match of value.matchAll(pattern)) {
      if (!placeholder.test(match[1])) return true;
    }
    return false;
  });
}

function containsSensitiveLog(text: string, file: string): boolean {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  let found = false;
  function visit(node: ts.Node): void {
    if (found) return;
    if (ts.isCallExpression(node) && isLogCall(node.expression)) {
      function visitArgument(argument: ts.Node): void {
        if (found) return;
        if ((ts.isIdentifier(argument) || ts.isPrivateIdentifier(argument)) && isSensitiveName(argument.text.replace(/^#/, ''))) {
          found = true;
          return;
        }
        if ((ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) && containsCredentialLiteral(argument.text)) {
          found = true;
          return;
        }
        if (ts.isPropertyAssignment(argument)) {
          const name = propertyName(argument.name);
          if (name && isSensitiveFieldName(name)) {
            found = !isPlaceholderExpression(argument.initializer);
            return;
          }
        }
        if (ts.isShorthandPropertyAssignment(argument) && isSensitiveFieldName(argument.name.text)) {
          found = true;
          return;
        }
        if (ts.isTemplateExpression(argument)) {
          const parts = [argument.head.text];
          for (const span of argument.templateSpans) {
            parts.push(isPlaceholderExpression(span.expression) ? 'placeholder' : 'interpolated-value');
            parts.push(span.literal.text);
          }
          if (containsCredentialLiteral(parts.join(''))) {
            found = true;
            return;
          }
        }
        ts.forEachChild(argument, visitArgument);
      }
      node.arguments.forEach(visitArgument);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return found;
}

function files(root: string): string[] {
  if (!statSync(root).isDirectory()) return [];
  return readdirSync(root).flatMap((name) => {
    const path = join(root, name);
    if (name === 'node_modules' || name === '.git' || name === 'dist') return [];
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

export function checkSecrets(root = resolve('.')): string[] {
  const errors: string[] = [];
  let tracked: Set<string> | undefined;
  try {
    const output = execFileSync('git', ['ls-files', '--cached'], { cwd: root, encoding: 'utf8' });
    tracked = new Set(
      output
        .split(/\r?\n/)
        .filter(Boolean)
        .map((path) => path.replace(/\\/g, '/')),
    );
  } catch {
    tracked = undefined;
  }
  for (const file of files(root)) {
    const rel = relative(root, file).replace(/\\/g, '/');
    const name = basename(file);
    if (/^\.env(?:\.|$)/.test(name) && !envTemplates.has(name) && (tracked === undefined || tracked.has(rel))) {
      errors.push(`R3: environment file must not be committed: ${rel}`);
    }
    if (/(^|\/)(\.env(?:\.|$))/.test(rel) && !envTemplates.has(name)) continue;
    const text = readFileSync(file, 'utf8');
    const secretPatterns = [
      /(?:AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{36}|sk-[A-Za-z0-9]{20,})/,
      /AKIA[A-Z0-9]{16}/,
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    ];
    if (secretPatterns.some((pattern) => pattern.test(text))) {
      errors.push(`R3: possible real secret detected: ${rel}`);
    }
    if (/\.[cm]?[jt]sx?$/i.test(name) && containsSensitiveLog(text, file)) {
      errors.push(`R3: sensitive value logged: ${rel}`);
    }
  }
  return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const errors = checkSecrets();
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log('Secret file and secret pattern checks passed.');
}

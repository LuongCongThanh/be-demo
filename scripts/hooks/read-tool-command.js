// Print the Bash command a tool call runs, whatever agent sent it:
// - Claude Code / Copilot (Claude-compatible events): tool_input.command
// - Copilot native payloads: toolArgs or toolCalls[].args, as an object or a JSON-encoded string
// Exits 2 when the payload names no command, so the calling hook blocks.

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  input += chunk;
});

// Copilot sends tool arguments as a JSON-encoded string; other agents send an object.
function parseArgs(args) {
  if (typeof args !== 'string') return args;
  try {
    return JSON.parse(args);
  } catch {
    return undefined;
  }
}

process.stdin.on('end', () => {
  let payload;
  try {
    payload = JSON.parse(input);
  } catch {
    process.stderr.write('Unable to parse the hook payload as JSON.\n');
    process.exitCode = 2;
    return;
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    process.stderr.write('The hook payload must be a JSON object.\n');
    process.exitCode = 2;
    return;
  }

  const toolArgs = parseArgs(payload.toolArgs);
  const directCommands = [toolArgs?.command, toolArgs?.cmd, payload.tool_input?.command];
  const directCommand = directCommands.find((command) => typeof command === 'string' && command.trim().length > 0);
  if (typeof directCommand === 'string') {
    process.stdout.write(directCommand);
    return;
  }

  const bashCalls = Array.isArray(payload.toolCalls)
    ? payload.toolCalls.filter((call) => typeof call?.name === 'string' && call.name.toLowerCase() === 'bash')
    : [];
  if (bashCalls.length > 0) {
    const commands = bashCalls.map((call) => parseArgs(call.args)?.command);
    if (commands.some((command) => typeof command !== 'string' || command.trim().length === 0)) {
      process.stderr.write('A Bash tool call is missing its command.\n');
      process.exitCode = 2;
      return;
    }

    process.stdout.write(commands.join('\n;\n'));
    return;
  }

  process.stderr.write('No Bash command was found in the hook payload.\n');
  process.exitCode = 2;
});

// Execution order of real-API test cases on a shared environment, and the rules that keep their data valid:
// unique ids, no cycle, no retry on a write, one consumer per one-shot resource, every reader before its consumer.
//   test: { id, needs: [resource], consumes: [resource], dependsOn: [id], mutates: bool, retries: number }
export function analyseSchedule(tests) {
  const problems = [];
  const ids = tests.map(item => item.id);
  const idSet = new Set(ids);
  if (idSet.size !== ids.length) problems.push('test ids must be unique');
  const indegree = new Map(ids.map(id => [id, 0]));
  const dependents = new Map(ids.map(id => [id, []]));
  for (const [index, item] of tests.entries()) {
    if (typeof item.id !== 'string' || !item.id) problems.push(`tests[${index}].id must be a non-empty string`);
    if (item.mutates && item.retries !== 0) problems.push(`${item.id}: a write needs retries = 0`);
    for (const dependency of item.dependsOn ?? []) {
      if (dependency === item.id) problems.push(`${item.id}: cannot depend on itself`);
      else if (!idSet.has(dependency)) problems.push(`${item.id}: missing dependency ${dependency}`);
      else {
        indegree.set(item.id, indegree.get(item.id) + 1);
        dependents.get(dependency).push(item.id);
      }
    }
  }
  const queue = ids.filter(id => indegree.get(id) === 0);
  const order = [];
  const left = new Map(indegree);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const id = queue[cursor];
    order.push(id);
    for (const dependent of dependents.get(id) ?? []) {
      left.set(dependent, left.get(dependent) - 1);
      if (left.get(dependent) === 0) queue.push(dependent);
    }
  }
  if (order.length !== idSet.size) problems.push(`dependency cycle: ${ids.filter(id => left.get(id) > 0).join(', ')}`);

  const reaches = (from, target, seen = new Set()) => {
    if (from === target) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return (dependents.get(from) ?? []).some(next => reaches(next, target, seen));
  };
  const resources = new Set(tests.flatMap(item => [...(item.needs ?? []), ...(item.consumes ?? [])]));
  for (const resource of [...resources].sort()) {
    const consumers = tests.filter(item => (item.consumes ?? []).includes(resource));
    if (consumers.length > 1) problems.push(`${resource}: consumed by several tests: ${consumers.map(item => item.id).join(', ')}`);
    const consumer = consumers[0];
    if (!consumer) continue;
    for (const reader of tests.filter(item => item.id !== consumer.id && (item.needs ?? []).includes(resource))) {
      if (!reaches(reader.id, consumer.id)) problems.push(`${resource}: ${reader.id} must run before ${consumer.id} consumes it (add a dependsOn path)`);
    }
  }
  return { order, problems };
}

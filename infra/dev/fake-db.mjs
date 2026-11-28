/* A stand-in for the DynamoDB document client, for local development and tests.
   Supports the calls the API makes: Get, Put, Delete (both with a condition), TransactWrite (Put and Delete, all or nothing), and
   Query on the table or on GSI1. Conditions: attribute_exists(a), attribute_not_exists(a) and a = :v (or <>, <, >, <=, >=),
   joined with AND and OR (no brackets), names as #n. Time to live isn't simulated: the API checks expiresAt itself.
   Optionally saved to a JSON file. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const refused = (name) => Object.assign(new Error('The conditional request failed'), { name });
function holds(expr, item, names = {}, values = {}) {
  if (!expr) return true;
  const attr = (n) => (item ? item[n.startsWith('#') ? names[n] : n] : undefined);
  return expr.split(/\s+OR\s+/).some(any => any.split(/\s+AND\s+/).every(raw => {
    const atom = raw.trim();
    let m = /^attribute_(not_)?exists\(\s*([#\w]+)\s*\)$/.exec(atom);
    if (m) return m[1] ? attr(m[2]) === undefined : attr(m[2]) !== undefined;
    m = /^([#\w]+)\s*(=|<>|<=|>=|<|>)\s*(:\w+)$/.exec(atom);
    if (!m) throw new Error('FakeDb: unsupported condition ' + atom);
    const a = attr(m[1]), b = values[m[3]];
    if (a === undefined) return false;
    return { '=': a === b, '<>': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b }[m[2]];
  }));
}

export class FakeDb {
  constructor(file) {
    this.file = file;
    this.items = new Map(file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []);
  }
  save() { if (this.file) writeFileSync(this.file, JSON.stringify([...this.items])); }
  async send(cmd) {
    const i = cmd.input, key = (k) => `${k.PK}|${k.SK}`;
    const ok = (x, k) => holds(x.ConditionExpression, this.items.get(key(k)), x.ExpressionAttributeNames, x.ExpressionAttributeValues);
    switch (cmd.constructor.name) {
      case 'GetCommand': { const it = this.items.get(key(i.Key)); return { Item: it && structuredClone(it) }; }
      case 'PutCommand':
        if (!ok(i, i.Item)) throw refused('ConditionalCheckFailedException');
        this.items.set(key(i.Item), structuredClone(i.Item)); this.save(); return {};
      case 'DeleteCommand':
        if (!ok(i, i.Key)) throw refused('ConditionalCheckFailedException');
        this.items.delete(key(i.Key)); this.save(); return {};
      case 'TransactWriteCommand': {
        const steps = i.TransactItems.map(t => (t.Put ? ['put', t.Put, t.Put.Item] : t.Delete ? ['delete', t.Delete, t.Delete.Key] : null));
        if (steps.some(s => !s)) throw new Error('FakeDb: unsupported transaction step');
        if (!steps.every(([, x, k]) => ok(x, k))) throw refused('TransactionCanceledException');
        for (const [kind, , k] of steps) { if (kind === 'put') this.items.set(key(k), structuredClone(k)); else this.items.delete(key(k)); }
        this.save(); return {};
      }
      case 'QueryCommand': {
        const v = i.ExpressionAttributeValues, all = [...this.items.values()];
        let out = i.IndexName === 'GSI1'
          ? all.filter(x => x.GSI1PK === v[':p']).sort((a, b) => (a.GSI1SK < b.GSI1SK ? -1 : 1))
          : all.filter(x => x.PK === v[':p'] && (!v[':s'] || x.SK.startsWith(v[':s']))).sort((a, b) => (a.SK < b.SK ? -1 : 1));
        if (i.ScanIndexForward === false) out.reverse();
        return { Items: out.map(x => structuredClone(x)) };
      }
    }
    throw new Error('FakeDb: unsupported ' + cmd.constructor.name);
  }
}

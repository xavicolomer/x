/* Reads what people asked Kobo's AI, what it answered and what it made (infra/lambda/chats.mjs), to find what it gets wrong. By hand, with
   the AWS account's own credentials; nothing it prints or saves goes in this repository, which is public. Admin's Chats shows the same.
     node tools/chats.mjs                     the last 7 days, a message at a time
       --days 90                              further back, as far as they go
       --who 3f9a                             one person's (the short code it prints), while their account is still linked (90 days)
       --wrong                                only ones with an error, a check failed, or a list of what Kobo can't do
       --pictures <folder>                    saves the pictures Kobo drew there (outside this repository), and says which is whose
       --full                                 with the actions and results as they went
       --sums                                 only what each person's messages took: how many, tokens, time and dollars
     node tools/chats.mjs --forget <account id> --yes    deletes a person's linked chats and keeps no more of theirs (they asked, "My data") */
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chatPage, chatPk, chatSk, noChats } from '../infra/lambda/chats.mjs';

const say = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
/* A message in words: what they wrote, each round's answer, then what it came to. */
export function chatSaid(m, full = false) {
  const out = [`${m.at ? new Date(m.at).toISOString().slice(0, 16).replace('T', ' ') : m.day}  ${m.who || '(no link)'}${m.wrong ? '  (!)' : ''}  ${(m.ms / 1000).toFixed(1)} s, ${m.tokens} tokens, $${m.dollars.toFixed(4)}  ${m.chat}`, `  > ${m.text}`];
  for (const r of m.rounds) {
    const at = `  ${r.what}${r.pictures ? `, ${r.pictures} picture(s)` : ''}:`;
    for (const a of r.answers) out.push(`  answered: ${a.ask} -> ${a.answer}`);
    for (const e of r.errors) out.push(`  sent back: ${e}`);
    for (const x of r.results) if (x && (x.error || x.check || x.note)) out.push(`  Kobo: ${say(x.error || x.check || x.note)}`);
    if (r.error) out.push(`${at} ERROR ${r.error}`);
    if (r.do) out.push(`${at} ${JSON.stringify(r.do)}`);
    if (r.say) out.push(`${at} ${r.say}`);
    if (r.what === 'design' && !r.error && !r.questions.length) out.push(`${at} ${r.name || 'a draft'} ${JSON.stringify(r.patch)}`);
    for (const q of r.questions) out.push(`  asks: ${say((q && q.ask) || q)}`);
    for (const u of r.unsupported) out.push(`  can't: ${u}`);
    for (const u of r.assumptions) out.push(`  assumed: ${u}`);
    if (full && r.results.length) out.push(`  RESULTS ${JSON.stringify(r.results)}`);
  }
  if (m.made) {
    if (m.made.say) out.push(`  shown: ${m.made.say}`);
    if (m.made.design) out.push(`  made: ${m.made.name} ${JSON.stringify(m.made.design)}`);
    for (const c of m.made.checks || []) out.push(`  failed: ${c}`);
    if (m.made.picture) out.push('  (a picture of it)');
  }
  return out.join('\n');
}

async function main() {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, has = (k) => process.argv.includes(k);
  const need = createRequire(new URL('../infra/package.json', import.meta.url));
  const { DynamoDBClient, ListTablesCommand } = need('@aws-sdk/client-dynamodb'), { DynamoDBDocumentClient, QueryCommand, DeleteCommand, PutCommand } = need('@aws-sdk/lib-dynamodb');
  const client = new DynamoDBClient({ region: 'eu-west-1' }), db = DynamoDBDocumentClient.from(client);
  const TableName = (await client.send(new ListTablesCommand({ ExclusiveStartTableName: 'Kobo-', Limit: 20 }))).TableNames.find(n => n.startsWith('Kobo-Table'));
  if (!TableName) throw new Error('No Kobo table in this AWS account');
  const page = (input) => db.send(new QueryCommand({ TableName, ...input }));
  const every = async (pk, sk) => { const out = []; let start; do { const r = await page({ KeyConditionExpression: 'PK = :p AND begins_with(SK, :s)', ExpressionAttributeValues: { ':p': pk, ':s': sk }, ExclusiveStartKey: start }); out.push(...r.Items); start = r.LastEvaluatedKey; } while (start); return out; };
  const forget = arg('--forget');
  if (forget) {
    const links = await every(`USER#${forget}`, 'CHAT#');
    if (!has('--yes')) return console.log(`${links.length} messages would be deleted, and no more kept. Add --yes to do it.`);
    await db.send(new PutCommand({ TableName, Item: { ...noChats(forget), at: Date.now() } }));     // first, so none slips in while they go
    for (const l of links) {
      for (const r of await every(chatPk(l.at), chatSk(l.at, l.chat))) await db.send(new DeleteCommand({ TableName, Key: { PK: r.PK, SK: r.SK } }));
      await db.send(new DeleteCommand({ TableName, Key: { PK: l.PK, SK: l.SK } }));      // the link last: a run cut short can be done again
    }
    return console.log(`${links.length} messages deleted; no more of theirs will be kept.`);
  }
  const days = Number(arg('--days', 7)) || 7, since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10), who = arg('--who'), all = [];
  for (let before = ''; before !== null;) {
    const r = await chatPage({ page, now: Date.now(), before });
    all.push(...r.chats.filter(m => m.day >= since && (!who || (m.who || '').startsWith(who))));
    before = r.next && r.chats.some(m => m.day >= since) ? r.next : null;
  }
  const shown = has('--wrong') ? all.filter(m => m.wrong) : all, dir = arg('--pictures');
  if (dir) {
    const to = resolve(dir), rel = relative(fileURLToPath(new URL('..', import.meta.url)), to);
    if (!isAbsolute(rel) && !rel.startsWith('..')) throw new Error('Pick a folder outside this repository: it’s public');
    mkdirSync(to, { recursive: true });
    for (const m of shown) if (m.made && m.made.picture) writeFileSync(join(to, `${m.day}-${m.chat}.jpg`), Buffer.from(m.made.picture.split(',')[1], 'base64'));
  }
  if (!has('--sums')) for (const m of shown) console.log(chatSaid(m, has('--full')) + '\n');
  const people = new Map();
  for (const m of all) { const k = m.who || '(no link)', p = people.get(k) || { n: 0, wrong: 0, tokens: 0, ms: 0, dollars: 0 }; p.n++; p.wrong += m.wrong ? 1 : 0; p.tokens += m.tokens; p.ms += m.ms; p.dollars += m.dollars; people.set(k, p); }
  console.log(`${all.length} messages from ${people.size} people in ${days} days`);
  for (const [k, p] of people) console.log(`  ${k}: ${p.n} messages, ${p.wrong} to look at, ${p.tokens} tokens, ${(p.ms / p.n / 1000).toFixed(1)} s each, $${p.dollars.toFixed(4)}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

// Schema-bump check (manual, needs wrangler): an "old" tenant created by a build with a different SCHEMA must
// reseed cleanly on first use by the current build, clearing the Worker's _-tables, while its cookie and the
// LimiterDO counters survive. Usage: node test/schema-bump.mjs seed|verify   (see the report for the two dev runs)
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { startFake } from './fake-anthropic.mjs'

const B = 'http://localhost:8787'
const STATE = process.env.STATE_FILE || '/tmp/schema-bump.json'
const go = async (path, cookie, opts = {}) => {
  const r = await fetch(B + path, { ...opts, headers: { ...(opts.headers || {}), ...(cookie ? { cookie } : {}) }, redirect: 'manual' })
  const set = r.headers.getSetCookie?.()[0]
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  return { status: r.status, json, set }
}

if (process.argv[2] === 'seed') {
  const fake = await startFake()
  const first = await go('/')
  const cookie = first.set.split(';')[0]
  await go('/api/chat', cookie, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sid: 'old', text: 'hello' }) })
  const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE')])
  await go('/api/audio?sid=old&role=customer', cookie, { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: wav })
  await go('/api/sessions/old/takeover', cookie, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"clerk":"A"}' })
  const who = (await go('/api/whoami', cookie)).json
  const lines = (await go('/api/interactions?sid=old', cookie)).json
  fs.writeFileSync(STATE, JSON.stringify({ cookie, who, lines: lines.length }))
  console.log('seeded', who.bank, 'lines', lines.length, 'turns_left', who.turns_left)
  fake.close()
} else {
  const { cookie, who: old } = JSON.parse(fs.readFileSync(STATE, 'utf8'))
  const who = (await go('/api/whoami', cookie)).json
  assert.equal(who.tenant, old.tenant, 'cookie still valid: same tenant')
  assert.notEqual(who.bank.seeded_at, old.bank.seeded_at, 'bank reseeded')
  assert.equal(who.bank.chats, 0, '_chat cleared')
  assert.equal(who.turns_left, old.turns_left, 'LimiterDO counters survive a bank reseed')
  assert.deepEqual((await go('/api/interactions?sid=old', cookie)).json, [], '_interactions cleared')
  assert.equal((await go('/api/audio/1', cookie)).status, 404, '_audio cleared')
  assert.deepEqual((await go('/api/sessions', cookie)).json.sessions, [], '_sessions cleared')
  const c = (await go('/api/console', cookie)).json
  assert.ok(Array.isArray(c.sms) && c.sms.length === 0 && Array.isArray(c.change_requests), 'fresh domain tables')
  const again = (await go('/api/whoami', cookie)).json
  assert.equal(again.bank.seeded_at, who.bank.seeded_at, 'reseeds once, not on every request')
  console.log('schema bump: all checks pass')
}

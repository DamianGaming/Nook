// Checks the time zone helpers. Run: node tests/unit/timezone.mjs
import { localTime, zoneDiff, validZone } from '../../src/timezone.js'
let fails = 0
const ok = (n, c) => { console.log(c ? 'ok  ' : 'FAIL', n); if (!c) fails++ }
const t = new Date('2026-01-15T12:00:00Z') // winter: London is UTC+0, Tokyo +9, New York -5, Kolkata +5:30
ok('valid zone', validZone('Europe/London') && !validZone('Nope/Nowhere'))
ok('local time', /12:00/.test(localTime('Europe/London', t)) && /9:00/.test(localTime('Asia/Tokyo', t)) )
ok('same time', zoneDiff('Europe/London', t, 'Europe/London') === 'Same time as you')
ok('ahead', zoneDiff('Asia/Tokyo', t, 'Europe/London') === '9 hours ahead')
ok('behind', zoneDiff('America/New_York', t, 'Europe/London') === '5 hours behind')
ok('half hours', zoneDiff('Asia/Kolkata', t, 'Europe/London') === '5 hours 30 min ahead')
ok('one hour is singular', zoneDiff('Europe/Paris', t, 'Europe/London') === '1 hour ahead')
ok('daylight saving is handled', zoneDiff('America/New_York', new Date('2026-07-15T12:00:00Z'), 'Europe/London') === '5 hours behind' && zoneDiff('Europe/London', new Date('2026-07-15T12:00:00Z'), 'UTC') === '1 hour ahead')
ok('empty is empty', localTime('', t) === '' && zoneDiff('', t, 'UTC') === '')
process.exit(fails ? 1 : 0)

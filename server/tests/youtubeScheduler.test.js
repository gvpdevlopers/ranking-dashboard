import assert from 'node:assert/strict'
import {isAfterYouTubeDailyCheck} from '../services/youtube.js'
assert.equal(isAfterYouTubeDailyCheck(new Date('2026-12-15T04:29:59Z')),false)
assert.equal(isAfterYouTubeDailyCheck(new Date('2026-12-15T04:30:00Z')),true)
assert.equal(isAfterYouTubeDailyCheck(new Date('2026-12-15T18:29:00Z')),true)
assert.equal(isAfterYouTubeDailyCheck(new Date('2026-12-15T18:30:00Z')),false)
console.log('PASS: YouTube catch-up uses the 10:00 AM Asia/Kolkata boundary')

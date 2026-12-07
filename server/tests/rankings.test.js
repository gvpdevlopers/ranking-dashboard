import test from 'node:test'
import assert from 'node:assert/strict'
import {comparePositions,parseDate,allowedMetric} from '../utils/rankings.js'
const ranked=position=>({position,status:'ranked'})
test('comparison uses previous minus current and never coerces missing positions',()=>{assert.equal(comparePositions(ranked(8),ranked(15)),7);assert.equal(comparePositions(ranked(14),ranked(8)),-6);assert.equal(comparePositions(ranked(10),ranked(10)),0);assert.equal(comparePositions({position:null,status:'unknown'},ranked(5)),null);assert.equal(comparePositions(ranked(5),{position:null,status:'not_found_within_depth'}),null);assert.equal(comparePositions(ranked(5),ranked(0)),null)})
test('date and platform metric validation reject invalid inputs',()=>{assert.equal(parseDate('2026-02-30'),null);assert.equal(parseDate('2026-1-01'),null);assert.equal(parseDate('2026-12-01').toISOString(),'2026-12-01T00:00:00.000Z');assert.equal(allowedMetric('google_india','channel_video_rank'),false);assert.equal(allowedMetric('youtube_usa','average_position'),false);assert.equal(allowedMetric('youtube_india','channel_video_rank'),true)})

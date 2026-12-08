import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareTrackerRecords } from '../../client/src/utils/trackerComparison.js'

const record = (date, position, extra = {}) => ({ keywordId: 'one', date, position, status: 'ranked', source: 'manual', metricType: 'exact_rank', ...extra })
const current = record('2026-12-08', 8)
const base = { current, startDate: '2026-12-01', records: [] }

test('compares selected and previous calendar dates, including a record immediately before the grid', () => {
 const previous = record('2026-12-07', 10)
 assert.equal(compareTrackerRecords({ ...base, mode: 'selected', previousDate: '2026-12-07', displayedPrevious: previous }).change, 2)
 assert.equal(compareTrackerRecords({ ...base, mode: 'calendar', startDate: '2026-12-08', records: [previous] }).change, 2)
 assert.equal(compareTrackerRecords({ ...base, mode: 'selected', previousDate: '2026-12-08', displayedPrevious: current }), null)
 assert.equal(compareTrackerRecords({ ...base, mode: 'selected', previousDate: '2026-12-09', displayedPrevious: previous }), null)
})
test('previous available finds the latest compatible numeric measurement without mixing provenance', () => {
 const records = [record('2026-12-01', 14), record('2026-12-06', 12), record('2026-12-07', 2, { source: 'excel_import' }), record('2026-12-07', null, { status: 'not_checked' })]
 const result = compareTrackerRecords({ ...base, mode: 'available', records })
 assert.equal(result.change, 4)
 assert.equal(result.previousDate, '2026-12-06')
 assert.equal(compareTrackerRecords({ ...base, mode: 'calendar', displayedPrevious: records.at(-1), records }), null)
})
test('rejects different sources, measurement types and YouTube channel sets', () => {
 assert.equal(compareTrackerRecords({ ...base, mode: 'calendar', displayedPrevious: record('2026-12-07', 10, {source:'excel_import'}) }), null)
 assert.equal(compareTrackerRecords({ ...base, mode: 'calendar', displayedPrevious: record('2026-12-07', 10, {metricType:'average_position'}) }), null)
 const video = record('2026-12-08', 5, { source:'youtube_api', metricType:'channel_video_rank', metadata:{channelSetKey:'a'} })
 const old = record('2026-12-07', 8, { source:'youtube_api', metricType:'channel_video_rank', metadata:{channelSetKey:'b'} })
 assert.equal(compareTrackerRecords({ ...base, current:video, mode:'calendar', displayedPrevious:old }), null)
})
test('reports declines and unchanged positions without treating missing as zero', () => {
 assert.equal(compareTrackerRecords({ ...base, mode:'calendar', displayedPrevious:record('2026-12-07', 5) }).change, -3)
 assert.equal(compareTrackerRecords({ ...base, mode:'calendar', displayedPrevious:record('2026-12-07', 8) }).change, 0)
 assert.equal(compareTrackerRecords({ ...base, mode:'calendar', displayedPrevious:undefined }), null)
})


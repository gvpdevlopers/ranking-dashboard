import {test} from 'node:test'
import assert from 'node:assert/strict'
import {displayedPosition,displayedMovement} from '../../client/src/utils/trackerDisplay.js'
const average=position=>({metricType:'average_position',position})
test('Search Console positions round only for display and movement matches displayed numbers',()=>{const before=average(4.71),after=average(4.5);assert.equal(displayedPosition(before),5);assert.equal(displayedPosition(after),5);assert.equal(displayedMovement(before,after),0);assert.equal(after.position,4.5);assert.equal(displayedMovement(average(10.7),average(8.3)),3)})
test('exact rankings remain unchanged and missing data is not treated as zero',()=>{assert.equal(displayedPosition({metricType:'exact_rank',position:8}),8);assert.equal(displayedPosition(undefined),undefined);assert.equal(displayedMovement({metricType:'exact_rank',position:10},{metricType:'exact_rank',position:8}),2)})

import assert from 'node:assert/strict'
import {test} from 'node:test'
import {isAfterDailyCheck,startSearchConsoleScheduler} from '../services/searchConsoleScheduler.js'
import {finalizedDates,pacificDate} from '../services/searchConsole.js'

test('catch-up begins at 09:15 India time and remains available until midnight',()=>{
 assert.equal(isAfterDailyCheck(new Date('2026-12-09T03:44:59Z')),false)
 assert.equal(isAfterDailyCheck(new Date('2026-12-09T03:45:00Z')),true)
 assert.equal(isAfterDailyCheck(new Date('2026-12-09T18:29:59Z')),true)
 assert.equal(isAfterDailyCheck(new Date('2026-12-09T18:30:00Z')),false)
})
test('environment can disable the scheduler',()=>{
 const previous=process.env.GSC_SCHEDULER_ENABLED
 try{process.env.GSC_SCHEDULER_ENABLED='false';assert.equal(startSearchConsoleScheduler(),null)}finally{if(previous===undefined)delete process.env.GSC_SCHEDULER_ENABLED;else process.env.GSC_SCHEDULER_ENABLED=previous}
})

test('availability checks request finalized dates and select the latest fourteen',async()=>{
 const end=pacificDate();const offset=n=>{const d=new Date(end+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-n);return d.toISOString().slice(0,10)};let request
 const client={searchanalytics:{query:async args=>{request=args;return {data:{rows:Array.from({length:20},(_,i)=>({keys:[offset(i)]})).concat([{keys:[offset(0)]}])}}}}}
 const dates=await finalizedDates(client,'sc-domain:example.com')
 assert.equal(request.requestBody.dataState,'final');assert.deepEqual(request.requestBody.dimensions,['date']);assert.equal(dates.length,14);assert.equal(dates[0],offset(13));assert.equal(dates.at(-1),end)
})

import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import app from '../app.js'
import { connectDatabase } from '../config/db.js'
import Keyword from '../models/Keyword.js'
import RankingRecord from '../models/RankingRecord.js'
import TrackingJob from '../models/TrackingJob.js'
import { startSearchConsoleSync } from '../services/searchConsoleScheduler.js'
import { pacificDate } from '../services/searchConsole.js'
const name=`ranking_gsc_test_${Date.now()}_${Math.floor(Math.random()*100000)}`
await connectDatabase(`mongodb://127.0.0.1:27029/${name}`)
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}/api/search-console`
const date=new Date(`${pacificDate()}T00:00:00Z`);date.setUTCDate(date.getUTCDate()-3);const day=date.toISOString().slice(0,10)
const requests=[]
const client={sites:{get:async()=>({data:{}})},searchanalytics:{query:async({requestBody:b})=>{requests.push(b);if(b.dimensions.length===1)return {data:{rows:[{keys:[day]}]}};await new Promise(r=>setTimeout(r,40));const country=b.dimensionFilterGroups[0].filters[0].expression;if(b.dimensionFilterGroups[0].filters[1].expression.toLowerCase().includes('beta'))return {data:{rows:[]}};return {data:{rows:[{keys:[day,'Alpha',country],clicks:2,impressions:10,ctr:.2,position:10},{keys:[day,'ALPHA',country],clicks:3,impressions:30,ctr:.1,position:6}]}}}}}
const wait=async ids=>{for(let i=0;i<200;i++){const jobs=await TrackingJob.find({_id:{$in:ids}}).lean();if(jobs.length===ids.length&&jobs.every(j=>['completed','failed','partial'].includes(j.status)))return jobs;await new Promise(r=>setTimeout(r,30))}throw new Error('Timed out waiting for jobs')}
try {
 const [alpha]=await Keyword.create([{keyword:'Alpha',normalizedKeyword:'alpha'},{keyword:'Beta',normalizedKeyword:'beta'}]);await RankingRecord.create({keywordId:alpha._id,platform:'google_india',date:new Date(day+'T00:00:00Z'),source:'excel_import',metricType:'exact_rank',position:3,status:'ranked'})
 let response=await fetch(base+'/settings',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({property:'sc-domain:example.com',india:true,usa:true})});assert.equal(response.status,200)
 const jobs=await startSearchConsoleSync('manual',{client});assert.equal(jobs.length,2);await assert.rejects(()=>startSearchConsoleSync('manual',{client}),{status:409});const done=await wait(jobs.map(j=>j._id));assert.ok(done.every(j=>j.status==='completed'&&j.successfulCount===2&&j.noDataCount===1&&j.recordsSaved===1))
 let records=await RankingRecord.find({source:'google_search_console'}).lean();assert.equal(records.length,2);assert.deepEqual(new Set(records.map(r=>r.platform)),new Set(['google_india','google_usa']));for(const record of records){assert.equal(record.position,7);assert.equal(record.metricType,'average_position');assert.equal(record.metadata.impressions,40);assert.equal(record.metadata.clicks,5);assert.equal(record.metadata.ctr,.125)}assert.equal((await RankingRecord.findOne({source:'excel_import'})).position,3)
 assert.ok(requests.filter(x=>x.dimensions.length===3).every(x=>x.type==='web'&&x.dataState==='final'))
 const repeat=await startSearchConsoleSync('manual',{client});await wait(repeat.map(j=>j._id));assert.equal(await RankingRecord.countDocuments({source:'google_search_console'}),2)
 const scheduled=await startSearchConsoleSync('scheduled',{client});await wait(scheduled.map(j=>j._id));assert.equal((await startSearchConsoleSync('scheduled',{client})).length,0)
 response=await fetch(base+'/settings',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({property:'sc-domain:other.com',india:true,usa:true})});assert.equal(response.status,409)
 const badClient={sites:{get:async()=>{const e=new Error('secret internal detail');e.response={status:403};throw e}},searchanalytics:client.searchanalytics};const bad=await startSearchConsoleSync('manual',{client:badClient});const failed=await wait(bad.map(j=>j._id));assert.ok(failed.every(j=>j.status==='failed'&&j.failedCount===2&&j.errors[0].includes('access denied')&&!j.errors[0].includes('secret')))
 console.log('PASS: country separation, weighted query variants, no data, idempotence, duplicate jobs, property protection and sanitized access failures')
}finally{await mongoose.connection.dropDatabase();await new Promise(r=>server.close(r));await mongoose.disconnect()}

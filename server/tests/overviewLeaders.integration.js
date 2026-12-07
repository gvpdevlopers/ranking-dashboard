import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import app from '../app.js'
import {connectDatabase} from '../config/db.js'
import Keyword from '../models/Keyword.js'
import RankingRecord from '../models/RankingRecord.js'
import TrackingConfig from '../models/TrackingConfig.js'
await connectDatabase(`mongodb://127.0.0.1:27029/ranking_leaders_${Date.now()}`)
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}/api/overview`
try{
 const words=await Keyword.create(Array.from({length:7},(_,i)=>({keyword:`term ${i}`,normalizedKeyword:`term ${i}`})))
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),today=new Date(day+'T00:00:00Z'),before=new Date(today.getTime()-86400000),old=new Date(today.getTime()-10*86400000)
 const make=(k,platform,date,position,extra={})=>({keywordId:k._id,platform,date,position,source:'excel_import',metricType:platform.startsWith('google')?'exact_rank':'channel_video_rank',status:'ranked',...extra})
 await RankingRecord.insertMany([...words.map((k,i)=>make(k,'google_india',today,i===6?55:i+1)),make(words[0],'google_india',before,15),make(words[1],'google_india',before,10,{source:'manual'}),make(words[1],'google_india',today,null,{source:'manual',status:'not_checked'}),make(words[2],'google_usa',today,12),make(words[3],'youtube_india',today,18),make(words[4],'youtube_usa',today,22),make(words[4],'google_india',old,30),make(words[5],'google_usa',today,1,{source:'google_search_console',metricType:'average_position',status:'available'})])
 await TrackingConfig.create({platform:'youtube_usa',maxRankDepth:20})
 let r=await fetch(base+'?days=30&platformId=all'),x=await r.json();assert.equal(r.status,200,JSON.stringify(x));assert.equal(x.top.length,5);assert.equal(x.bottom.length,5);assert.equal(x.top[0].position,1);assert.equal(x.top[0].change,14);assert.equal(x.bottom[0].position,18);assert.ok(!x.bottom.some(v=>v.position===55||v.position===22));assert.ok(!x.top.some(v=>v.metricType==='average_position'))
 assert.equal(x.top.find(v=>v.keyword==='term 1'&&v.platform==='google_india').position,2);assert.equal(x.top.find(v=>v.keyword==='term 1'&&v.platform==='google_india').change,null)
 r=await fetch(base+'?days=30&platformId=google_usa');x=await r.json();assert.equal(x.top.length,1);assert.equal(x.top[0].position,12)
 r=await fetch(base+'?days=7&platformId=google_india');x=await r.json();assert.equal(x.top.length,5);assert.equal(x.top[0].change,14)
 await RankingRecord.create(make(words[0],'google_india',today,9,{source:'manual'}))
 r=await fetch(base+`/trend?days=7&keywordId=${words[0]._id}`);x=await r.json();assert.equal(r.status,200);assert.equal(x.records.length,3);assert.deepEqual(new Set(x.records.map(v=>v.source)),new Set(['excel_import','manual']))
 r=await fetch(base+'/trend?days=7&keywordId=invalid');assert.equal(r.status,400)
 console.log('PASS: top and bottom ranks, depth, sources, missing statuses, platform/date filters, previous change and trend')
}finally{await mongoose.connection.dropDatabase();await new Promise(r=>server.close(r));await mongoose.disconnect()}

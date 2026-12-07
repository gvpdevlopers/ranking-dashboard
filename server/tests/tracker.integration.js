import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import app from '../app.js'
import {connectDatabase} from '../config/db.js'
import Keyword from '../models/Keyword.js'
import RankingRecord from '../models/RankingRecord.js'

await connectDatabase(`mongodb://127.0.0.1:27029/ranking_tracker_test_${Date.now()}_${Math.floor(Math.random()*100000)}`)
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}/api/rankings`
const save=entries=>fetch(base+'/grid',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({platform:'google_india',metricType:'exact_rank',entries})})
try{
 const keywords=await Keyword.create(Array.from({length:30},(_,i)=>({keyword:`Keyword ${String(i).padStart(2,'0')}`,normalizedKeyword:`keyword ${String(i).padStart(2,'0')}`})))
 await RankingRecord.create({keywordId:keywords[0]._id,platform:'google_india',date:new Date('2026-01-01T00:00:00Z'),source:'excel_import',metricType:'exact_rank',status:'ranked',position:4})
 const entries=keywords.map((k,i)=>({keywordId:String(k._id),date:'2026-01-01',status:'ranked',position:i+1,expected:null}))
 let r=await save(entries);assert.equal(r.status,200);const saved=await r.json();assert.equal(saved.results.length,30);assert.ok(saved.results.every(x=>x.record))
 assert.equal((await RankingRecord.findOne({source:'excel_import'})).position,4)
 r=await save([entries[0]]);assert.equal(r.status,207);assert.match((await r.json()).results[0].error,/already exists/)
 const first=saved.results[0].record,expected={id:first._id,status:first.status,position:first.position}
 r=await save([{...entries[0],position:12,expected}]);assert.equal(r.status,200)
 r=await save([{...entries[0],position:18,expected}]);assert.equal(r.status,207);assert.match((await r.json()).results[0].error,/changed elsewhere/)
 r=await save([{...entries[1],date:'2026-01-02',position:0}]);assert.equal(r.status,400)
 r=await save([{...entries[1],date:'2026-01-02',status:'not_found_within_depth',position:null}]);assert.equal(r.status,200)
 r=await fetch(base+'/grid?platform=google_india&source=manual&metricType=exact_rank&from=2026-01-01&to=2026-01-02&limit=100');let result=await r.json();assert.equal(r.status,200);assert.equal(result.keywords.length,30);assert.equal(result.records.length,31);assert.equal(result.records.find(x=>String(x.keywordId)===String(keywords[0]._id)).position,12)
 r=await fetch(base+'/grid?platform=google_india&source=excel_import&metricType=exact_rank&from=2026-01-01&to=2026-01-02&limit=100');result=await r.json();assert.equal(result.records.length,1);assert.equal(result.records[0].position,4)
 r=await fetch(base+'/grid?platform=google_india&source=manual&metricType=exact_rank&includeImports=true&from=2026-01-01&to=2026-01-02&limit=100');result=await r.json();assert.equal(result.records.length,32);assert.deepEqual(new Set(result.records.filter(x=>String(x.keywordId)===String(keywords[0]._id)).map(x=>x.source)),new Set(['manual','excel_import']))
 r=await fetch(base+'/grid?platform=google_india&source=manual&metricType=exact_rank&includeImports=true&from=2026-01-02&to=2026-01-02&limit=100');result=await r.json();assert.ok(result.previous.some(x=>x.source==='excel_import'&&x.position===4));assert.ok(result.previous.some(x=>x.source==='manual'&&x.position===12))
 const ytRecord={keywordId:keywords[0]._id,platform:'youtube_india',date:new Date('2026-01-01T00:00:00Z'),source:'excel_import',metricType:'channel_video_rank',status:'ranked',position:6}
 await RankingRecord.create(ytRecord)
 r=await fetch(base+'/grid?platform=youtube_india&source=manual&metricType=video_rank&includeImports=true&from=2026-01-01&to=2026-01-02&limit=100');result=await r.json();assert.equal(result.records.length,1);assert.equal(result.records[0].position,6);assert.equal(result.records[0].metricType,'channel_video_rank')
 r=await fetch(base+'/grid',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({platform:'youtube_india',metricType:'video_rank',entries:[{keywordId:String(keywords[0]._id),date:'2026-01-01',metricType:'channel_video_rank',status:'ranked',position:5,expected:null}]})});assert.equal(r.status,200);assert.equal(await RankingRecord.countDocuments({keywordId:keywords[0]._id,platform:'youtube_india'}),2);assert.equal((await RankingRecord.findOne({platform:'youtube_india',source:'excel_import'})).position,6)
 r=await fetch(base+'/grid?platform=google_india&source=manual&metricType=exact_rank&from=2025-01-01&to=2026-01-02');assert.equal(r.status,400)
 console.log('PASS: 30-cell save, historical source protection, optimistic conflict checks, statuses and bounded grid queries')
}finally{await mongoose.connection.dropDatabase();await new Promise(r=>server.close(r));await mongoose.disconnect()}

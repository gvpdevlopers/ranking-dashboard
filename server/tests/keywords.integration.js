import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import app from '../app.js'
import {connectDatabase} from '../config/db.js'
import RankingRecord from '../models/RankingRecord.js'
import TrackedVideo from '../models/TrackedVideo.js'

const db=`ranking_keywords_test_${Date.now()}_${Math.floor(Math.random()*100000)}`
await connectDatabase(`mongodb://127.0.0.1:27029/${db}`)
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r))
const base=`http://127.0.0.1:${server.address().port}/api`
const request=(path,method='GET',body)=>fetch(base+path,{method,headers:{'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})})
try {
 const body={keyword:'  Alpha   Beta ',isActive:true,tracking:[{platform:'google_india'},{platform:'youtube_india',videoId:'AAAAAAAAAAA'}]}
 let r=await request('/keywords','POST',body);assert.equal(r.status,201);const keyword=await r.json();const id=keyword._id
 r=await request('/keywords','POST',{...body,keyword:'alpha beta'});assert.equal(r.status,409)
 r=await request('/keywords?search=alpha&platform=youtube&country=india');assert.equal((await r.json()).total,1)
 r=await request('/keywords?search='+encodeURIComponent('['));assert.equal(r.status,200);assert.equal((await r.json()).total,0)
 r=await request('/keywords?search='+encodeURIComponent('a.*'));assert.equal(r.status,200);assert.equal((await r.json()).total,0)
 r=await request(`/keywords/${id}`);assert.equal(r.status,200)
 await RankingRecord.create({keywordId:id,platform:'google_india',date:new Date('2026-01-01T00:00:00Z'),source:'excel_import',metricType:'exact_rank',position:7,status:'ranked'})
 r=await request(`/keywords/${id}`,'PUT',{...body,tracking:[{platform:'google_india'}]});assert.equal(r.status,200)
 assert.equal((await TrackedVideo.findOne({keywordId:id,platform:'youtube_india'})).isActive,false)
 r=await request(`/keywords/${id}`,'PUT',body);assert.equal(r.status,200)
 assert.equal((await TrackedVideo.findOne({keywordId:id,platform:'youtube_india'})).isActive,true)
 r=await request(`/keywords/${id}`,'DELETE');assert.equal(r.status,200);assert.equal(await RankingRecord.countDocuments({keywordId:id}),1)
 r=await request('/keywords/bulk-status','PATCH',{ids:[id],isActive:true});assert.equal((await r.json()).matched,1)
 r=await request('/rankings/manual','POST',{platform:'google_india',date:'2026-01-01',metricType:'exact_rank',entries:[{keywordId:id,status:'ranked',position:8}]});assert.equal(r.status,201)
 r=await request('/rankings/manual','POST',{platform:'google_india',date:'2026-01-01',metricType:'exact_rank',entries:[{keywordId:id,status:'ranked',position:8}]});assert.equal(r.status,409)
 r=await request('/rankings/manual','POST',{platform:'google_india',date:'2026-01-02',metricType:'exact_rank',entries:[{keywordId:id,status:'ranked',position:0}]});assert.equal(r.status,400)
 assert.equal(await RankingRecord.countDocuments({keywordId:id}),2)
 console.log('PASS: keyword CRUD, normalization, filters, target restoration, soft deletion, manual validation and source preservation')
} finally {await mongoose.connection.dropDatabase();await new Promise(r=>server.close(r));await mongoose.disconnect()}

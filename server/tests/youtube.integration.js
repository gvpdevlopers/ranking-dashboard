import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import app from '../app.js'
import { connectDatabase } from '../config/db.js'
import Keyword from '../models/Keyword.js'
import TrackingJob from '../models/TrackingJob.js'
import RankingRecord from '../models/RankingRecord.js'
import YouTubeRequestLog from '../models/YouTubeRequestLog.js'
import { startYouTubeJobs } from '../services/youtube.js'
process.env.YOUTUBE_API_KEY='test-key-not-real'
const name=`ranking_youtube_test_${Date.now()}_${Math.floor(Math.random()*100000)}`
await connectDatabase(`mongodb://127.0.0.1:27029/${name}`)
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}/api/youtube`
const api=async(path,method,body)=>fetch(base+path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined})
const wait=async jobs=>{for(let i=0;i<300;i++){const rows=await TrackingJob.find({_id:{$in:jobs.map(j=>j._id)}}).lean();if(rows.length===jobs.length&&rows.every(j=>['completed','partial','failed'].includes(j.status)))return rows;await new Promise(r=>setTimeout(r,50))}throw Error('Timed out')}
const calls=[]
const fetcher=async url=>{calls.push(new URL(url));await new Promise(r=>setTimeout(r,50));const region=url.searchParams.get('regionCode');const items=Array.from({length:50},(_,i)=>({id:{videoId:i===49&&region==='IN'?'AAAAAAAAAAA':`other${String(i).padStart(6,'0')}`}}));return {ok:true,status:200,json:async()=>({items})}}
try{
 const keyword=await Keyword.create({keyword:'alpha',normalizedKeyword:'alpha'});for(const platform of ['youtube_india','youtube_usa']){const r=await api('/videos','PUT',{keywordId:String(keyword._id),platform,videoId:platform==='youtube_india'?'AAAAAAAAAAA':'BBBBBBBBBBB',title:'Target',isActive:true});assert.equal(r.status,200,await r.text())}
 const jobs=await startYouTubeJobs({fetcher});assert.equal(jobs.length,2);await assert.rejects(()=>startYouTubeJobs({fetcher}),{status:409});let done=await wait(jobs);assert.ok(done.every(j=>j.status==='completed'&&j.successfulCount===1));assert.equal(calls.length,2);assert.ok(calls.every(u=>u.searchParams.get('maxResults')==='50'&&u.searchParams.get('order')==='relevance'&&u.searchParams.get('type')==='video'))
 const india=await RankingRecord.findOne({platform:'youtube_india',source:'youtube_api'}).lean(),usa=await RankingRecord.findOne({platform:'youtube_usa',source:'youtube_api'}).lean();assert.equal(india.position,50);assert.equal(india.status,'ranked');assert.equal(usa.position,null);assert.equal(usa.status,'not_found_within_depth');assert.equal(india.metadata.videoId,'AAAAAAAAAAA');assert.equal(usa.metadata.videoId,'BBBBBBBBBBB')
 done=await wait(await startYouTubeJobs({fetcher}));assert.ok(done.every(j=>j.skippedCount===1));assert.equal(calls.length,2)
 for(const platform of ['youtube_india','youtube_usa']){const r=await api('/schedule','PUT',{platform,enabled:true});assert.equal(r.status,200)}const scheduled=await startYouTubeJobs({trigger:'scheduled',fetcher});await wait(scheduled);assert.equal((await startYouTubeJobs({trigger:'scheduled',fetcher})).length,0);assert.equal(calls.length,2)
 const beta=await Keyword.create({keyword:'beta',normalizedKeyword:'beta'});await api('/videos','PUT',{keywordId:String(beta._id),platform:'youtube_india',videoId:'CCCCCCCCCCC',title:'',isActive:true});let attempts=0;const quotaFetcher=async()=>{attempts++;return {ok:false,status:403,json:async()=>({error:{errors:[{reason:'quotaExceeded'}]}})}};done=await wait(await startYouTubeJobs({platform:'youtube_india',keywordIds:[String(beta._id)],fetcher:quotaFetcher}));assert.equal(attempts,1);assert.equal(done[0].status,'failed');assert.match(done[0].errors[0],/quota exceeded/i);assert.equal(await RankingRecord.countDocuments({keywordId:beta._id}),0)
 const logs=await YouTubeRequestLog.find().lean();assert.equal(logs.length,3);assert.ok(!JSON.stringify(logs).includes('test-key-not-real'))
 console.log('PASS: target matching at position 50, countries, not found, daily deduplication, scheduling, lock, quota stop and request logging')
}finally{await mongoose.connection.dropDatabase();await new Promise(r=>server.close(r));await mongoose.disconnect()}

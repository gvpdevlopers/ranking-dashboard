import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import app from '../app.js'
import {connectDatabase} from '../config/db.js'
import Keyword from '../models/Keyword.js'
import RankingRecord from '../models/RankingRecord.js'
import TrackingJob from '../models/TrackingJob.js'
import {startYouTubeJobs,todayIndia} from '../services/youtube.js'
process.env.YOUTUBE_API_KEY='test-key-not-real'
await connectDatabase(`mongodb://127.0.0.1:27029/ranking_channel_test_${Date.now()}`)
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}/api`
const call=(path,method='GET',body)=>fetch(base+path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined})
const wait=async jobs=>{for(let i=0;i<200;i++){const x=await TrackingJob.find({_id:{$in:jobs.map(j=>j._id)}}).lean();if(x.length===jobs.length&&x.every(j=>['completed','failed','partial'].includes(j.status)))return x;await new Promise(r=>setTimeout(r,50))}throw Error('Job timeout')}
try{
 const channels=['UC'+'a'.repeat(22),'UC'+'b'.repeat(22),'UC'+'c'.repeat(22)],us=['UC'+'d'.repeat(22)]
 const k=await Keyword.create({keyword:'channel-test',normalizedKeyword:'channel-test'});const day=new Date(`${todayIndia()}T00:00:00Z`)
 await RankingRecord.create({keywordId:k._id,platform:'youtube_india',date:day,source:'youtube_api',metricType:'video_rank',position:4,status:'ranked',metadata:{videoId:'legacy12345'}})
 for(const [platform,ids] of [['youtube_india',channels],['youtube_usa',us]]){const r=await call(`/automation/settings/${platform}`,'PUT',{enabled:false,frequency:'daily',timezone:'Asia/Kolkata',maxRankDepth:50,keywordIds:null,channelIds:ids});assert.equal(r.status,200,await r.text())}
 const calls=[];const fetcher=async url=>{calls.push(new URL(url));const india=url.searchParams.get('regionCode')==='IN';return {ok:true,status:200,json:async()=>({items:Array.from({length:50},(_,i)=>({id:{videoId:`video${String(i).padStart(6,'0')}`},snippet:{channelId:india&&i===3?channels[2]:india&&i===5?channels[0]:'UC'+'z'.repeat(22),title:`Video ${i}`}}))})}}
 const jobs=await startYouTubeJobs({fetcher});assert.equal(jobs.length,2);const completed=await wait(jobs);assert.ok(completed.every(j=>j.status==='completed'));assert.equal(calls.length,2)
 const india=await RankingRecord.findOne({keywordId:k._id,platform:'youtube_india',metricType:'channel_video_rank'}).lean(),usa=await RankingRecord.findOne({keywordId:k._id,platform:'youtube_usa',metricType:'channel_video_rank'}).lean();assert.equal(india.position,4);assert.equal(india.metadata.channelId,channels[2]);assert.equal(usa.position,null);assert.equal(usa.status,'not_found_within_depth');assert.equal(await RankingRecord.countDocuments({keywordId:k._id,metricType:'video_rank'}),1)
 const yesterday=new Date(day.getTime()-86400000)
 await RankingRecord.create({keywordId:k._id,platform:'youtube_india',date:yesterday,source:'youtube_api',metricType:'channel_video_rank',position:8,status:'ranked',metadata:{channelSetKey:channels.slice().sort().join(','),videoId:'different12'}})
 let r=await call(`/rankings/grid?platform=youtube_india&source=youtube_api&metricType=channel_video_rank&from=${todayIndia()}&to=${todayIndia()}&page=1&limit=100`);assert.equal(r.status,200);assert.equal((await r.json()).records[0].position,4)
 r=await call(`/analytics?from=${yesterday.toISOString().slice(0,10)}&to=${todayIndia()}&platform=youtube&country=india&metricType=channel_video_rank&source=youtube_api&keyword=${k._id}`);assert.equal(r.status,200);const analytics=await r.json();assert.equal(analytics.metrics.improved,1);assert.equal(analytics.keywordTrend.length,2)
 r=await call('/overview?days=30&platform=all&country=all&platformId=all');assert.equal(r.status,200);const overview=await r.json();const leader=overview.top.find(x=>x.platform==='youtube_india');assert.equal(leader?.change,4)
 const duplicate=await wait(await startYouTubeJobs({platform:'youtube_india',fetcher}));assert.equal(duplicate[0].skippedCount,1);assert.equal(calls.length,2)
 r=await call('/automation/settings/youtube_india','PUT',{enabled:false,frequency:'daily',timezone:'Asia/Kolkata',maxRankDepth:50,keywordIds:null,channelIds:['invalid']});assert.equal(r.status,400)
 console.log('PASS: channel configuration, earliest matching channel, country separation, missing, fixed-video preservation, tracker, duplicates and validation')
}finally{await mongoose.connection.dropDatabase();await new Promise(r=>server.close(r));await mongoose.disconnect()}

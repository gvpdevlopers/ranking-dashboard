import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import app from '../app.js'
import { connectDatabase } from '../config/db.js'
import Keyword from '../models/Keyword.js'
import TrackedVideo from '../models/TrackedVideo.js'
import TrackingJob from '../models/TrackingJob.js'
import SearchConsoleSettings from '../models/SearchConsoleSettings.js'
import RankingRecord from '../models/RankingRecord.js'
import { startSearchConsoleSync } from '../services/searchConsoleScheduler.js'
import { startYouTubeJobs } from '../services/youtube.js'
import { nextRun } from '../controllers/automation.js'
process.env.YOUTUBE_API_KEY='not-a-real-test-key'
await connectDatabase(`mongodb://127.0.0.1:27029/ranking_automation_test_${Date.now()}_${Math.floor(Math.random()*1e6)}`)
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}/api/automation`
const request=async(path,method='GET',body)=>{const r=await fetch(base+path,{method,headers:{'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();return {status:r.status,data}}
const wait=async jobs=>{for(let i=0;i<400;i++){const a=await TrackingJob.find({_id:{$in:jobs.map(j=>j._id)}}).lean();if(a.length===jobs.length&&a.every(j=>['completed','partial','failed'].includes(j.status))){await new Promise(r=>setTimeout(r,100));return a}await new Promise(r=>setTimeout(r,30))}throw Error('Timed out')}
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),date=new Date(`${today}T00:00:00Z`);date.setUTCDate(date.getUTCDate()-3);const day=date.toISOString().slice(0,10)
const client={sites:{get:async()=>({data:{}})},searchanalytics:{query:async({requestBody:b})=>({data:{rows:b.dimensions.length===1?[{keys:[day]}]:[{keys:[day,'alpha','ind'],clicks:1,impressions:5,ctr:.2,position:4}]}})}}
const fetcher=async()=>({ok:true,status:200,json:async()=>({items:Array.from({length:15},(_,i)=>({id:{videoId:i===11?'AAAAAAAAAAA':`other${String(i).padStart(6,'0')}`}}))})})
try{
 const [a,b]=await Keyword.create([{keyword:'alpha',normalizedKeyword:'alpha'},{keyword:'beta',normalizedKeyword:'beta'}]);await TrackedVideo.create([{keywordId:a._id,platform:'youtube_india',videoId:'AAAAAAAAAAA'},{keywordId:b._id,platform:'youtube_india',videoId:'BBBBBBBBBBB'}]);await SearchConsoleSettings.create({property:'sc-domain:example.com',india:true,usa:true})
 assert.equal(nextRun('google_india','weekly',new Date('2026-12-04T08:00:00Z')).toISOString(),'2026-12-07T03:45:00.000Z')
 const yt={enabled:true,frequency:'weekly',timezone:'Asia/Kolkata',maxRankDepth:10,keywordIds:[String(a._id)]};let r=await request('/settings/youtube_india','PUT',yt);assert.equal(r.status,200,JSON.stringify(r.data))
 const g={enabled:true,frequency:'daily',timezone:'Asia/Kolkata',maxRankDepth:null,keywordIds:[String(a._id)]};r=await request('/settings/google_india','PUT',g);assert.equal(r.status,200,JSON.stringify(r.data))
 r=await request('/settings/youtube_usa','PUT',{enabled:false,frequency:'daily',timezone:'Asia/Kolkata',maxRankDepth:50,keywordIds:null});assert.equal(r.status,200,JSON.stringify(r.data));
 r=await request('/overview');assert.equal(r.status,200);assert.equal(r.data.items.length,4);assert.equal(r.data.items.find(x=>x.platform==='youtube_india').totalKeywords,1);assert.equal(r.data.items.find(x=>x.platform==='google_india').totalKeywords,1);assert.equal(r.data.items.find(x=>x.platform==='youtube_india').frequency,'weekly')
 r=await request('/run','POST',{platform:'youtube_india',confirmed:true,expectedCount:2});assert.equal(r.status,409);r=await request('/run','POST',{platform:'youtube_india',confirmed:false,expectedCount:1});assert.equal(r.status,400)
 let jobs=await startYouTubeJobs({platform:'youtube_india',fetcher});let done=await wait(jobs);assert.equal(done[0].totalKeywords,1);let record=await RankingRecord.findOne({platform:'youtube_india'}).lean();assert.equal(record.status,'not_found_within_depth');assert.equal(record.position,null);assert.equal(record.metadata.maxRankDepth,10);assert.equal(await RankingRecord.countDocuments({platform:'youtube_india'}),1)
 jobs=await startSearchConsoleSync('manual',{platform:'google_india',client});done=await wait(jobs);assert.equal(done[0].totalKeywords,1);assert.equal(await RankingRecord.countDocuments({platform:'google_india',source:'google_search_console'}),1)
 r=await request('/settings/google_india','PUT',{...g,enabled:false});assert.equal(r.status,200);jobs=await startSearchConsoleSync('manual',{platform:'google_india',client});done=await wait(jobs);assert.equal(done[0].status,'completed');
 r=await request('/jobs?platform=youtube_india');assert.equal(r.data.total,1);r=await request(`/jobs/${jobs[0]._id}`);assert.equal(r.status,200);assert.equal(r.data.item.platform,'google_india');r=await request('/settings/youtube_india','PUT',{...yt,maxRankDepth:0});assert.equal(r.status,400)
 console.log('PASS: settings persistence, scopes, run confirmation, weekly schedule, depth, job history and Google/YouTube integration')
}finally{await mongoose.connection.dropDatabase();await new Promise(r=>server.close(r));await mongoose.disconnect()}

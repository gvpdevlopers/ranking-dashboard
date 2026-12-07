import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import app from '../app.js'
import {connectDatabase} from '../config/db.js'
import Keyword from '../models/Keyword.js'
import RankingRecord from '../models/RankingRecord.js'
import TrackingJob from '../models/TrackingJob.js'

await connectDatabase(`mongodb://127.0.0.1:27029/ranking_overview_metrics_${Date.now()}`)
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}`
try{
 const [a,b,c]=await Keyword.create([{keyword:'alpha',normalizedKeyword:'alpha'},{keyword:'beta',normalizedKeyword:'beta'},{keyword:'gamma',normalizedKeyword:'gamma'}])
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),now=new Date(day+'T00:00:00Z'),before=new Date(now.getTime()-86400000)
 const make=(k,p,date,position,extra={})=>({keywordId:k._id,platform:p,date,position,status:'ranked',source:'excel_import',metricType:p.startsWith('google')?'exact_rank':'channel_video_rank',...extra})
 await RankingRecord.insertMany([make(a,'google_india',before,10),make(a,'google_india',now,5),make(b,'google_india',before,5),make(b,'google_india',now,14),make(a,'youtube_usa',before,12),make(a,'youtube_usa',now,8),make(c,'youtube_india',now,null,{status:'not_found_within_depth',metadata:{maxRankDepth:50}}),make(a,'google_india',now,2,{source:'google_search_console',metricType:'average_position',status:'available'})])
 await TrackingJob.create({platform:'google_india',scheduledDate:now,status:'failed',jobType:'search_console',failedCount:1})
 let r=await fetch(base+'/api/overview?days=30&platform=all&country=all'),x=await r.json();assert.equal(r.status,200);assert.equal(x.summary.tracked,3);assert.equal(x.summary.improved,2);assert.equal(x.summary.declined,1);assert.equal(x.platforms.google_india.tracked,2);assert.equal(x.platforms.google_india.improved,1);assert.equal(x.platforms.google_india.declined,1);assert.equal(x.attention.declineTotal,1);assert.equal(x.attention.notFoundTotal,1);assert.equal(x.attention.failedJobs.length,1);assert.equal(x.changes[0].keyword,'beta');assert.equal(x.changes.length,3);assert.ok(x.attention.overdue.some(v=>v.platform==='google_usa'))
 r=await fetch(base+'/api/overview?days=7&platform=google&country=india');x=await r.json();assert.equal(x.summary.tracked,2);assert.equal(x.summary.improved,1);assert.equal(x.summary.declined,1);assert.equal(x.attention.notFoundTotal,0)
 await RankingRecord.insertMany([make(c,'google_usa',before,20.4,{source:'google_search_console',metricType:'average_position',status:'available'}),make(c,'google_usa',now,10.2,{source:'google_search_console',metricType:'average_position',status:'available'})])
 r=await fetch(base+'/api/overview?days=7&platform=google&country=usa');x=await r.json();assert.equal(x.summary.tracked,1);assert.equal(x.summary.improved,1);assert.equal(x.summary.top50,0);assert.equal(x.distribution,null);assert.equal(x.changes[0].metricType,'average_position');assert.equal(x.attention.overdue.length,0)
 console.log('PASS: unique keywords, platform pairs, movement, significant changes, missing checks, not-found and failed jobs')
}finally{await mongoose.connection.dropDatabase();await new Promise(r=>server.close(r));await mongoose.disconnect()}

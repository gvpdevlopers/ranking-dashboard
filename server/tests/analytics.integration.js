import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import app from '../app.js'
import {connectDatabase} from '../config/db.js'
import Keyword from '../models/Keyword.js'
import RankingRecord from '../models/RankingRecord.js'
// Uses only a uniquely named disposable local database, which is dropped afterward.
const databaseName=`ranking_analytics_test_${Date.now()}_${Math.floor(Math.random()*1000000)}`
await connectDatabase(`mongodb://127.0.0.1:27029/${databaseName}`)
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}/api/analytics`
try {
 const [a,b]=await Keyword.create([{keyword:'=ALPHA',normalizedKeyword:'=alpha'},{keyword:'Beta',normalizedKeyword:'beta'}]);const mk=(kw,platform,date,position,status='ranked',extra={})=>({keywordId:kw,platform,date:new Date(date+'T00:00:00Z'),position,status,source:'excel_import',metricType:'exact_rank',...extra})
 await RankingRecord.insertMany([mk(a._id,'google_india','2026-01-01',15),mk(a._id,'google_india','2026-01-02',null,'unknown'),mk(a._id,'google_india','2026-01-03',8),mk(b._id,'google_usa','2026-01-01',4),mk(b._id,'google_usa','2026-01-03',7),mk(a._id,'google_india','2026-02-01',5),mk(a._id,'youtube_india','2026-01-03',2,'ranked',{metricType:'channel_video_rank'}),mk(a._id,'google_india','2026-01-01',10,'available',{source:'google_search_console',metricType:'average_position',metadata:{impressions:100}}),mk(a._id,'google_india','2026-01-02',2,'available',{source:'google_search_console',metricType:'average_position',metadata:{impressions:300}}),mk(a._id,'google_india','2026-02-03',9,'available',{source:'google_search_console',metricType:'average_position'})])
 const q='from=2026-01-01&to=2026-01-31&platform=google&country=all&metricType=exact_rank&source=excel_import&keyword=all'
 let r=await fetch(base+'?'+q),data=await r.json();assert.equal(r.status,200,JSON.stringify(data));assert.equal(data.metrics.totalActiveKeywords,2);assert.equal(data.metrics.improved,1);assert.equal(data.metrics.declined,1);assert.equal(data.metrics.top3,0);assert.equal(data.metrics.top10,2);assert.equal(data.metrics.average,7.5);assert.equal(data.monthly.find(x=>x.platform==='google_india').value,11.5);assert.equal(data.monthly.find(x=>x.platform==='google_usa').value,5.5);assert.equal(data.daily.find(x=>x.period==='2026-01-02').value,null)
 r=await fetch(base+'?'+q.replace('to=2026-01-31','to=2026-02-28'));data=await r.json();assert.equal(data.monthly.find(x=>x.period==='2026-02' && x.platform==='google_india').change,6.5)
 r=await fetch(base+'?'+q.replace('country=all','country=india'));data=await r.json();assert.equal(data.metrics.totalActiveKeywords,1);assert.equal(data.metrics.top10,1);assert.equal(data.metrics.declined,0)
 r=await fetch(base+'?'+q.replace('source=excel_import','source=google_search_console').replace('metricType=exact_rank','metricType=average_position'));data=await r.json();assert.equal(data.monthly[0].value,4);assert.equal(data.metrics.top10,null)
 r=await fetch(base+'?'+q.replace('to=2026-01-31','to=2026-02-28').replace('source=excel_import','source=google_search_console').replace('metricType=exact_rank','metricType=average_position'));data=await r.json();assert.equal(data.monthly.find(x=>x.period==='2026-02').value,null);assert.equal(data.monthly.find(x=>x.period==='2026-02').missingImpressions,1)
 r=await fetch(base+'/export?kind=rankings&'+q);const csv=await r.text();assert.ok(csv.includes("'=ALPHA"));assert.ok(csv.includes('"exact_rank"'));assert.ok(csv.includes('"excel_import"'));assert.ok(!csv.includes('youtube_india'))
 r=await fetch(base+'/export?kind=analytics&'+q);const analyticsCsv=await r.text();assert.ok(analyticsCsv.includes('"monthly"'));assert.ok(analyticsCsv.includes('"exact_rank"'));assert.ok(analyticsCsv.includes('"excel_import"'))
 r=await fetch(base+'?'+q.replace('from=2026-01-01','from=2025-01-01').replace('to=2026-01-31','to=2025-01-31'));data=await r.json();assert.equal(data.metrics.average,null);assert.equal(data.metrics.improved,null);assert.equal(data.metrics.top10,null);assert.equal(data.distribution.length,0)
 r=await fetch(base+'?'+q.replace('platform=google','platform=youtube'));assert.equal(r.status,400)
 await RankingRecord.insertMany([mk(a._id,'google_india','2026-01-01',11,'ranked',{source:'manual'}),mk(a._id,'google_india','2026-01-03',6,'ranked',{source:'manual'})])
 r=await fetch(base+'?'+q.replace('source=excel_import','source=manual_combined'));data=await r.json();assert.equal(r.status,200);assert.equal(data.metrics.average,6.5);assert.equal(data.metrics.improved,1);assert.equal(data.metrics.declined,1);assert.equal(data.monthly.find(x=>x.platform==='google_india').value,8.5)
 r=await fetch(base+'/export?kind=rankings&'+q.replace('source=excel_import','source=manual_combined'));const combinedCsv=await r.text();assert.ok(combinedCsv.includes('"manual"'));assert.ok(combinedCsv.includes('"excel_import"'));assert.ok(!combinedCsv.includes('"15","ranked"'))
 await RankingRecord.insertMany([mk(a._id,'youtube_india','2026-01-01',15,'ranked',{source:'youtube_api',metricType:'video_rank',metadata:{videoId:'AAAAAAAAAAA'}}),mk(a._id,'youtube_india','2026-01-02',2,'ranked',{source:'youtube_api',metricType:'video_rank',metadata:{videoId:'BBBBBBBBBBB'}}),mk(a._id,'youtube_india','2026-01-03',8,'ranked',{source:'youtube_api',metricType:'video_rank',metadata:{videoId:'AAAAAAAAAAA'}})])
 r=await fetch(base+'?'+q.replace('platform=google','platform=youtube').replace('metricType=exact_rank','metricType=video_rank').replace('source=excel_import','source=youtube_api'));data=await r.json();assert.equal(data.metrics.improved,1);assert.equal(data.metrics.declined,0)
 console.log('PASS: filters, latest comparisons, distribution, missing data, weighted monthly GSC, provenance CSV and formula safety')
}finally{await mongoose.connection.dropDatabase();await new Promise(r=>server.close(r));await mongoose.disconnect()}

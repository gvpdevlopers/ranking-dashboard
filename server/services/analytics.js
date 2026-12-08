import mongoose from 'mongoose'
import Keyword from '../models/Keyword.js'
import RankingRecord from '../models/RankingRecord.js'
import { parseDate } from '../utils/rankings.js'
const fail=(message,status=400)=>Object.assign(new Error(message),{status})
const metrics=['exact_rank','channel_video_rank','video_rank','average_position']
const sources=['excel_import','manual','manual_combined','google_search_console','youtube_api']
const valid={$and:[{$isNumber:'$position'},{$gt:['$position',0]},{$in:['$status',['ranked','available']]}]}
const impressionValid={$and:[{$isNumber:'$metadata.impressions'},{$gt:['$metadata.impressions',0]}]}
const round=n=>n==null?null:Math.round(n*100)/100
export function parseFilters(q){
 const {from,to,platform='google',country='all',keyword='all',metricType='exact_rank',source='excel_import'}=q
 const start=parseDate(from),end=parseDate(to);if(!start||!end||start>end)throw fail('Choose a valid date range')
 if(!['all','google','youtube'].includes(platform)||!['all','india','usa'].includes(country)||!metrics.includes(metricType)||!sources.includes(source))throw fail('Invalid analytics filter')
 if(keyword!=='all'&&!mongoose.isValidObjectId(keyword))throw fail('Invalid keyword')
 const compatible=metricType==='exact_rank'||metricType==='average_position'?'google':'youtube'
 if(platform!=='all'&&platform!==compatible)throw fail('Measurement is incompatible with the selected platform')
 const platforms=[`${compatible}_india`,`${compatible}_usa`].filter(p=>country==='all'||p.endsWith(`_${country}`))
 return {from,to,start,end,platform,country,keyword,metricType,source,platforms}
}
export async function scoped(query){const filters=parseFilters(query);const keywordFilter={isActive:true};if(filters.keyword!=='all')keywordFilter._id=new mongoose.Types.ObjectId(filters.keyword);const keywords=await Keyword.find(keywordFilter).select('_id keyword tracking').lean();return{filters,keywords,match:{keywordId:{$in:keywords.map(k=>k._id)},platform:{$in:filters.platforms},source:filters.source==='manual_combined'?{$in:['manual','excel_import']}:filters.source,metricType:filters.metricType,date:{$gte:filters.start,$lte:filters.end}}}}
export const canonicalStages=source=>source==='manual_combined'?[{$addFields:{_priority:{$cond:[{$eq:['$source','manual']},1,0]}}},{$sort:{_priority:-1,_id:-1}},{$group:{_id:{keywordId:'$keywordId',platform:'$platform',date:'$date',metricType:'$metricType'},record:{$first:'$$ROOT'}}},{$replaceRoot:{newRoot:'$record'}}]:[]
const weightFields={sumPosition:{$sum:{$cond:[valid,'$position',0]}},validCount:{$sum:{$cond:[valid,1,0]}},weighted:{$sum:{$cond:[{$and:[valid,impressionValid]},{$multiply:['$position','$metadata.impressions']},0]}},impressions:{$sum:{$cond:[{$and:[valid,impressionValid]},'$metadata.impressions',0]}},missingImpressions:{$sum:{$cond:[{$and:[valid,{$not:[impressionValid]}]},1,0]}}}
const groupValue=(r,metric)=>metric==='average_position'?(r.missingImpressions===0&&r.impressions>0?round(r.weighted/r.impressions):null):(r.validCount?round(r.sumPosition/r.validCount):null)
export async function buildAnalytics(query){
 const {filters,keywords,match}=await scoped(query)
 const [buckets,current]=await Promise.all([
  RankingRecord.aggregate([{$match:match},...canonicalStages(filters.source),{$facet:{daily:[{$group:{_id:{period:{$dateToString:{format:'%Y-%m-%d',date:'$date',timezone:'UTC'}},platform:'$platform'},...weightFields}},{$sort:{'_id.period':1,'_id.platform':1}}],monthly:[{$group:{_id:{period:{$dateToString:{format:'%Y-%m',date:'$date',timezone:'UTC'}},platform:'$platform'},...weightFields}},{$sort:{'_id.period':1,'_id.platform':1}}],platform:[{$group:{_id:'$platform',...weightFields}}],latestValid:[{$match:{$expr:valid}},{$sort:{date:-1,_id:-1}},{$group:{_id:{keywordId:'$keywordId',platform:'$platform'},position:{$first:'$position'}}}]}}]),
  RankingRecord.aggregate([{$match:match},...canonicalStages(filters.source),{$sort:{date:-1,_id:-1}},{$group:{_id:{keywordId:'$keywordId',platform:'$platform'},current:{$first:'$$ROOT'}}},{$lookup:{from:RankingRecord.collection.name,let:{key:'$_id.keywordId',p:'$_id.platform',date:'$current.date',video:'$current.metadata.videoId',channels:'$current.metadata.channelSetKey',source:'$current.source'},pipeline:[{$match:{$expr:{$and:[{$eq:['$keywordId','$$key']},{$eq:['$platform','$$p']},{$eq:['$source','$$source']},{$eq:['$metricType',filters.metricType]},{$gte:['$date',filters.start]},{$lt:['$date','$$date']},...(filters.source==='youtube_api'?(filters.metricType==='channel_video_rank'?[{$ne:[{$ifNull:['$$channels',null]},null]},{$eq:['$metadata.channelSetKey','$$channels']}]:[{$ne:[{$ifNull:['$$video',null]},null]},{$eq:['$metadata.videoId','$$video']}]):[]),valid]}}},{$sort:{date:-1}},{$limit:1}],as:'previous'}},{$project:{current:1,previous:{$arrayElemAt:['$previous',0]}}}])
 ])
 const output={filters:{from:filters.from,to:filters.to,platform:filters.platform,country:filters.country,keyword:filters.keyword,metricType:filters.metricType,source:filters.source,platforms:filters.platforms},metrics:{totalActiveKeywords:keywords.length,measuredPairs:current.length,improved:0,declined:0,unchanged:0,comparable:0,top3:null,top10:null,top20:null,top50:null,average:null},daily:[],monthly:[],platforms:[],distribution:[],movement:[],keywordTrend:[]}
 const relevantKeywords=new Set(keywords.filter(k=>(k.tracking||[]).some(t=>filters.platforms.includes(t.platform))).map(k=>String(k._id)))
 for(const pair of current)relevantKeywords.add(String(pair._id.keywordId))
 output.metrics.totalActiveKeywords=relevantKeywords.size
 const m=output.metrics;let sum=0,count=0,weighted=0,impressions=0,missingImpressions=0;const byPlatform=new Map(filters.platforms.map(p=>[p,{platform:p,sum:0,count:0,weighted:0,impressions:0,missing:0,pairs:0}]))
 for(const {current:c,previous:p} of current){const stat=byPlatform.get(c.platform);stat.pairs++;const cv=typeof c.position==='number'&&Number.isFinite(c.position)&&c.position>0&&['ranked','available'].includes(c.status);const pv=p&&typeof p.position==='number'&&Number.isFinite(p.position)&&p.position>0&&['ranked','available'].includes(p.status);if(cv){sum+=c.position;count++;stat.sum+=c.position;stat.count++;if(filters.metricType==='average_position'){const i=c.metadata?.impressions;if(typeof i==='number'&&i>0){weighted+=c.position*i;impressions+=i;stat.weighted+=c.position*i;stat.impressions+=i}else{missingImpressions++;stat.missing++}}}if(cv&&pv&&(filters.source!=='youtube_api'||(filters.metricType==='channel_video_rank'?(c.metadata?.channelSetKey&&c.metadata.channelSetKey===p.metadata?.channelSetKey):(c.metadata?.videoId&&c.metadata.videoId===p.metadata?.videoId)))){const delta=p.position-c.position;m.comparable++;if(delta>0)m.improved++;else if(delta<0)m.declined++;else m.unchanged++}}
 if(!m.comparable){m.improved=null;m.declined=null;m.unchanged=null}
 m.average=filters.metricType==='average_position'?(missingImpressions===0&&impressions>0?round(weighted/impressions):null):(count?round(sum/count):null)
 if(filters.metricType==='exact_rank'){const positions=buckets[0].latestValid.map(x=>x.position);for(const n of [3,10,20,50])m[`top${n}`]=positions.length?positions.filter(p=>p<=n).length:null;output.distribution=positions.length?[{name:'1–3',value:positions.filter(p=>p<=3).length},{name:'4–10',value:positions.filter(p=>p>3&&p<=10).length},{name:'11–20',value:positions.filter(p=>p>10&&p<=20).length},{name:'21–50',value:positions.filter(p=>p>20&&p<=50).length},{name:'Over 50',value:positions.filter(p=>p>50).length}]:[]}
 const periodPlatforms=new Map(buckets[0].platform.map(p=>[p._id,p]));output.platforms=[...byPlatform.values()].map(p=>({platform:p.platform,pairs:p.pairs,value:periodPlatforms.has(p.platform)?groupValue(periodPlatforms.get(p.platform),filters.metricType):null}))
 output.movement=[{name:'Improved',value:m.improved},{name:'Declined',value:m.declined},{name:'Unchanged',value:m.unchanged}]
 for(const type of ['daily','monthly'])output[type]=buckets[0][type].map(r=>({period:r._id.period,platform:r._id.platform,value:groupValue(r,filters.metricType),observations:r.validCount,missingImpressions:r.missingImpressions}))
 const monthByKey=new Map(output.monthly.map(item=>[`${item.platform}|${item.period}`,item]))
 for(const item of output.monthly){const [year,month]=item.period.split('-').map(Number);const previousDate=new Date(Date.UTC(year,month-2,1));const previousKey=`${item.platform}|${previousDate.toISOString().slice(0,7)}`;const previous=monthByKey.get(previousKey);item.change=item.value!=null && previous?.value!=null ? round(previous.value-item.value) : null}
 if(filters.keyword!=='all'){const history=await RankingRecord.aggregate([{$match:match},...canonicalStages(filters.source),{$group:{_id:{period:{$dateToString:{format:'%Y-%m-%d',date:'$date',timezone:'UTC'}},platform:'$platform',source:'$source',videoId:filters.source==='youtube_api'?(filters.metricType==='channel_video_rank'?'$metadata.channelSetKey':'$metadata.videoId'):null},...weightFields}},{$sort:{'_id.period':1}}]);output.keywordTrend=history.map(r=>({period:r._id.period,platform:r._id.platform,source:r._id.source,videoId:r._id.videoId,value:groupValue(r,filters.metricType)}))}
 return output
}

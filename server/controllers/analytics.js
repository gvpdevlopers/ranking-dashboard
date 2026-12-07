import { once } from 'node:events'
import RankingRecord from '../models/RankingRecord.js'
import { buildAnalytics, scoped, canonicalStages } from '../services/analytics.js'
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next)
const cell=value=>{if(value===null||value===undefined)return '""';let text=String(value);if(typeof value==='string'&&/^[\s\u0000-\u001f]*[=+\-@]/.test(text))text="'"+text;return `"${text.replace(/"/g,'""')}"`}
const row=values=>values.map(cell).join(',')+'\r\n'
export const get=wrap(async(req,res)=>res.json(await buildAnalytics(req.query)))
export const exportCsv=wrap(async(req,res)=>{
 const kind=req.query.kind||'rankings';if(!['rankings','analytics'].includes(kind))return res.status(400).json({error:'Invalid export type'})
 if(kind==='analytics'){
  const data=await buildAnalytics(req.query),f=data.filters
  res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="ranking-analytics.csv"','Cache-Control':'no-store'})
  res.write('\ufeff'+row(['section','label','period','platform','metricType','source','value','from','to','keywordFilter']))
  for(const [key,value] of Object.entries(data.metrics))res.write(row(['summary',key,'','',f.metricType,f.source,value,f.from,f.to,f.keyword]))
  for(const section of ['daily','monthly','platforms','distribution','movement'])for(const item of data[section])res.write(row([section,item.name||'',item.period||'',item.platform||'',f.metricType,f.source,item.value,f.from,f.to,f.keyword]))
  for(const item of data.monthly)res.write(row(['monthly_change','previous month minus current',item.period,item.platform,f.metricType,f.source,item.change,f.from,f.to,f.keyword]))
  return res.end()
 }
 const {filters,keywords,match}=await scoped(req.query);const names=new Map(keywords.map(k=>[String(k._id),k.keyword]))
 res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="ranking-records.csv"','Cache-Control':'no-store'})
 res.write('\ufeff'+row(['keyword','platform','date','metricType','source','position','status','impressions','clicks']))
 const cursor=RankingRecord.aggregate([{$match:match},...canonicalStages(filters.source),{$sort:{date:1,platform:1,keywordId:1}}]).cursor()
 try{for await(const record of cursor){if(res.destroyed)break;const line=row([names.get(String(record.keywordId))||'',record.platform,record.date.toISOString().slice(0,10),record.metricType,record.source,record.position,record.status,record.metadata?.impressions,record.metadata?.clicks]);if(!res.write(line))await once(res,'drain')}}finally{await cursor.close()}
 res.end()
})

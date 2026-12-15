import assert from 'node:assert/strict'
import {requestSearch} from '../services/youtube.js'
import YouTubeQuota from '../models/YouTubeQuota.js'
import YouTubeRequestLog from '../models/YouTubeRequestLog.js'
YouTubeQuota.updateOne=async()=>({})
YouTubeQuota.findOneAndUpdate=async()=>({})
YouTubeRequestLog.create=async()=>({_id:'log'})
YouTubeRequestLog.updateOne=async()=>({})
const base={keyword:{_id:'keyword',keyword:'test'},video:{platform:'youtube_india',videoId:'target'},job:{_id:'job',maxRankDepth:100},apiKey:'test',guard:async()=>{}}
const items=(count,target=-1)=>Array.from({length:count},(_,i)=>({id:{videoId:i===target?'target':`v${i}`},snippet:{channelId:i===target?'wanted':'other'}}))
for(const position of [1,50,51,100]){
 const calls=[]
 const fetcher=async url=>{calls.push(new URL(url));const second=url.searchParams.has('pageToken');return {ok:true,status:200,json:async()=>({items:items(50,position>(second?50:0)&&position<=(second?100:50)?(position-1)%50:-1),...(!second?{nextPageToken:'next'}:{})})}}
 const result=await requestSearch({...base,fetcher})
 assert.equal(result.position,position);assert.equal(calls.length,position>50?2:1)
 if(position>50)assert.equal(calls[1].searchParams.get('pageToken'),'next')
}
let calls=0
const failed=async()=>{calls++;return calls===1?{ok:true,status:200,json:async()=>({items:items(50),nextPageToken:'next'})}:{ok:false,status:403,json:async()=>({error:{errors:[{reason:'quotaExceeded'}]}})}}
await assert.rejects(()=>requestSearch({...base,fetcher:failed}),{status:429})
let channelCalls=0
const channels=async()=>{channelCalls++;return {ok:true,status:200,json:async()=>({items:items(50,channelCalls===2?10:-1),...(channelCalls===1?{nextPageToken:'next'}:{})})}}
assert.equal((await requestSearch({...base,channelIds:['wanted'],fetcher:channels})).position,61)
let shortCalls=0
const short=async()=>{shortCalls++;return {ok:true,status:200,json:async()=>({items:items(12)})}}
assert.deepEqual(await requestSearch({...base,fetcher:short}),{position:null,resultCount:12,matched:null});assert.equal(shortCalls,1)
console.log('PASS: YouTube page boundaries, channel matching, early termination and second-page quota failure')

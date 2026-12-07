import crypto from 'node:crypto'
import SyncLock from '../models/SyncLock.js'
const leaseMs=120000
export async function acquireLock(id='search_console_sync'){
 const owner=crypto.randomUUID(),now=new Date()
 try{const lock=await SyncLock.findOneAndUpdate({_id:id,expiresAt:{$lte:now}},{$set:{owner,expiresAt:new Date(now.getTime()+leaseMs)}},{upsert:true,new:true,setDefaultsOnInsert:true});return lock?.owner===owner?owner:null}catch(e){if(e.code===11000)return null;throw e}
}
export async function renewLock(owner,id='search_console_sync'){const result=await SyncLock.updateOne({_id:id,owner,expiresAt:{$gt:new Date()}},{$set:{expiresAt:new Date(Date.now()+leaseMs)}});return result.matchedCount===1}
export async function releaseLock(owner,id='search_console_sync'){await SyncLock.deleteOne({_id:id,owner})}

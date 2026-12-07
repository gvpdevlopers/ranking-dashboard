import mongoose from 'mongoose'
const schema=new mongoose.Schema({_id:String,used:{type:Number,default:0,min:0},quotaExceeded:{type:Boolean,default:false}},{versionKey:false})
export default mongoose.model('YouTubeQuota',schema)

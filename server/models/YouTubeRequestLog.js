import mongoose from 'mongoose'
const schema=new mongoose.Schema({jobId:{type:mongoose.Schema.Types.ObjectId,ref:'TrackingJob',required:true},keywordId:{type:mongoose.Schema.Types.ObjectId,ref:'Keyword',required:true},platform:{type:String,enum:['youtube_india','youtube_usa'],required:true},quotaDate:{type:String,required:true},attempt:{type:Number,required:true},outcome:{type:String,enum:['pending','success','failed'],default:'pending'},httpStatus:Number,reason:String},{timestamps:true})
schema.index({createdAt:-1})
export default mongoose.model('YouTubeRequestLog',schema)

import mongoose from 'mongoose'
const schema=new mongoose.Schema({sessionId:{type:String,required:true,unique:true},filename:{type:String,required:true},sha256:{type:String,required:true},status:{type:String,enum:['completed','failed'],required:true},summary:{type:mongoose.Schema.Types.Mixed,default:{}},error:String},{timestamps:true})
export default mongoose.model('ImportRun',schema)

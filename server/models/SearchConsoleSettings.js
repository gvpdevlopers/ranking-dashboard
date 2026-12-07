import mongoose from 'mongoose'
const schema=new mongoose.Schema({ _id:{type:String,default:'search_console'}, property:{type:String,default:'',maxlength:2048}, india:{type:Boolean,default:false}, usa:{type:Boolean,default:false} },{timestamps:true})
export default mongoose.model('SearchConsoleSettings',schema)

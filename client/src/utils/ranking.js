export const platformOptions=[{id:'google_india',label:'India Google'},{id:'youtube_india',label:'India YouTube'},{id:'google_usa',label:'USA Google'},{id:'youtube_usa',label:'USA YouTube'}]
export const platformLabel=id=>platformOptions.find(x=>x.id===id)?.label||id
export const metricLabel=id=>({exact_rank:'Exact website position',channel_video_rank:'First matching channel video',video_rank:'Target video position',average_position:'Search Console average position'})[id]||id
export const sourceLabel=id=>({excel_import:'Excel import',manual:'Manual',manual_combined:'Manual',google_search_console:'Search Console',youtube_api:'YouTube API'})[id]||id
export const metricOptions=platform=>platform.startsWith('google_')?['exact_rank','average_position']:['channel_video_rank','video_rank']
export const sourceOptions=platform=>platform.startsWith('google_')?['excel_import','manual','google_search_console']:['excel_import','manual','youtube_api']
export const defaultMetric=platform=>platform.startsWith('google_')?'exact_rank':'channel_video_rank'
export const dateLabel=date=>date?String(date).slice(0,10):'—'
export const statusLabel=status=>({ranked:'Ranked',available:'Available',not_found_within_depth:'Not found within depth',not_checked:'Not checked',error:'Error',no_data:'No data',unknown:'Unknown'})[status]||'No measurement'
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
export const errorMessage=e=>e.response?.data?.error||'Unable to reach the server. Please try again.'

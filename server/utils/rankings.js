export function parseDate(value) {
 if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
 const date=new Date(`${value}T00:00:00.000Z`)
 return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10)===value ? date : null
}
export function comparePositions(current, previous) {
 const valid = record => record && ['ranked','available'].includes(record.status) && typeof record.position==='number' && Number.isFinite(record.position) && record.position>0
 if(!valid(current) || !valid(previous)) return null
 return previous.position-current.position
}
export function allowedMetric(platform, metric) {
 return platform.startsWith('google_') ? ['exact_rank','average_position'].includes(metric) : ['video_rank','channel_video_rank'].includes(metric)
}

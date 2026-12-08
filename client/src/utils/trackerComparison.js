const isNumeric = record => record && ['ranked', 'available'].includes(record.status) && Number.isFinite(record.position) && record.position > 0
const day = record => String(record.date).slice(0, 10)
const youtubeTarget = record => record.metricType === 'channel_video_rank' ? record.metadata?.channelSetKey : record.metadata?.videoId
const compatible = (a, b) => String(a.keywordId) === String(b.keywordId) && a.source === b.source && a.metricType === b.metricType && (a.source !== 'youtube_api' || (!!youtubeTarget(a) && youtubeTarget(a) === youtubeTarget(b)))
const shiftDay = value => { const date = new Date(`${value}T00:00:00Z`); date.setUTCDate(date.getUTCDate() - 1); return date.toISOString().slice(0, 10) }

// Records are already scoped to the selected platform by the tracker API.
export function compareTrackerRecords({ current, mode, previousDate, records, displayedPrevious, startDate }) {
 if (!isNumeric(current) || (current.source === 'youtube_api' && !youtubeTarget(current))) return null
 const currentDate = day(current)
 let previous
 if (mode === 'available') {
  previous = records.filter(record => isNumeric(record) && day(record) < currentDate && compatible(current, record)).sort((a, b) => day(b).localeCompare(day(a)))[0]
 } else {
  const wanted = mode === 'calendar' ? shiftDay(currentDate) : previousDate
  if (!wanted || wanted >= currentDate) return null
  // In-range comparisons use the visible cell; a previous-day record may also be
  // provided by the API's pre-range lookup when it falls just outside the grid.
  previous = wanted >= startDate ? displayedPrevious : records.find(record => day(record) === wanted && compatible(current, record))
 }
 if (!isNumeric(previous) || !compatible(current, previous)) return null
 return { change: Math.round((previous.position - current.position) * 100) / 100, previousPosition: previous.position, currentPosition: current.position, previousDate: day(previous), currentDate }
}

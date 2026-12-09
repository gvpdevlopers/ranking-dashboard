export const displayedPosition = record => record?.metricType === 'average_position' && Number.isFinite(record.position) ? Math.round(record.position) : record?.position
export const displayedMovement = (previous, current) => current?.metricType === 'average_position' ? displayedPosition(previous) - displayedPosition(current) : Math.round((previous.position - current.position) * 100) / 100

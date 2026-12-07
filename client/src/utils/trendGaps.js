// Add only endpoint values for each bridge; intervening days remain unmeasured.
export function buildTrendGaps(points, series) {
  const gaps = []
  for (const line of series) {
    let previous = null
    for (const point of points) {
      if (typeof point[line.key] !== 'number' || !Number.isFinite(point[line.key])) continue
      if (previous && point.date - previous.date > 86400000) {
        const key = `__gap_${gaps.length}`
        previous[key] = previous[line.key]
        point[key] = point[line.key]
        gaps.push({ key, color: line.color })
      }
      previous = point
    }
  }
  return gaps
}

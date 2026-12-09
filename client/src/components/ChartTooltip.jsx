import './chart-tooltip.css'

export default function ChartTooltip({active,label,payload,labelFormatter}){
 if(!active||!payload?.length)return null
 const rows=payload.filter(row=>typeof row.value==='number'&&Number.isFinite(row.value)&&!String(row.dataKey).startsWith('__gap_'))
 if(!rows.length)return null
 const title=labelFormatter?labelFormatter(label):label
 return <div className="chart-tooltip">{title!=null&&<strong className="chart-tooltip-date">{title}</strong>}{rows.map((row,index)=><div className="chart-tooltip-row" key={`${row.dataKey}-${index}`}><span className="chart-tooltip-dot" style={{background:row.color||row.fill}}/><span>{row.name}</span><strong>{new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(row.value)}</strong></div>)}</div>
}

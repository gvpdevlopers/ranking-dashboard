import ExcelJS from 'exceljs'
import { normalizeKeyword } from '../models/Keyword.js'
const mapping = { 'IND- GOOGLE':'google_india', 'IND- YT':'youtube_india', 'USA- GOOGLE':'google_usa', 'USA- YT':'youtube_usa' }
const empty = v => v === null || v === undefined || (typeof v === 'string' && !v.trim())
function dateValue(value, date1904) {
  let date
  if (value instanceof Date) date = value
  else if (typeof value === 'number' && Number.isInteger(value) && value > 60 && value < 100000) date = new Date(Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : 30) + value * 86400000)
  else if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) date = new Date(`${value.trim()}T00:00:00Z`)
  if (!date || Number.isNaN(date.getTime()) || date.getUTCHours() || date.getUTCMinutes() || date.getUTCSeconds() || date.getUTCMilliseconds()) return null
  return date.toISOString().slice(0,10)
}
export async function inspectWorkbook(buffer) {
 const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buffer)
 const report={ sheets:[], issues:[], totalKeywords:0, uniqueKeywords:0, numeric:0, unknown:0, empty:0, invalid:0, extraSheets:[] }, rows=[], seenAll=new Set(), names=new Map()
 report.extraSheets=workbook.worksheets.filter(s=>!mapping[s.name]).map(s=>s.name)
 const issue=(sheet,cell,message) => {report.invalid++; if(report.issues.length<200) report.issues.push({sheet,cell,message})}
 for (const [name,platform] of Object.entries(mapping)) {
  const sheet=workbook.getWorksheet(name), section={name,platform,keywordColumn:null,headerRow:null,dates:0,keywords:0,numeric:0,unknown:0,empty:0,invalid:0,earliest:null,latest:null,duplicateKeywords:0,duplicateDates:0}
  report.sheets.push(section)
  if(!sheet){issue(name,'','Required worksheet missing');section.invalid++;continue}
  if(sheet.rowCount>10000 || sheet.columnCount>1000) {issue(name,'','Worksheet exceeds supported limits');section.invalid++;continue}
  let headerRow, keywordColumn
  sheet.eachRow((row,n)=>{ if(headerRow || n>10)return; row.eachCell((cell,col)=>{if(typeof cell.value==='string' && cell.value.trim().toLowerCase()==='keywords'){headerRow=n;keywordColumn=col}}) })
  if(!headerRow){issue(name,'','Keywords header not found in first 10 rows');section.invalid++;continue}
  section.keywordColumn=sheet.getRow(headerRow).getCell(keywordColumn).address.replace(/\d/g,'');section.headerRow=headerRow
  const headers=new Map(), seenDates=new Set(), header=sheet.getRow(headerRow)
  header.eachCell((cell,col)=>{ if(col===keywordColumn || empty(cell.value))return;const date=dateValue(cell.value,workbook.properties.date1904);if(!date){issue(name,cell.address,'Invalid date header');section.invalid++;return}if(seenDates.has(date)){issue(name,cell.address,`Duplicate date ${date}`);section.invalid++;section.duplicateDates++;return}seenDates.add(date);headers.set(col,date) })
  section.dates=headers.size;const dates=[...headers.values()].sort();section.earliest=dates[0]||null;section.latest=dates.at(-1)||null
  if(!headers.size){issue(name,'','No valid date columns');section.invalid++}
  const seenKeywords=new Set()
  sheet.eachRow((row,rowNum)=>{if(rowNum<=headerRow)return;const raw=row.getCell(keywordColumn).value;if(empty(raw)){row.eachCell(cell=>{if(!empty(cell.value)){issue(name,cell.address,'Data row has no keyword');section.invalid++}});return}if(typeof raw!=='string' || !raw.trim() || raw.trim().length>300){issue(name,row.getCell(keywordColumn).address,'Invalid keyword');section.invalid++;return}const keyword=raw.trim().replace(/\s+/gu,' '), normalized=normalizeKeyword(keyword);if(seenKeywords.has(normalized)){issue(name,row.getCell(keywordColumn).address,'Duplicate keyword in worksheet');section.invalid++;section.duplicateKeywords++}seenKeywords.add(normalized);seenAll.add(normalized);names.set(normalized,keyword);section.keywords++;report.totalKeywords++
   row.eachCell((cell,col)=>{if(col!==keywordColumn && !headers.has(col) && !empty(cell.value)){issue(name,cell.address,'Value has no valid date header');section.invalid++}})
   for(const [col,date] of headers){const cell=row.getCell(col), value=cell.value;if(empty(value)){section.empty++;report.empty++;continue}if(typeof value==='string' && value.trim().toLowerCase()==='n/a'){section.unknown++;report.unknown++;rows.push({keyword,normalized,platform,date,position:null,status:'unknown',cell:cell.address,sheet:name});continue}if(typeof value==='number' && Number.isInteger(value) && value>0){section.numeric++;report.numeric++;rows.push({keyword,normalized,platform,date,position:value,status:'ranked',cell:cell.address,sheet:name});continue}issue(name,cell.address,`Invalid ranking value: ${String(typeof value==='object' ? '[formula or object]' : value).slice(0,80)}`);section.invalid++}
  })
 }
 report.uniqueKeywords=seenAll.size
 return {report,rows,names:[...names]}
}

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import JSZip from 'jszip'
import { validateWorkbookArchive } from '../services/workbookArchive.js'
await assert.rejects(()=>validateWorkbookArchive(Buffer.from('not a zip')))
const zip=new JSZip();zip.file('[Content_Types].xml','x');zip.file('xl/workbook.xml','x');zip.file('xl/large.xml',Buffer.alloc(26*1024*1024));const buffer=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});assert.ok(buffer.length<5*1024*1024);await assert.rejects(()=>validateWorkbookArchive(buffer))
const file=process.argv[2];if(file)await validateWorkbookArchive(await readFile(file))
console.log('PASS: invalid archives and oversized decompressed workbook rejected'+(file?'; source workbook accepted':''))

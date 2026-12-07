import unzipper from 'unzipper'
// Validate actual inflated bytes before handing an untrusted archive to ExcelJS.
export async function validateWorkbookArchive(buffer) {
 const directory=await unzipper.Open.buffer(buffer,{tailSize:65557})
 if(!directory.files.length||directory.files.length>1000)throw new Error('Invalid workbook archive')
 let total=0;const names=new Set()
 for(const file of directory.files){
  if(names.has(file.path)||file.path.startsWith('/')||file.path.split(/[\\/]/).includes('..'))throw new Error('Invalid workbook archive')
  names.add(file.path);if(file.type==='Directory')continue
  if(!Number.isSafeInteger(file.uncompressedSize)||file.uncompressedSize<0||file.uncompressedSize>25*1024*1024)throw new Error('Workbook expands beyond supported limits')
  let size=0;for await(const chunk of file.stream()){size+=chunk.length;total+=chunk.length;if(size>25*1024*1024||total>50*1024*1024)throw new Error('Workbook expands beyond supported limits')}
  if(size!==file.uncompressedSize)throw new Error('Invalid workbook archive')
 }
 if(!names.has('[Content_Types].xml')||!names.has('xl/workbook.xml'))throw new Error('Invalid workbook archive')
}

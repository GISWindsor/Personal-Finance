import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {parseAppFolioStatement,type StatementText} from './appfolio';

GlobalWorkerOptions.workerSrc=workerUrl;
export async function readAppFolioPdf(file:File){
 const task=getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
 try{
  const pdf=await task.promise;
  const pages:StatementText[][]=[];
  for(let n=1;n<=pdf.numPages;n++){
   const page=await pdf.getPage(n);
   const content=await page.getTextContent();
   pages.push(content.items.flatMap(item=>'str' in item&&item.str.trim()
    ?[{text:item.str,x:item.transform[4],y:-item.transform[5]}]:[]));
  }
  return parseAppFolioStatement(pages);
 }finally{await task.destroy()}
}

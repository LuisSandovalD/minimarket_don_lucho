// Report unreferenced component files; do not delete automatically.
// Includes static imports, exports, import() and require() understood by TypeScript.
import ts from "typescript";
import path from "node:path";
import fs from "node:fs";

const root=process.cwd();
const config=ts.readConfigFile(path.join(root,"tsconfig.json"),ts.sys.readFile);
if(config.error) throw new Error("No se pudo leer tsconfig.json");
const options=ts.parseJsonConfigFileContent(config.config,ts.sys,root).options;
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  const file=path.join(dir,entry.name);
  if(entry.isDirectory()) return walk(file);
  return /\.[cm]?[jt]sx?$/.test(file)&&!file.endsWith(".d.ts")?[file]:[];
});
const files=walk(path.join(root,"src"));
const components=new Set(files.filter(f=>f.startsWith(path.join(root,"src","components")+path.sep)&&!/\.(test|spec)\.[cm]?[jt]sx?$/.test(f)).map(f=>path.resolve(f)));
const used=new Set();
for(const file of files){
  const source=ts.preProcessFile(fs.readFileSync(file,"utf8"),true,true);
  for(const item of source.importedFiles){
    const resolved=ts.resolveModuleName(item.fileName,file,options,ts.sys).resolvedModule?.resolvedFileName;
    if(resolved) used.add(path.resolve(resolved));
  }
}
const unused=[...components].filter(file=>!used.has(file)).map(file=>path.relative(root,file)).sort();
console.log(unused.length?"Componentes sin importaciones detectadas (revisar antes de eliminar):":"Todos los componentes tienen referencias estáticas.");
for(const file of unused) console.log(" - "+file);
console.log(`Revisados: ${components.size} componentes; candidatos: ${unused.length}.`);

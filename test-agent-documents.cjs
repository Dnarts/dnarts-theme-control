const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const code = fs.readFileSync('src/agent-documents.js','utf8');
const { AgentDocuments, searchWithDocuments, pdfSelection, documentIndex } = Function('Notice',code+
  '\nreturn {AgentDocuments,searchWithDocuments,pdfSelection,documentIndex}')(class {});

test('picker adds full paths, never expands PDF content as Markdown, and restores search', () => {
  const md = {path:'one.md',extension:'md',name:'one.md'};
  const all = ['a/index.html','b/index.html','d.PDF','x.htm','x.exe'].map(path =>
    ({path,extension:path.split('.').pop(),name:path.split('/').pop()}));
  const svc = { files:[md],getAllFiles(){return this.files}, convertToMetadata(f){return {path:f.path,name:'one'}},
    searchNotes(){return this.files.map(f=>this.convertToMetadata(f))} };
  const original=svc.searchNotes;
  const index=documentIndex({getFiles:()=>[md,...all],on(){},offref(){}});
  const restore=searchWithDocuments(svc,index);
  assert.deepEqual(svc.searchNotes().map(f=>f.path),['one.md','a/index.html','b/index.html','d.PDF','x.htm']);
  assert.equal(svc.searchNotes()[3].name,'d.PDF');
  assert.deepEqual(svc.getAllFiles(),[md]);
  restore();
  assert.equal(svc.searchNotes,original);
});

test('PDF selection follows start and end pages of the current document only', () => {
  const node=n=>({nodeType:1,closest:()=>({dataset:{pageNumber:n}})});
  const range={startContainer:node(2),endContainer:node(4)};
  const s={rangeCount:1,getRangeAt:()=>range,toString:()=>'רשימה'};
  const view={contentEl:{ownerDocument:{getSelection:()=>s},contains:n=>n!==null}};
  assert.deepEqual(pdfSelection(view),{text:'רשימה',pages:'2–4'});
  range.endContainer=null;
  assert.equal(pdfSelection(view),undefined);
});

function fixture(){
  const files=[{name:'document.pdf'}];
  let draft={files,text:'Explain'}, sent=0, available;
  const chat={viewType:'sidebar',getInputState:()=>draft,setInputState:v=>draft=v,sendMessage:()=>sent++};
  const registry={getAll:()=>[chat]};
  const ws={on:(name,cb)=>{if(name.endsWith('api-v1')) available=cb},onLayoutReady:cb=>cb(),trigger(){},getLeavesOfType:()=>[]};
  const plugins={'agent-client':{viewRegistry:registry}};
  const owner={app:{workspace:ws,plugins:{plugins}},settings:{agentDocuments:true},registerEvent(){},addCommand(){}};
  const feature=new AgentDocuments(owner);
  const view={file:{extension:'html',path:'topic.html'},getViewType:()=>'vault-html-browser-view'};
  return {owner,plugins,registry,feature,view,files,draft:()=>draft,sent:()=>sent,api:()=>{let api;available(v=>api=v);return api}};
}
test('selection is appended to a draft without sending or expanding quoted mentions', async()=>{
  const f=fixture();
  await f.api().quote(f.view,'א\n@[[other]]');
  assert.equal(f.draft().text,'Explain\n\n> topic.html\n> א\n> @\u200b[[other]]\n\n');
  assert.equal(f.draft().files,f.files);
  assert.equal(f.sent(),0);
});
test('legacy extension, disabled switch, absent client and unload suppress the integration',()=>{
  const f=fixture(); assert(f.api());
  f.plugins['agent-client-documents']={};assert(!f.api());
  delete f.plugins['agent-client-documents'];f.owner.settings.agentDocuments=false;assert(!f.api());
  f.owner.settings.agentDocuments=true;delete f.plugins['agent-client'];assert(!f.api());
  f.plugins['agent-client']={viewRegistry:f.registry};assert(f.api());
  f.feature.destroy();assert(!f.api());
});
test('opening a chat delivers only the captured text to the newly available draft',async()=>{
  const f=fixture(),existing=f.registry.getAll;
  f.registry.getAll=()=>[];
  f.plugins['agent-client'].activateView=async()=>{f.registry.getAll=existing};
  await f.api().quote(f.view,'hello');
  assert.match(f.draft().text,/> hello/);assert.equal(f.sent(),0);
});

test('lazy document list is shared, updated on file events and released after use',()=>{
  let scans=0;
  const markdown={extension:'md'}, doc={extension:'htm'}, pdf={extension:'PDF'};
  const files=[markdown,doc], listeners=new Map();
  const vault={
    getFiles(){scans++;return files},
    on(event,callback){assert(!listeners.has(event));listeners.set(event,callback);return event},
    offref(event){assert(listeners.delete(event))}
  };
  const index=documentIndex(vault);
  const service=()=>({getAllFiles(){return []},searchNotes(){return [...this.files]}});
  const a=service(),b=service(),undoA=searchWithDocuments(a,index),undoB=searchWithDocuments(b,index);
  assert.equal(scans,0);
  for (let i=0;i<50;i++) assert.deepEqual((i%2?a:b).searchNotes('test'),[doc]);
  assert.equal(scans,1);
  listeners.get('create')(pdf);assert.deepEqual(a.searchNotes(),[doc,pdf]);
  doc.extension='md';listeners.get('rename')(doc);assert.deepEqual(b.searchNotes(),[pdf]);
  markdown.extension='html';listeners.get('rename')(markdown);assert.deepEqual(a.searchNotes(),[pdf,markdown]);
  listeners.get('delete')(pdf);assert.deepEqual(b.searchNotes(),[markdown]);
  assert.equal(scans,1);
  files.splice(0);listeners.get('delete')({children:[markdown]});
  assert.deepEqual(a.searchNotes(),[]);assert.equal(scans,2);
  undoA();undoB();index.clear();assert.equal(listeners.size,0);
  files.push(pdf);
  assert.deepEqual([...index.list()],[pdf]);assert.equal(scans,3);
  index.clear();assert.equal(listeners.size,0);
});

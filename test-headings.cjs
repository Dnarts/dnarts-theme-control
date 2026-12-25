const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('src/plugin.js','utf8');
const stub = {}, document = { body:{ style:{}, classList:{} } };
const sizes = Function('require','module','document',source+';return headingSizes')(
  ()=>({ Plugin:class {}, PluginSettingTab:class {} }),stub,document);

test('older settings get a 40% reduction for H1 only, H2 through H6 keep the theme sizes',()=>{
  const first=sizes();
  assert.deepEqual(first,[60,100,100,100,100,100]);
  first[3]=125;
  assert.deepEqual(sizes(first),[60,100,100,125,100,100]);
  assert.equal(sizes()[3],100);
  assert.deepEqual(sizes([100,25,78.6,null,204,NaN,77]),[100,30,79,100,200,100]);
});

test('reapplying heading sizes never compounds or writes native heading tokens',()=>{
  const plugin=new stub.exports();
  const classes=new Set(), values=new Map([['--h1-size','2em']]);
  document.body.classList.toggle=(cls,on)=>on?classes.add(cls):classes.delete(cls);
  document.body.style.setProperty=(key,value)=>values.set(key,value);
  document.body.style.removeProperty=key=>values.delete(key);
  plugin.settings={headingSizes:sizes([60,65,70,80,95,100])};
  plugin.applyHeadingSizes(true);plugin.applyHeadingSizes(true);
  assert(classes.has('dnarts-heading-sizes'));
  assert.deepEqual([...values.values()],['2em','0.6','0.65','0.7','0.8','0.95','1']);
  plugin.applyHeadingSizes(false);
  assert.deepEqual([...values],[['--h1-size','2em']]);assert.equal(classes.size,0);
});

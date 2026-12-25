const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source=fs.readFileSync('src/plugin.js','utf8');
const stub={};
Function('require','module',source)(()=>({Plugin:class {}, PluginSettingTab:class {}}),stub);

test('focus follows nested groups, switches, moves and releases detached parents',()=>{
  function element(parentElement, group=true) {
    const flags=new Set();
    return {parentElement, matches:()=>group, classList:{add:k=>flags.add(k),remove:k=>flags.delete(k)}, active:()=>flags.has('dnarts-focus-parent')};
  }
  const root=element(null), left=element(root), right=element(root);
  const inner=element(left,false), a=element(inner), b=element(right);
  const focus=new stub.exports();
  focus.focusParents=new Set();
  focus.updateFocusParents(a);
  assert.deepEqual([root,left,inner,a,right].map(e=>e.active()),[true,true,false,false,false]);
  focus.updateFocusParents(b);
  assert.deepEqual([root,left,right].map(e=>e.active()),[true,false,true]);
  b.parentElement=left;
  focus.updateFocusParents(b);
  assert.deepEqual([root,left,right].map(e=>e.active()),[true,true,false]);
  focus.updateFocusParents(null);
  assert(!root.active()&&!left.active()&&!right.active());
});
test('focus selectors are scoped and avoid broad descendant invalidation',()=>{
  const css=fs.readFileSync('styles.css','utf8');
  assert.doesNotMatch(css,/:has\(|!important/);
  assert.match(css,/body\.dnarts-focus-mode \.workspace-split\.dnarts-focus-parent/);
});

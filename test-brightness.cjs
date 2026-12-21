const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('src/plugin.js', 'utf8');
const moduleStub = {};
Function('require', 'module', source)(() => ({Plugin:class {},PluginSettingTab:class {}}), moduleStub);
const mirror = Function('CSSScopeRule','document','getComputedStyle','CSSStyleRule','CSSMediaRule','CSSSupportsRule',
  source.slice(source.indexOf('function lessonForegroundRules'),source.indexOf('const PALETTES'))+';return lessonForegroundRules()');
test('preserve backgrounds, active states and media queries',()=>{
  class Rule {
    constructor(cssText){this.selectorText='.card:hover, html[data-qa-theme="dark"] .panel, :root .card';this.style={cssText};}
  }
  class Media {}
  const rule = new Rule('background: var(--accent); border: 1px solid var(--rule) !important; color: var(--accent); outline: 1px solid #fff; box-shadow: inset 0 -4px var(--accent);');
  const media=Object.assign(new Media(),{conditionText:'(max-width: 700px)',cssRules:[rule]});
  const doc={documentElement:{hasAttribute:()=>true},styleSheets:[{media:{mediaText:''},cssRules:[media]}]};
  const css=mirror(class {},doc,()=>({getPropertyValue:()=>'#111'}),Rule,Media,class {});
  assert.match(css,/^@scope \(:root\)/);
  assert.ok(css.includes('html:where(:scope)[data-qa-theme="dark"] .panel, :root:where(:scope) .card'));
  assert.match(css,/@media .*\.card:hover/);
  assert.equal(css.match(/color-mix/g).length,4);
  assert.match(css,/!important/);
  assert.doesNotMatch(css,/background|--accent:/);
});
test('a slow CSS insertion cannot override a later slider update',async()=>{
  const p=new moduleStub.exports();
  p.pendingStyles=new WeakMap();p.webviewCssKeys=new WeakMap();
  const removed=[];
  let finish;
  const guest={insertCSS:s=>s==='first'?new Promise(r=>finish=r):s,removeInsertedCSS:k=>removed.push(k)};
  const slow=p.applyCssToWebview(guest,'first');
  await p.applyCssToWebview(guest,'last');
  finish('first');await slow;
  assert.equal(p.webviewCssKeys.get(guest),'last');
  await p.applyCssToWebview(guest,'');
  assert.deepEqual(removed,['first','last']);
});

test('a distinct top edge does not leave the three other edges undimmed',()=>{
  class Rule {}
  const rule=Object.assign(new Rule(),{selectorText:'section.panel',style:{
    cssText:'border-right-color: ; border-right-width: ; border-left-color: ; border-bottom-color: ; border-top: 3px solid var(--rule); background: var(--paper);'
  }});
  const doc={documentElement:{hasAttribute:()=>true},styleSheets:[{media:{mediaText:''},cssRules:[rule]}]};
  const css=mirror(class {},doc,()=>({getPropertyValue:()=>'#111'}),Rule,class {},class {});
  assert.equal(css.match(/var\(--line\)/g).length,3);
  assert.match(css,/border-top:3px solid color-mix\(in srgb, var\(--rule\)/);
  assert.doesNotMatch(css,/border-right-width|background/);
});

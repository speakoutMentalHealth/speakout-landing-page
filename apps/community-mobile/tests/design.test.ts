import assert from 'node:assert/strict';
import test from 'node:test';
import { colors, layoutFor, zoneTheme } from '../src/design.ts';

function luminance(hex:string) {
  const rgb=hex.slice(1).match(/.{2}/g)!.map(x=>parseInt(x,16)/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
}
function contrast(a:string,b:string){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
test('readable shared foregrounds meet 4.5:1 contrast for standard text',()=>{
  for(const [a,b] of [[colors.ink,colors.white],[colors.muted,colors.paper],[colors.blue,colors.white],[colors.white,colors.navy],[colors.deep,colors.gold],[colors.error,colors.white]])assert.ok(contrast(a,b)>=4.5,`${a}/${b}`);
  for(const theme of Object.values(zoneTheme))assert.ok(contrast(theme.accent,theme.tint)>=4.5);
});
test('navigation and content adapt to phone, tablet, wide and large-text contexts',()=>{
  assert.equal(layoutFor(320).homeColumns,1);
  assert.equal(layoutFor(390).homeColumns,2);
  assert.equal(layoutFor(768).wideHero,true);
  assert.equal(layoutFor(768).rail,false);
  assert.equal(layoutFor(1180).rail,true);
  assert.equal(layoutFor(1180).homeColumns,4);
  assert.equal(layoutFor(1180,1.5).rail,false);
  assert.equal(layoutFor(390,1.5).homeColumns,1);
});

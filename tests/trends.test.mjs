import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze, spans} from '../web/trends.mjs';

const state={phrase:'tariffs',second:'trade',scope:'response',language:'en',cutoff:'2025-03-04'};
function row(date,response,fr='',org='a') {
  const text=Array(15).fill('');
  text[7]=' tariffs ';
  text[9]=response && ' '+response+' ';
  text[10]=fr && ' '+fr+' ';
  return [{date,org,institution:org},text];
}
const rows=[row('2025-03-04','tariffs tariffs trade','commerce'),row('2025-02-20','tariff','droits de douane','b'),
            row('2025-01-01','','commerce'),row('','tariffs')];
test('shares count each eligible note once per phrase and include the cutoff on the later side',()=>{
  const result=analyze(rows,state);
  assert.equal(result.overall.total,2);
  assert.deepEqual(result.overall.counts,[1,1]);
  assert.deepEqual(result.sides.map(g=>g.counts),[[0,0],[1,1]]);
  assert.equal(result.matches.length,1);
});
test('language, month and department filters change the base. Reading a bar preserves it',()=>{
  const result=analyze(rows,{...state,language:'fr',phrase:'Commerce',interval:'month',period:'2025-01',term:'1'});
  assert.equal(result.matches.length,1);
  assert.equal(result.overall.total,3);
  assert.equal(result.periods.length,3);
  assert.deepEqual(result.overall.counts,[2,0]);
  assert.equal(analyze(rows,{...state,department:'b'}).overall.total,1);
  assert.equal(analyze(rows,{...state,side:'1'}).matches.length,0);
});
test('fields never join, missing translations stay missing, and question wording is independent',()=>{
  assert.equal(analyze(rows,{...state,scope:'issue'}).overall.counts[0],3);
  assert.equal(analyze(rows,{...state,scope:'all',phrase:'tariffs tariff'}).overall.counts[0],0);
  assert.equal(analyze(rows,{...state,language:'fr'}).matches.length,0);
});
test('highlight normalized words in the original accents and punctuation',()=>{
  const text='Un droit, des DROITS-de douane. Droitsier';
  assert.deepEqual(spans(text,['droits de DOÛANE','droits']).map(([a,b])=>text.slice(a,b)),['DROITS-de douane']);
});

import {mostNotes} from '../web/trends.mjs';
test('most notes ignores percentages, handles ties and skips zero counts', () => {
  const periods = [{label:'2020',total:2, counts:[1,1]},{label:'2021',total:100, counts:[2,1]}];
  assert.equal(mostNotes(periods,0).label,'2021');
  assert.equal(mostNotes(periods,1).label,'2020');
  assert.equal(mostNotes([{counts:[0,0]}],1),null);
});

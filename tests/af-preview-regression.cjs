'use strict';
const {parse,MAX_BYTES}=require('../af-preview-validator.js');
const {species:catalog}=require('../af-preview-catalog.json');
const sample=require('../docs/af-integration/af-preview.example.json');
const copy=()=>JSON.parse(JSON.stringify(sample));
const run=(v,c=catalog)=>parse(JSON.stringify(v),c);
let count=0;
function test(name,fn){try{fn();count++;console.log('PASS '+name)}catch(e){throw Error(name+': '+e.message)}}
function ok(v){if(!v)throw Error('assertion failed')}
function bad(fn){let threw=false;try{fn()}catch{threw=true}ok(threw)}
function change(key,value){let v=copy();v.rows[0][key]=value;return v}
test('AF 내보내기 호환',()=>ok(run(copy()).rows.length===2));
test('숫자 ID 및 지역폼 분리',()=>{let r=run(copy());ok(r.rows[0].speciesKey==='DIGLETT'&&r.rows[1].speciesKey==='ALOLA_DIGLETT')});
test('공식 고정 카탈로그 매핑',()=>ok(Object.keys(catalog).length===1084&&Object.values(catalog).filter(r=>r.starter).length===572&&catalog[6570].key==='HISUI_ZORUA'&&catalog[8194].key==='PALDEA_WOOPER'));
test('미확인 상태 유지',()=>{let r=run(copy());ok(r.rows[1].owned===null&&r.rows[1].candy===null&&r.summary.unknownOwned===1&&r.summary.notOwned===0)});
test('0과 false 유지',()=>{let r=run(change('candy',0));ok(r.rows[0].candy===0&&r.rows[0].hiddenUnlocked===false)});
test('0.25 할인 코스트 허용',()=>{let v=copy();Object.assign(v.rows[0],{baseCost:1,currentCost:.25,costReduction:2,nextReductionCandyRequired:0});ok(!run(v).warnings.some(w=>w.code==='CLASSIC_COST_DIFF'))});
test('중복 종 ID 거부',()=>{let v=copy();v.rows.push(v.rows[0]);bad(()=>run(v))});
test('미래 스키마 거부',()=>{let v=copy();v.schemaVersion=2;bad(()=>run(v))});
test('계정 바인딩 데이터 거부',()=>{let v=copy();v.accountBinding='profile';bad(()=>run(v))});
test('미확정 전체 범위 거부',()=>{let v=copy();v.coverage='full';bad(()=>run(v))});
test('추가 필드 및 토큰 거부',()=>{let v=copy();v.token='synthetic';bad(()=>run(v));v=copy();v.rows[0].token='synthetic';bad(()=>run(v))});
test('누락 필드 거부',()=>{let v=copy();delete v.rows[0].candy;bad(()=>run(v))});
test('잘못된 JSON 거부',()=>bad(()=>parse('{',catalog)));
test('2 MiB 초과 거부',()=>bad(()=>parse(' '.repeat(MAX_BYTES+1),catalog)));
test('IV 범위 거부',()=>bad(()=>run(change('ivs',[31,31,31,31,31,32]))));
test('성격 중복 및 범위 거부',()=>{bad(()=>run(change('natureIds',[3,3])));bad(()=>run(change('natureIds',[25])))});
test('알기술 비트 범위 거부',()=>bad(()=>run(change('eggMoveMask',16))));
test('BigInt 정밀도 문자열 보존',()=>{const s='1180591620717411303425';ok(run(change('caughtAttr',s)).rows[0].caughtAttr===s);bad(()=>run(change('caughtAttr',Number(s))))});
test('미매핑 ID 경고',()=>ok(run(change('speciesId',999999)).warnings.some(w=>w.code==='UNMAPPED_ID')));
test('비스타터 ID 경고',()=>ok(run(change('speciesId',51)).warnings.some(w=>w.code==='CATALOG_NOT_STARTER')));
test('카탈로그 없이 안전하게 미매핑',()=>ok(run(copy(),null).summary.mapped===0));
test('보유 상태 모순 경고',()=>ok(run(change('caughtAttr','0')).warnings.some(w=>w.code==='OWNED_MISMATCH')));
test('패시브 상태 모순 경고',()=>ok(run(change('passiveEnabled',true)).warnings.some(w=>w.code==='PASSIVE_STATE_MISMATCH')));
test('숨특 상태 모순 경고',()=>ok(run(change('hiddenUnlocked',true)).warnings.some(w=>w.code==='HIDDEN_MISMATCH')));
test('클래식 비용 불일치 경고',()=>ok(run(change('currentCost',.5)).warnings.some(w=>w.code==='CLASSIC_COST_DIFF')));
test('잘못된 UTC 날짜 거부',()=>{let v=copy();v.capturedAt='2026-02-30T12:00:00.000Z';bad(()=>run(v))});
test('음수 사탕 거부',()=>bad(()=>run(change('candy',-1))));
console.log('총 '+count+'개 통과');

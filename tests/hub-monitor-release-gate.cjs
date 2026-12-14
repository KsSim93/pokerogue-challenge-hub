'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const prod=read('firestore.rules'),all=read('docs/af-integration/draft.2/firestore-dex-candidate.rules'),only=read('docs/af-integration/draft.2/firestore-monitor-only-candidate.rules'),end='  }\n}\n',marker="    // Read-only monitoring candidate; independent of all execution/settings gates.\n";
assert.equal(only,prod.slice(0,-end.length)+'\n'+all.slice(all.indexOf(marker)));
assert.deepEqual([...only.matchAll(/match \/users\/\{uid\}\/([^\s]+) \{/g)].map(m=>m[1]),['records/main','afMonitor/latest']);
for(const gate of ['CLOUD_MONITOR_ENABLED','CLOUD_SETTINGS_ENABLED','CLOUD_DEX_ENABLED'])assert.match(read('sync.js'),new RegExp('const '+gate+'=false;'));
console.log('PASS monitor-only exact existing records and monitor candidate; production gate unchanged');

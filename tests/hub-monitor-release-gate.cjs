'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const prod=read('firestore.rules'),all=read('docs/af-integration/draft.2/firestore-dex-candidate.rules'),only=read('docs/af-integration/draft.2/firestore-monitor-only-candidate.rules'),end='  }\n}\n',marker="    // Read-only monitoring candidate; independent of all execution/settings gates.\n";
assert.equal(prod,only);
assert.equal(only.slice(only.indexOf(marker)),all.slice(all.indexOf(marker)));
const legacy=only.slice(0,only.indexOf(marker)).trimEnd()+'\n'+end;
const expectedLegacy=`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/records/main {
      allow get: if request.auth != null && request.auth.uid == uid;
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['payload','updatedAt'])
        && request.resource.data.keys().hasAll(['payload','updatedAt'])
        && request.resource.data.payload is string
        && request.resource.data.payload.size() <= 500000
        && request.resource.data.updatedAt == request.time;
    }
  }
}
`;
assert.equal(legacy.replace(/\s/g,''),expectedLegacy.replace(/\s/g,''));
assert.deepEqual([...only.matchAll(/match \/users\/\{uid\}\/([^\s]+) \{/g)].map(m=>m[1]),['records/main','afMonitor/latest']);
for(const gate of ['CLOUD_SETTINGS_ENABLED','CLOUD_DEX_ENABLED'])assert.match(read('sync.js'),new RegExp('const '+gate+'=false;'));
assert.match(read('sync.js'),/const CLOUD_MONITOR_ENABLED=true;/);
assert.match(read('sync.js'),/state\.config\?\.projectId==='pokerogue-challenge-hub'/);
assert.match(read('index.html'),/sync\.js\?v=1\.2\.27-monitor-release/);
console.log('PASS monitor-only exact existing records and monitor candidate; approved monitor gate only');

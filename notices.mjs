import fs from 'node:fs';for(const p of ['LICENSE','THIRD_PARTY_NOTICES.md'])fs.copyFileSync(p,'dist/'+p)

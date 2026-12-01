// Consume the canonical LifeSpace SDK at a fixed source revision. Only build-time
// network access; no runtime CDN, no second crypto implementation, no secrets.
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { build } from 'esbuild';
const revision='87d24693057fc1dd9d25d549993af729c4bf29b6';
const blobs={
  'browser.mjs':'91d3893e1e0d8a80e3d1208dde31a8becbdb9973',
  'index.mjs':'2d5b180c468ecb12eeae5d8885d979f0cc228538',
  'protocol.mjs':'0c79a8412f0ae3cfb52ffbe291196cc73cda71a3',
  'primitives.mjs':'7455b21ce3667d72e98ed0ebc9def824ec3ad380',
  'argon2-worker.mjs':'1e2b54dcb4379f898ff1b122c1b0c6c583452892',
  'argon2-provider.mjs':'52b853abfc700d816cd69bdaf8807f05c5526e06',
};
const root=fileURLToPath(new URL('./',import.meta.url));
const out=join(root,'public','crypto');
const temp=await mkdtemp(join(root,'node_modules','.lifespace-crypto-'));
try{
  await Promise.all(Object.entries(blobs).map(async ([name,expected])=>{
    const response=await fetch('https://raw.githubusercontent.com/huangshirui/LifeSpace/'+revision+'/sdk/crypto/'+name,{redirect:'error',signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw new Error('Pinned LifeSpace SDK unavailable: '+name);
    const bytes=Buffer.from(await response.arrayBuffer());
    const sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    if(sha!==expected)throw new Error('LifeSpace SDK source integrity mismatch: '+name);
    await writeFile(join(temp,name),bytes);
  }));
  await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
  await build({entryPoints:{browser:join(temp,'browser.mjs'),'argon2-worker':join(temp,'argon2-worker.mjs')},outdir:out,outExtension:{'.js':'.mjs'},bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,legalComments:'linked',sourcemap:false});
}finally{await rm(temp,{recursive:true,force:true});}

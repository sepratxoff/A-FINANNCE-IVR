import test from 'node:test';import assert from 'node:assert/strict';
import {createHandler} from '../api/webhooks/ezlynx-sync.js';
const res=()=>({setHeader(){},status(n){this.code=n;return this},json(x){this.data=x;return this}});
test('EZLynx receiver fails closed until sync is ready',async()=>{
 const secret='test-only-secret-at-least-32-bytes-long';const handler=createHandler({getSecret:()=>secret});
 for(const value of [undefined,'wrong',secret+'x']){let r=res();await handler({method:'POST',headers:{'x-webhook-secret':value}},r);assert.equal(r.code,401)}
 let r=res();await handler({method:'POST',headers:{'x-webhook-secret':secret}},r);assert.equal(r.code,503);assert.equal(r.data.error,'sync_not_configured');
 r=res();await createHandler({getSecret:()=>''})({method:'POST',headers:{'x-webhook-secret':''}},r);assert.equal(r.code,401);
});

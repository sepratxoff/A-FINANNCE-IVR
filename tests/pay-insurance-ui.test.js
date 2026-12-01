import test from 'node:test';import assert from 'node:assert/strict';import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import {createServer} from 'vite';

test('insurance payments render independent policy panels and safe fallbacks',async()=>{
 const vite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
 try{const {default:LiveAccount}=await vite.ssrLoadModule('/src/LiveAccount.jsx');const t=(es)=>es;
 const render=policies=>renderToStaticMarkup(React.createElement(LiveAccount,{route:'pay-insurance',session:{customer:{first_name:'Test',last_name:'Example',zip:'75670'},active_policies:policies},t,wa:'https://wa.me/19039385626',lang:'es'}));
 const html=render([{policy_number:'P1',carriers:{carrier_name:'Carrier One',customer_payment_url:'https://one.example/pay'}},{policy_number:'P2',carriers:{carrier_name:'Carrier Two',customer_payment_url:'https://two.example/pay'}}]);
 assert.equal((html.match(/<details /g)||[]).length,2);assert.match(html,/<details class="policy-accordion" open=""/);assert.match(html,/Carrier One/);assert.match(html,/Carrier Two/);assert.match(html,/https:\/\/one\.example\/pay/);assert.match(html,/https:\/\/two\.example\/pay/);assert.equal((html.match(/75670/g)||[]).length,2);
 const one=render([{policy_number:'ONLY',carriers:{carrier_name:'Single Carrier',customer_payment_url:'https://one.example/pay'}}]);assert.doesNotMatch(one,/<details /);assert.match(one,/Single Carrier/);assert.match(one,/https:\/\/one\.example\/pay/);assert.match(one,/75670/);
 const missing=render([]);assert.doesNotMatch(missing,/<details /);assert.match(missing,/No encontramos una póliza activa/);assert.match(missing,/tel:\+19039385626/);assert.match(missing,/wa\.me/);
 const bad=render([{policy_number:'P3',carriers:{customer_payment_url:'javascript:alert(1)'}}]);assert.doesNotMatch(bad,/javascript:/);assert.match(bad,/El pago en línea no está disponible/);
 }finally{await vite.close()}
});

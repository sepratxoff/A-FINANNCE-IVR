import test from 'node:test';
import assert from 'node:assert/strict';
import {homeView} from '../src/home-view.js';

test('home waits for session and defaults to login for signed-out visitors',()=>{
 assert.equal(homeView({loading:true,session:null,guestBrowse:false}),'loading');
 assert.equal(homeView({loading:false,session:null,guestBrowse:false}),'login');
 assert.equal(homeView({loading:false,session:{authenticated:true},guestBrowse:false}),'menu');
 assert.equal(homeView({loading:false,session:null,guestBrowse:true}),'menu');
 assert.equal(homeView({loading:false,session:null,guestBrowse:false}),'login');
});

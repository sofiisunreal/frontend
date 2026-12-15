import test from 'node:test';
import assert from 'node:assert/strict';
import {clearPendingPurchaseReference,hasLifetimeAccess,hasValidAccess,isSafePurchaseReference,isTrustedPaystackCheckoutUrl,paymentReturnReference,pendingPurchaseReference,rememberPurchaseReference,validateAccessStatus,validatePurchase} from '../src/lib/billingState.js';
const reference='bgt_'+'a'.repeat(32),other='bgt_'+'b'.repeat(32);
const active={has_lifetime_access:true,entitlement_status:'active',purchase_required:false};
const unpaid={has_lifetime_access:false,entitlement_status:null,purchase_required:true};
const snapshot={reference,status:'successful',expected_amount_minor:105000,expected_currency:'KES'};
const storage=()=>{const data=new Map();return{getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,String(value)),removeItem:key=>data.delete(key)};};
test('actual backend UUID references only; reject ambiguous callbacks and illustrative placeholders',()=>{assert.ok(isSafePurchaseReference(reference));for(const value of ['bgt_example','../reference','bgt_'+'a'.repeat(31),'bgt_'+'A'.repeat(32),'',null,123])assert.equal(isSafePurchaseReference(value),false);assert.equal(paymentReturnReference('/payment/complete?reference='+reference+'&status=success'),reference);assert.equal(paymentReturnReference('/payment/complete?reference='+reference+'&reference='+other),null);assert.equal(paymentReturnReference('/payment/complete?status=success'),null);});
test('hosted checkout allowlist rejects scheme, hostname, credentials and custom-port spoofing',()=>{assert.ok(isTrustedPaystackCheckoutUrl('https://checkout.paystack.com/test-code'));assert.ok(isTrustedPaystackCheckoutUrl('https://checkout.paystack.com:443/resume/test-code'));for(const url of ['http://checkout.paystack.com/x','https://checkout.paystack.com.evil.test/x','https://checkout.paystack.com@evil.test/x','https://evil@checkout.paystack.com/x','https://checkout.paystack.com:8443/x','javascript:alert(1)','//checkout.paystack.com/x',null])assert.equal(isTrustedPaystackCheckoutUrl(url),false,url);});
test('only a consistent authenticated access snapshot represents active entitlement',()=>{assert.deepEqual(validateAccessStatus(active),active);assert.deepEqual(validateAccessStatus(unpaid),unpaid);for(const entitlement_status of ['revoked','refunded','chargeback_suspended']){const result=validateAccessStatus({...unpaid,entitlement_status});assert.equal(hasLifetimeAccess(result),false);}for(const value of [{has_lifetime_access:true},{...active,purchase_required:true},{...unpaid,entitlement_status:'active'},{...active,has_lifetime_access:'true'},{...unpaid,entitlement_status:'unknown'},null,[]])assert.throws(()=>validateAccessStatus(value));assert.equal(hasLifetimeAccess({status:'successful',activated:true}),false);});
const freeContract={tier:'free',has_plus_access:false,has_lifetime_access:false,entitlement_status:null,purchase_required:true,limits:{accounts:{limit:2,used:1,unlimited:false},budgets:{limit:2,used:2,unlimited:false},savings_goals:{limit:1,used:0,unlimited:false}}};
const plusContract={tier:'plus',has_plus_access:true,has_lifetime_access:true,entitlement_status:'active',purchase_required:false,limits:{accounts:{limit:null,used:4,unlimited:true},budgets:{limit:null,used:3,unlimited:true},savings_goals:{limit:null,used:2,unlimited:true}}};
test('validated backend Free and Plus contracts preserve tier, entitlement and resource usage',()=>{
 assert.deepEqual(validateAccessStatus(freeContract),freeContract);
 assert.deepEqual(validateAccessStatus(plusContract),plusContract);
 assert.equal(hasLifetimeAccess(validateAccessStatus(plusContract)),true);
 assert.equal(hasLifetimeAccess(validateAccessStatus(freeContract)),false);
});
test('malformed and internally inconsistent tier or limit contracts are rejected',()=>{
 for(const bad of [
  {...freeContract,tier:'plus'},
  {...plusContract,has_plus_access:false},
  {...freeContract,limits:{...freeContract.limits,accounts:{limit:-1,used:1,unlimited:false}}},
  {...freeContract,limits:{...freeContract.limits,budgets:{limit:2,used:-1,unlimited:false}}},
  {...freeContract,limits:{...freeContract.limits,savings_goals:{limit:1,used:0,unlimited:true}}},
  {...plusContract,limits:{...plusContract.limits,accounts:{limit:4,used:4,unlimited:true}}},
  {...freeContract,limits:{accounts:freeContract.limits.accounts}},
  {...freeContract,limits:null},
 ]) assert.throws(()=>validateAccessStatus(bad));
});
test('legacy billing snapshots remain compatible while partial Freemium contracts fail closed',()=>{
 assert.deepEqual(validateAccessStatus(active),active);
 assert.deepEqual(validateAccessStatus(unpaid),unpaid);
 assert.throws(()=>validateAccessStatus({...unpaid,tier:'free'}));
});
test('purchase schemas reject mismatched records and accept already-activated verification',()=>{assert.equal(validatePurchase(snapshot,reference),snapshot);assert.doesNotThrow(()=>validatePurchase({...snapshot,has_lifetime_access:true,activated:false},reference,true));for(const bad of [{...snapshot,reference:other},{...snapshot,status:'success'},{...snapshot,expected_currency:'USD'},{...snapshot,expected_amount_minor:-1},null])assert.throws(()=>validatePurchase(bad,reference));assert.throws(()=>validatePurchase(snapshot,reference,true));});
test('resume hints are owner-aware and cannot stand in for an entitlement',()=>{const store=storage();assert.ok(rememberPurchaseReference(reference,1,store));assert.equal(pendingPurchaseReference(1,store),reference);assert.equal(pendingPurchaseReference(2,store),null);rememberPurchaseReference(reference,undefined,store);assert.equal(pendingPurchaseReference(2,store),null);assert.equal(hasLifetimeAccess(store),false);clearPendingPurchaseReference(other,store);assert.equal(pendingPurchaseReference(1,store),reference);clearPendingPurchaseReference(reference,store);assert.equal(pendingPurchaseReference(1,store),null);assert.equal(rememberPurchaseReference('unsafe',1,store),false);});
test('storage failures never grant access or break validation',()=>{const broken={getItem(){throw Error('denied')},setItem(){throw Error('denied')},removeItem(){throw Error('denied')}};assert.equal(pendingPurchaseReference(1,broken),null);assert.equal(rememberPurchaseReference(reference,1,broken),false);assert.doesNotThrow(()=>clearPendingPurchaseReference(null,broken));});

const freeContractValid = {
  tier: 'free',
  has_plus_access: false,
  has_lifetime_access: false,
  entitlement_status: null,
  purchase_required: true,
  limits: {
    accounts: {limit: 2, used: 0, unlimited: false},
    budgets: {limit: 2, used: 0, unlimited: false},
    savings_goals: {limit: 1, used: 0, unlimited: false}
  }
};

const plusContractValid = {
  tier: 'plus',
  has_plus_access: true,
  has_lifetime_access: true,
  entitlement_status: 'active',
  purchase_required: false,
  limits: {
    accounts: {limit: null, used: 5, unlimited: true},
    budgets: {limit: null, used: 3, unlimited: true},
    savings_goals: {limit: null, used: 2, unlimited: true}
  }
};

test('hasValidAccess allows a valid new Free user', () => {
  const result = validateAccessStatus(freeContractValid);
  assert.equal(hasValidAccess(result), true);
});

test('hasValidAccess allows an active Plus user', () => {
  const result = validateAccessStatus(plusContractValid);
  assert.equal(hasValidAccess(result), true);
});

test('hasValidAccess denies a refunded user', () => {
  const refunded = {...freeContractValid, entitlement_status: 'refunded'};
  const result = validateAccessStatus(refunded);
  assert.equal(hasValidAccess(result), false);
});

test('hasValidAccess denies a revoked user', () => {
  const revoked = {...freeContractValid, entitlement_status: 'revoked'};
  const result = validateAccessStatus(revoked);
  assert.equal(hasValidAccess(result), false);
});

test('hasValidAccess denies a chargeback-suspended user', () => {
  const chargeback = {...freeContractValid, entitlement_status: 'chargeback_suspended'};
  const result = validateAccessStatus(chargeback);
  assert.equal(hasValidAccess(result), false);
});

test('hasValidAccess denies an inconsistent Free response', () => {
  const inconsistent = {...freeContractValid, has_plus_access: true};
  assert.throws(() => validateAccessStatus(inconsistent));
});

test('hasValidAccess denies missing or malformed access data', () => {
  assert.equal(hasValidAccess(null), false);
  assert.equal(hasValidAccess({}), false);
  assert.equal(hasValidAccess({tier: 'free'}), false);
  assert.equal(hasValidAccess({tier: 'free', has_plus_access: false}), false);
  assert.equal(hasValidAccess({tier: 'free', has_plus_access: false, has_lifetime_access: false}), false);
  assert.equal(hasValidAccess({tier: 'free', has_plus_access: false, has_lifetime_access: false, entitlement_status: null}), false);
  assert.equal(hasValidAccess({tier: 'free', has_plus_access: false, has_lifetime_access: false, entitlement_status: null, purchase_required: false}), false);
});

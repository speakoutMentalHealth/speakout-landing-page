import {bookstorePaymentRoute} from "./bookstore-payments.js";
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const isRef=value=>typeof value==="string"&&/^sotest-[a-f0-9]{32}$/.test(value);
const isId=value=>typeof value==="string"&&/^[A-Za-z0-9_-]{1,180}$/.test(value);
const positiveInt=value=>Number.isSafeInteger(value)&&value>0;
export async function verifyWebhook(raw,signature,secret){
  if(!/^[a-f0-9]{128}$/i.test(signature||"")||typeof secret!=="string"||!secret)return false;
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-512"},false,["verify"]);
  const bytes=Uint8Array.from(signature.match(/../g),part=>parseInt(part,16));
  return crypto.subtle.verify("HMAC",key,bytes,raw);
}
export async function readWebhookBody(request){
  if(!request.body)fail("Missing webhook payload.");
  const reader=request.body.getReader(),chunks=[];let total=0;
  try{
    while(true){
      const {value,done}=await reader.read();if(done)break;
      total+=value.byteLength;if(total>262144){await reader.cancel();fail("Webhook too large.",413);}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const raw=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.byteLength;}
  return raw;
}
export async function handleBookstoreWebhook({raw,signature,secret,get,transaction,provider}){
  if(!(await verifyWebhook(raw,signature,secret)))fail("Invalid webhook signature.",401);
  let event;try{event=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));}catch{fail("Invalid webhook payload.");}
  // Only charge.success is fulfilled automatically. Refunds/disputes need
  // provider lookup and explicit reconciliation; never trust event status alone.
  if(event?.event!=="charge.success"||!isRef(event?.data?.reference))return {accepted:true,ignored:true};
  const reference=event.data.reference;
  const order=await get("bookstoreOrders/"+reference);
  if(!order||order.mode!=="test"||!isId(order.userId))return {accepted:true,ignored:true};
  if(order.status==="refunded")return {accepted:true,ignored:true};
  const result=await bookstorePaymentRoute({action:"verify",user:{uid:order.userId},data:{reference},transaction,get,provider});
  if(result.status!=="paid")fail("Payment not yet verified.",503);
  return {accepted:true};
}
export async function reconcileTestRefund({user,data,get,transaction,provider,now=()=>new Date().toISOString()}){
  if(!["admin","super_admin"].includes(user?.profile?.role)||user.profile.status!=="approved"||!isId(user.uid))fail("Administrator access required.",403);
  const reference=data?.reference,refundId=data?.refundId;
  if(!isRef(reference)||!positiveInt(refundId))fail("Provide a valid test order reference and numeric provider refund ID.");
  const path="bookstoreOrders/"+reference;
  const original=await get(path);
  if(!original||original.mode!=="test"||!["paid","refunded"].includes(original.status))fail("Paid test order not found.",404);
  // Independent provider calls. No refund is created and no money is moved.
  const charge=await provider.verify(reference);
  const refund=await provider.fetchRefund(refundId);
  if(charge?.reference!==reference||charge.domain!=="test"||charge.currency!==original.currency||
    charge.amount!==original.amountMinor||!positiveInt(charge.id)||!["success","reversed","reversal pending"].includes(charge.status))fail("Original payment could not be matched.",409);
  if(refund?.id!==refundId||refund.domain!=="test"||refund.transaction!==charge.id||
    refund.currency!==original.currency||refund.status!=="processed"||!positiveInt(refund.amount)||refund.amount>original.amountMinor)fail("Processed refund could not be matched.",409);
  return transaction(async tx=>{
    const current=await tx.get(path);
    if(!current||current.mode!=="test"||current.userId!==original.userId||current.bookId!==original.bookId||current.amountMinor!==original.amountMinor||current.currency!==original.currency||!["paid","refunded"].includes(current.status))fail("Order changed; review required.",409);
    const refundPath="bookstorePaymentEvents/refund-"+refundId;
    const previous=await tx.get(refundPath);
    if(previous){
      if(previous.reference!==reference||previous.amountMinor!==refund.amount)fail("Refund reference conflict.",409);
      return {status:current.status,refundedMinor:current.refundedMinor||0,duplicate:true};
    }
    const total=(current.refundedMinor||0)+refund.amount;
    if(!positiveInt(total)||total>current.amountMinor)fail("Refund exceeds original payment; reconcile manually.",409);
    const full=total===current.amountMinor;
    const entitlementPath="bookstoreEntitlements/"+current.userId+"/books/"+current.bookId;
    const entitlement=await tx.get(entitlementPath);
    const ledgerPath="bookstoreLedger/"+reference;
    const ledger=await tx.get(ledgerPath);
    if(!entitlement||entitlement.reference!==reference||entitlement.mode!=="test")fail("Entitlement requires review.",409);
    if(current.commercialTerms&&!ledger)fail("Missing sale ledger; reconcile manually.",409);
    if(ledger&&(ledger.reference!==reference||ledger.mode!=="test"||ledger.grossMinor!==current.amountMinor))fail("Ledger mismatch.",409);
    tx.set(refundPath,{reference,refundId,bookId:current.bookId,amountMinor:refund.amount,currency:current.currency,mode:"test",status:"refund_verified",reviewedBy:user.uid,reviewedAt:now()});
    tx.set(path,{...current,status:full?"refunded":"paid",refundedMinor:total,refundUpdatedAt:now()});
    if(full)tx.set(entitlementPath,{...entitlement,status:"revoked",revokedAt:now(),revocationReason:"verified_full_test_refund"});
    // Preserve original allocations for audit; never treat a partial refund as a
    // settled reversal or assume provider fees are refundable.
    if(ledger)tx.set(ledgerPath,{...ledger,status:full?"test_refunded":"partial_refund_review",refundedMinor:total,withdrawable:false});
    return {status:full?"refunded":"paid",refundedMinor:total,duplicate:false};
  });
}

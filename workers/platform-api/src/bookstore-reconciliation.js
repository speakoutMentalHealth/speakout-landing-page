import {bookstorePaymentRoute} from "./bookstore-payments.js";
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const ref=value=>typeof value==="string"&&/^sotest-[a-f0-9]{32}$/.test(value);
const id=value=>typeof value==="string"&&/^[A-Za-z0-9_-]{1,180}$/.test(value);
const encoder=new TextEncoder();
async function match(secret,bytes,hex){
  if(!/^[0-9a-f]{128}$/.test(hex||""))return false;
  const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-512"},false,["verify"]);
  const signature=Uint8Array.from(hex.match(/../g),v=>parseInt(v,16));
  return crypto.subtle.verify("HMAC",key,signature,bytes);
}
export async function validWebhookSignature({bytes,modern,legacy,signingSecret,legacySecret,now=Math.floor(Date.now()/1000)}){
  if(modern){
    if(!signingSecret?.startsWith("whsec_"))return false;
    const parts=modern.split(",").map(x=>x.trim());
    const timestamps=parts.filter(x=>x.startsWith("t="));
    if(timestamps.length!==1)return false;
    const t=timestamps[0].slice(2);
    if(!/^\d{1,12}$/.test(t)||Math.abs(now-Number(t))>300)return false;
    const prefix=encoder.encode(t+".");const message=new Uint8Array(prefix.length+bytes.length);
    message.set(prefix);message.set(bytes,prefix.length);
    for(const part of parts.filter(x=>x.startsWith("v1="))){
      const m=part.match(/^v1=whk_[A-Za-z0-9_-]+:([0-9a-f]{128})$/);
      if(m&&await match(signingSecret,message,m[1]))return true;
    }
    return false;
  }
  // Never fall back to the legacy scheme if modern signing is configured.
  if(signingSecret||!/^sk_test_[A-Za-z0-9]+$/.test(legacySecret||""))return false;
  return match(legacySecret,bytes,legacy);
}
export async function signedBookstoreWebhook({request,env,get,transaction,provider}){
  if(env.BOOKSTORE_WEBHOOK_TEST_ENABLED!=="true")fail("Webhook pilot disabled.",503);
  if(!request.body)fail("Missing webhook body.");
  // Bound untrusted input before parsing or verification.
  const reader=request.body.getReader();const chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>262144){await reader.cancel();fail("Webhook too large.",413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  const valid=await validWebhookSignature({bytes,modern:request.headers.get("Paystack-Signature"),legacy:request.headers.get("X-Paystack-Signature"),signingSecret:env.BOOKSTORE_PAYSTACK_WEBHOOK_SECRET,legacySecret:env.BOOKSTORE_PAYSTACK_SECRET});
  if(!valid)fail("Invalid webhook signature.",401);
  let event;try{event=JSON.parse(new TextDecoder().decode(bytes));}catch{fail("Invalid webhook JSON.");}
  if(event?.event!=="charge.success"||event.data?.domain!=="test"||!ref(event.data?.reference))return {status:"ignored"};
  const reference=event.data.reference;
  const order=await get("bookstoreOrders/"+reference);
  if(!order||order.mode!=="test"||!id(order.userId))return {status:"ignored"};
  // The signed event is only a signal. The existing verifier independently
  // obtains provider status and atomically writes the entitlement and ledger.
  const result=await bookstorePaymentRoute({action:"verify",user:{uid:order.userId},data:{reference},get,transaction,provider});
  if(!["paid","refunded"].includes(result.status))fail("Payment not yet confirmed.",503);
  return {status:"acknowledged"};
}
export async function reconcileTestRefund({user,data,get,transaction,provider,now=()=>new Date().toISOString()}){
  if(!["admin","super_admin"].includes(user?.profile?.role)||user.profile.status!=="approved")fail("Administrator access required.",403);
  const reference=data?.reference,refundId=data?.refundId;
  if(!ref(reference)||!Number.isSafeInteger(refundId)||refundId<=0)fail("Invalid purchase or refund reference.");
  const path="bookstoreOrders/"+reference;
  const order=await get(path);
  if(!order||order.mode!=="test"||!["paid","refunded"].includes(order.status))fail("Paid test purchase not found.",404);
  const payment=await provider.verify(reference),refund=await provider.refund(refundId);
  const transactionId=typeof refund.transaction==="object"?refund.transaction?.id:refund.transaction;
  if(payment.domain!=="test"||payment.reference!==reference||payment.currency!==order.currency||payment.amount!==order.amountMinor||
     !Number.isSafeInteger(payment.id)||payment.id<=0||refund.domain!=="test"||refund.id!==refundId||transactionId!==payment.id||
     refund.currency!==order.currency||!Number.isSafeInteger(refund.amount)||refund.amount<=0||refund.amount>order.amountMinor)fail("Refund does not match verified test purchase.",409);
  if(refund.status!=="processed")return {status:"not_processed"};
  return transaction(async tx=>{
    const current=await tx.get(path);
    if(!current||current.mode!=="test"||current.userId!==order.userId||current.bookId!==order.bookId||current.amountMinor!==order.amountMinor||current.currency!==order.currency||!["paid","refunded"].includes(current.status))fail("Order changed; review required.",409);
    const eventPath="bookstorePaymentEvents/refund-"+refundId;
    const previous=await tx.get(eventPath);
    if(previous){if(previous.reference!==reference)fail("Refund already linked elsewhere.",409);return {status:previous.status,duplicate:true};}
    const entitlementPath="bookstoreEntitlements/"+current.userId+"/books/"+current.bookId;
    const entitlement=await tx.get(entitlementPath);
    const ledgerPath="bookstoreLedger/"+reference,ledger=await tx.get(ledgerPath);
    if(current.status==="refunded")fail("Already fully refunded; manual review required.",409);
    if(!entitlement||entitlement.reference!==reference||entitlement.status!=="active")fail("Entitlement requires review.",409);
    const total=(current.refundedMinor||0)+refund.amount;
    if(!Number.isSafeInteger(total)||total>current.amountMinor)fail("Refund total exceeds purchase.",409);
    const full=total===current.amountMinor;
    const status=full?"refunded":"partial_refund_review";
    tx.set(eventPath,{reference,refundId,amountMinor:refund.amount,currency:current.currency,mode:"test",status,reviewedBy:user.uid,recordedAt:now()});
    tx.set(path,{...current,status:full?"refunded":"paid",refundedMinor:total,refundReviewStatus:status,updatedAt:now()});
    if(full)tx.set(entitlementPath,{...entitlement,status:"revoked",revokedAt:now(),reason:"verified_test_refund"});
    // Preserve the original allocations for audit; never treat them as current
    // available earnings after a refund. No fee reversals are assumed.
    if(ledger)tx.set(ledgerPath,{...ledger,status:full?"test_refunded":"test_partial_refund_hold",refundedMinor:total,withdrawable:false,heldMinor:current.amountMinor-total,updatedAt:now()});
    return {status,refundedMinor:total};
  });
}

import { testSaleLedger } from "./bookstore-authors.js";
// Staging-only payment pilot. Never accept client prices or payment status.
// Native live sales, royalties and refunds need separate release approval.
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const validId = value => {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,180}$/.test(value)) fail("Invalid identifier.");
  return value;
};
const validReference = value => {
  if (typeof value !== "string" || !/^sotest-[a-f0-9]{32}$/.test(value)) fail("Invalid purchase reference.");
  return value;
};
function manifest(listing) {
  const chapters = listing.chapters;
  if (!Array.isArray(chapters) || chapters.length < 1 || chapters.length > 150) fail("Book is not ready for test purchase.",409);
  const ids = new Set();
  return chapters.map(ch => {
    const id = validId(ch?.id);
    if (ids.has(id) || typeof ch.title !== "string" || !ch.title.trim() || ch.title.length > 200) fail("Invalid chapter index.",409);
    ids.add(id); return {id,title:ch.title.trim()};
  });
}
const amountValid = value => Number.isSafeInteger(value) && value >= 100 && value <= 100000000;

export function requireBookstorePilot(env) {
  if (env.FIREBASE_PROJECT_ID !== "speakout-portal-staging" ||
      env.BOOKSTORE_TEST_ENABLED !== "true" ||
      !/^sk_test_[A-Za-z0-9]+$/.test(env.BOOKSTORE_PAYSTACK_SECRET || "")) {
    fail("Bookstore test checkout is unavailable.", 503);
  }
}

export function makePaystackTestClient(secret, fetcher = fetch) {
  if (!/^sk_test_[A-Za-z0-9]+$/.test(secret || "")) fail("Test checkout configuration is unavailable.",503);
  async function call(path, body) {
    let result;
    try {
      const response = await fetcher("https://api.paystack.co" + path, {
        method: body ? "POST" : "GET",
        headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
        ...(body ? {body:JSON.stringify(body)} : {}),
        signal: AbortSignal.timeout(15000)
      });
      result = await response.json();
      if (!response.ok || result?.status !== true || !result?.data) throw new Error();
    } catch {
      fail("Payment provider unavailable. Use your existing purchase reference to recover.",502);
    }
    return result.data;
  }
  return {
    initialize: body => call("/transaction/initialize",body),
    verify: reference => call("/transaction/verify/" + validReference(reference)),
    refund: refundId => {if (!Number.isSafeInteger(refundId)||refundId<=0) fail("Invalid refund identifier.");return call("/refund/"+refundId);}
  };
}

function checkoutUrl(value) {
  try {
    const url = new URL(value);
    if (url.origin === "https://checkout.paystack.com" && !url.username && !url.password) return url.href;
  } catch {}
  fail("Invalid checkout destination.",502);
}
function orderProjection(order) {
  return {reference:order.reference,bookId:order.bookId,status:order.status,
    amountMinor:order.amountMinor,currency:order.currency,
    ...(order.checkoutUrl && order.status === "awaiting_payment" ? {checkoutUrl:checkoutUrl(order.checkoutUrl)} : {})};
}

export async function bookstorePaymentRoute({action,user,data,transaction,get,provider,makeReference = () => "sotest-" + crypto.randomUUID().replaceAll("-",""),now = () => new Date().toISOString()}) {
  const uid = validId(user?.uid);
  if (action === "recover") {
    const bookId = validId(data?.bookId);
    const lock = await get(`bookstoreOrders/lock-${uid}/books/${bookId}`);
    if (!lock) return {status:"not_started",bookId};
    const order = await get("bookstoreOrders/" + validReference(lock.reference));
    if (!order || order.userId !== uid || order.bookId !== bookId || order.mode !== "test") fail("Purchase not found.",404);
    return orderProjection(order);
  }
  if (action === "initialize") {
    const bookId = validId(data?.bookId);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email || "")) fail("A valid account email is required.");
    const entitlementPath = `bookstoreEntitlements/${uid}/books/${bookId}`;
    // One active test order per buyer/title prevents repeated checkout creation.
    const lockPath = `bookstoreOrders/lock-${uid}/books/${bookId}`;
    const reference = validReference(makeReference());
    const claim = await transaction(async tx => {
      const entitlement = await tx.get(entitlementPath);
      if (entitlement?.status === "active") return {owned:true};
      const lock = await tx.get(lockPath);
      if (lock) {
        const existing = await tx.get("bookstoreOrders/" + validReference(lock.reference));
        if (!existing || existing.userId !== uid || existing.bookId !== bookId) fail("Purchase recovery requires administrator review.",409);
        return {order:existing, fresh:false};
      }
      const listing = await tx.get("bookstoreListings/" + bookId);
      if (!listing || listing.status !== "published" || listing.testCheckoutEnabled !== true ||
          listing.currency !== "NGN" || !amountValid(listing.priceMinor)) fail("This title is not available for test purchase.",409);
      let commercialTerms;
      if(listing.commercialTermsRequired === true){
        const terms = await tx.get("bookstoreCommercialTerms/" + bookId);
        if(!terms || terms.bookId!==bookId || terms.mode!=="test" || !Number.isSafeInteger(terms.commissionBps) || terms.commissionBps<0 || terms.commissionBps>10000 || !Number.isSafeInteger(terms.version))fail("Commercial terms unavailable.",409);
        commercialTerms={authorId:validId(terms.authorId),commissionBps:terms.commissionBps,version:terms.version};
      }
      const order = {reference,bookId,userId:uid,amountMinor:listing.priceMinor,currency:"NGN",
        ...(commercialTerms?{commercialTerms}:{}),
        mode:"test",status:"initializing",title:String(listing.title || "Untitled book").slice(0,200),chapters:manifest(listing),createdAt:now()};
      tx.set("bookstoreOrders/" + reference,order);
      tx.set(lockPath,{reference});
      return {order,fresh:true};
    });
    if (claim.owned) return {status:"owned",bookId};
    if (!claim.fresh) return orderProjection(claim.order);
    const order = claim.order;
    // External calls must occur outside retriable Firestore transactions.
    const initialized = await provider.initialize({email:user.email,amount:order.amountMinor,currency:order.currency,
      reference:order.reference,callback_url:"https://speakout-portal-staging.web.app/bookstore-pilot.html"});
    if (initialized.reference !== order.reference) fail("Provider reference mismatch.",502);
    const url = checkoutUrl(initialized.authorization_url);
    return transaction(async tx => {
      const path = "bookstoreOrders/" + order.reference;
      const current = await tx.get(path);
      if (!current || current.userId !== uid) fail("Purchase recovery requires administrator review.",409);
      if (current.status !== "initializing") return orderProjection(current);
      const updated = {...current,status:"awaiting_payment",checkoutUrl:url,updatedAt:now()};
      tx.set(path,updated);
      return orderProjection(updated);
    });
  }
  if (action === "verify") {
    const reference = validReference(data?.reference);
    const path = "bookstoreOrders/" + reference;
    const order = await get(path);
    if (!order || order.userId !== uid || order.mode !== "test") fail("Purchase not found.",404);
    if (["paid","refunded"].includes(order.status)) return orderProjection(order);
    if (!["initializing","awaiting_payment"].includes(order.status)) fail("Purchase requires review.",409);
    const verified = await provider.verify(reference);
    if (verified.status !== "success") return {reference,status:"not_confirmed"};
    if (verified.domain !== "test" || verified.reference !== reference ||
        verified.currency !== order.currency || verified.amount !== order.amountMinor) fail("Payment details do not match the purchase.",409);
    return transaction(async tx => {
      const current = await tx.get(path);
      if (!current || current.userId !== uid || current.mode !== "test" || current.bookId !== order.bookId ||
          current.amountMinor !== order.amountMinor || current.currency !== order.currency) fail("Purchase changed; review required.",409);
      if (["paid","refunded"].includes(current.status)) return orderProjection(current);
      if (!["initializing","awaiting_payment"].includes(current.status)) fail("Purchase requires review.",409);
      const eventPath = "bookstorePaymentEvents/" + reference;
      const entitlementPath = `bookstoreEntitlements/${uid}/books/${validId(current.bookId)}`;
      const event = await tx.get(eventPath);
      const entitlement = await tx.get(entitlementPath);
      if (event || entitlement?.status === "active" || entitlement?.status === "revoked") fail("Purchase requires reconciliation.",409);
      const ledger = testSaleLedger(current,verified);
      if(ledger){
        const ledgerPath="bookstoreLedger/"+reference;
        if(await tx.get(ledgerPath))fail("Purchase requires reconciliation.",409);
        tx.set(ledgerPath,ledger);
      }
      const paid = {...current,status:"paid",verifiedAt:now()};
      tx.set(path,paid);
      tx.set(eventPath,{reference,userId:uid,bookId:current.bookId,amountMinor:current.amountMinor,currency:current.currency,mode:"test",status:"verified"});
      tx.set(entitlementPath,{bookId:current.bookId,userId:uid,status:"active",reference,mode:"test",title:current.title,chapters:current.chapters,grantedAt:now()});
      return orderProjection(paid);
    });
  }
  fail("Endpoint not found.",404);
}

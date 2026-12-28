import assert from "node:assert/strict";
import {
  DOI_ENGINE_VERSION, normalizeDOIText, tokenizeDOI, classifyDOIIntent, resolveDOIQuestion, getDOITimeGreeting, isDOICustomerQuery,
  rankDOISources, answerDOIQuestion
} from "../dai/engine.mjs";

assert.equal(DOI_ENGINE_VERSION, "1.5.0");
assert.equal(normalizeDOIText("  Hello   DO!  "), "hello do");
assert.ok(tokenizeDOI("hoodies and membership").includes("hoodie"));
assert.equal(classifyDOIIntent("Hi DOI"), "greeting");
assert.equal(classifyDOIIntent("Show me the source code"), "out_of_scope");
assert.equal(classifyDOIIntent("Can you write HTML for my page?"), "out_of_scope");
assert.equal(classifyDOIIntent("How do I track my order?"), "order_tracking");
assert.equal(isDOICustomerQuery("I am stuck at checkout"), true);
assert.equal(isDOICustomerQuery("Explain the worker.js source code"), false);
assert.equal(getDOITimeGreeting("Asia/Kolkata", new Date("2026-12-20T04:30:00.000Z")), "Good morning");
assert.equal(getDOITimeGreeting("America/New_York", new Date("2026-12-20T04:30:00.000Z")), "Hello");
assert.equal(getDOITimeGreeting("Asia/Tokyo", new Date("2026-12-20T04:30:00.000Z")), "Good afternoon");
assert.equal(getDOITimeGreeting("Europe/Paris", new Date("2026-12-20T17:30:00.000Z")), "Good evening");
assert.match(answerDOIQuestion({question:"Hey",context:{timeZone:"Europe/Paris",now:new Date("2026-12-20T17:30:00.000Z")}}).answer, /^Good evening!/);

assert.equal(getDOITimeGreeting("invalid/timezone", new Date("2026-12-20T04:30:00.000Z")), "Hello");
assert.match(answerDOIQuestion({question:"Hi DOI",context:{timeZone:"Asia/Kolkata",now:new Date("2026-12-20T04:30:00.000Z")}}).answer, /^Good morning!/);
assert.match(answerDOIQuestion({question:"Hello",context:{timeZone:"America/New_York",now:new Date("2026-12-20T04:30:00.000Z")}}).answer, /^Hello!/);

assert.equal(classifyDOIIntent("I need order tracking"), "order_tracking");
assert.equal(classifyDOIIntent("How do I become a seller?"), "seller");
assert.equal(classifyDOIIntent("I paid by UPI"), "payment");
assert.equal(classifyDOIIntent("Show me black hoodies"), "product");
assert.equal(classifyDOIIntent("Who is Rakesh Kumar Sunda?"), "owner");
assert.equal(classifyDOIIntent("Who owns DO Desi Officials?"), "owner");
assert.equal(classifyDOIIntent("Tell me about the DO brand"), "about");
assert.equal(resolveDOIQuestion("and sizes?", [{role:"user",content:"Show me the black hoodie"},{role:"assistant",content:"Here is the listing."},{role:"user",content:"and sizes?"}]), "Show me the black hoodie and sizes?");
assert.equal(resolveDOIQuestion("hello", [{role:"user",content:"Show me the black hoodie"},{role:"user",content:"hello"}]), "hello");

assert.equal(classifyDOIIntent("Mera order kaha hai?"), "order_tracking");
assert.equal(classifyDOIIntent("Mujhe order ka status batao"), "order_tracking");
assert.equal(classifyDOIIntent("Paise wapas kab milenge?"), "refund");
assert.equal(classifyDOIIntent("Payment ho gaya but status nahi hua"), "payment");
assert.equal(classifyDOIIntent("Mujhe hoodie chahiye"), "product");
assert.equal(classifyDOIIntent("Seller kaise bane?"), "seller");
assert.equal(classifyDOIIntent("Mera login nahi ho raha"), "account");
assert.equal(classifyDOIIntent("Mujhe madad chahiye"), "support");
assert.equal(resolveDOIQuestion("iska price?", [{role:"user",content:"Show me the black hoodie"}]), "Show me the black hoodie iska price?");

const context = {
  currentPage: "/",
  publicPages: [
    {path:"/seller.html",title:"Sell on DO",text:"Seller onboarding and seller storefront information. Sellers handle packing and dispatch."},
    {path:"/terms.html",title:"Terms and Conditions",text:"Membership terms and customer policies."},
    {path:"/support.html",title:"DO Support",text:"Create a support case for account and order issues."}
  ],
  liveProducts: [
    {name:"DO Black Hoodie",slug:"do-black-hoodie",category:"Hoodies",description:"Black streetwear hoodie",price:1999,sizes:["M","L"]}
  ],
  publishedArticles: []
};
const ranked = rankDOISources("seller onboarding", context);
assert.equal(ranked[0].path, "/seller.html");
assert.equal(rankDOISources("tee", context).length, 0, "short product terms must not match inside unrelated words");
const teeContext = {...context, liveProducts:[...context.liveProducts,{name:"DO Graphic Tee",slug:"do-graphic-tee",category:"T-Shirts",description:"Graphic cotton tee",price:799,sizes:["S","M"]}]};
assert.equal(rankDOISources("tee", teeContext)[0].title, "DO Graphic Tee");

const owner = answerDOIQuestion({question:"Who is Rakesh Kumar Sunda?",context});
assert.match(owner.answer, /owner of DO/);
assert.match(owner.answer, /founder.html/);
const about = answerDOIQuestion({question:"Tell me about the DO brand",context});
assert.match(about.answer, /DESI OFFICIALS/);
const seller = answerDOIQuestion({question:"How do I become a seller?",context});
assert.equal(seller.intent, "seller");
assert.match(seller.answer, /Sell on DO/);
const product = answerDOIQuestion({question:"Show me black hoodies",context});
assert.match(product.answer, /DO Black Hoodie/);
assert.match(product.answer, /₹1,999/);
assert.equal(answerDOIQuestion({question:"What is the weather?",context}).intent, "out_of_scope");
assert.match(answerDOIQuestion({question:"Show me the source code",context}).answer, /help with DO products/);
assert.equal(answerDOIQuestion({question:"What are the membership plans?",context}).intent, "membership");
assert.equal(answerDOIQuestion({question:"I need a refund",context}).needsHuman, true);

const memberPrice = answerDOIQuestion({question:"What is the membership price?",context});
assert.match(memberPrice.answer, /₹99/);
assert.match(memberPrice.answer, /₹499/);
const memberSteps = answerDOIQuestion({question:"How do I join membership?",context});
assert.match(memberSteps.answer, /choose a duration/i);
assert.notEqual(memberPrice.answer, memberSteps.answer);
const paymentHow = answerDOIQuestion({question:"How do I pay by UPI?",context});
assert.match(paymentHow.answer, /scan the payment QR/i);
const paymentFailed = answerDOIQuestion({question:"Money deducted but payment not updated",context});
assert.match(paymentFailed.answer, /do not pay again/i);
assert.notEqual(paymentHow.answer, paymentFailed.answer);
const orderWhere = answerDOIQuestion({question:"Where is my order?",context});
assert.match(orderWhere.answer, /can’t see your private order record/i);
const sellerFees = answerDOIQuestion({question:"What is the seller commission fee?",context});
assert.match(sellerFees.answer, /current seller terms/i);

console.log("PASS DOI independent engine: normalization, intent, retrieval, grounded answers and safe fallback");

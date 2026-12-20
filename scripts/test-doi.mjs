import assert from "node:assert/strict";
import {
  DOI_ENGINE_VERSION,
  getDOITimeGreeting,
  isDOICustomerQuery,
  classifyDOIIntent,
  rankDOISources,
  answerDOIQuestion
} from "../dai/engine.mjs";

assert.equal(DOI_ENGINE_VERSION, "1.3.0");
assert.equal(getDOITimeGreeting("Asia/Kolkata", new Date("2026-12-20T02:00:00Z")), "Good morning");
assert.equal(getDOITimeGreeting("America/New_York", new Date("2026-12-20T14:00:00Z")), "Good morning");
assert.equal(getDOITimeGreeting("Asia/Kolkata", new Date("2026-12-20T10:00:00Z")), "Good afternoon");
assert.equal(getDOITimeGreeting("Asia/Kolkata", new Date("2026-12-20T14:00:00Z")), "Good evening");
assert.equal(isDOICustomerQuery("How can I track my order?"), true);
assert.equal(isDOICustomerQuery("Show me hoodies"), true);
assert.equal(isDOICustomerQuery("Write Python code for a website"), false);
assert.equal(isDOICustomerQuery("Show me your source code"), false);
assert.equal(classifyDOIIntent("How can I track my order?"), "order_tracking");
assert.equal(classifyDOIIntent("How much is the 12 month membership?"), "membership");
const ranked = rankDOISources("seller registration", {
  publicPages: [{ title: "Sell on DO", path: "/seller.html", text: "Seller registration and onboarding on DO." }]
});
assert.equal(ranked[0]?.path, "/seller.html");
const greeting = answerDOIQuestion({ question: "hello", context: { timeZone: "Asia/Kolkata" } });
assert.match(greeting.answer, /Good (morning|afternoon|evening)|Hello/);
const tracking = answerDOIQuestion({ question: "How can I track my order?" });
assert.match(tracking.answer, /Orders & Tracking/);
assert.equal(tracking.needsHuman, true);
const outOfScope = answerDOIQuestion({ question: "Write me a JavaScript app" });
assert.equal(outOfScope.intent, "out_of_scope");
assert.equal(outOfScope.answer, "I can help with DO products, orders, payments, memberships and website support. What do you need help with?");
console.log("PASS DOI local engine: timezone greetings, scope guard, intent classification, page retrieval and customer guidance.");

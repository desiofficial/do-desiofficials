/**
 * DOI — Independent website intelligence engine.
 *
 * Deterministic, provider-free language understanding and retrieval.
 * This module has no network, database, secret, or business-action access.
 * It can only reason over public context explicitly supplied by the Worker.
 */

export const DOI_ENGINE_VERSION = "1.5.0";

const STOP_WORDS = new Set([
  "a","an","the","and","or","but","for","to","of","in","on","at","by","with",
  "is","are","was","were","be","been","being","do","does","did","i","me","my",
  "we","our","you","your","it","this","that","these","those","what","which",
  "who","where","when","why","how","can","could","would","should","please",
  "tell","show","find","search","about","from","have","has","had","want","need",
  "any","some","there","here","get","getting","know","much","many","the",
  "में","का","की","के","है","हैं","क्या","कैसे","कहाँ","मुझे","आप","और","एक"
]);

const SYNONYMS = Object.freeze({
  hoodies:"hoodie", tees:"tee", shirts:"shirt", jackets:"jacket",
  joggers:"jogger", trousers:"trouser", pants:"pant", products:"product",
  prices:"price", costs:"cost", sellers:"seller", vendors:"seller",
  delivery:"shipping", courier:"shipping", dispatch:"shipping",
  orders:"order", tracking:"track", payments:"payment", refunds:"refund",
  memberships:"membership", plans:"membership", careers:"career",
  jobs:"career", returns:"return", exchanges:"exchange", founders:"founder", owners:"owner", proprietor:"owner", creators:"founder"
});

function safeText(value, limit = 4000) {
  return String(value ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, limit);
}

export function normalizeDOIText(value) {
  return safeText(value, 3000).toLowerCase().normalize("NFKC")
    .replace(/[’']/g, "'")
    .replace(/[^\p{L}\p{N}\s₹.-]/gu, " ")
    .replace(/\s+/g, " ").trim();
}

export function tokenizeDOI(value) {
  const words = normalizeDOIText(value).match(/[\p{L}\p{N}₹.-]+/gu) || [];
  return words
    .filter(word => word.length > 1 && !STOP_WORDS.has(word))
    .map(word => SYNONYMS[word] || word);
}


export function getDOITimeGreeting(timeZone = "UTC", now = new Date()) {
  let hour = 0;
  const readHour = zone => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hour: "2-digit", hourCycle: "h23"
    }).formatToParts(now);
    return Number(parts.find(part => part.type === "hour")?.value);
  };
  try {
    hour = readHour(typeof timeZone === "string" ? timeZone.slice(0, 80) : "UTC");
    if (!Number.isFinite(hour)) hour = 0;
  } catch {
    hour = readHour("UTC");
  }
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 21) return "Good evening";
  return "Hello";
}

export function isDOICustomerQuery(value) {
  const q = normalizeDOIText(value);
  if (!q) return false;
  // DOI is a customer-facing guide, not a coding, site-admin or content-generation assistant.
  const excluded = /\b(source\s*code|codebase|programming|developer|development|web\s*development|html|css|javascript|typescript|python|sql|api endpoint|backend|frontend|github|repository|repo|git commit|worker\.js|wrangler|database schema|write code|generate code|debug|debugging|fix code|deploy code|website code|page copy|copywriting|rewrite (?:the )?(?:page|website)|clone (?:the )?(?:site|website)|scrape (?:the )?(?:site|website)|admin panel code)\b/i;
  if (excluded.test(q)) return false;
  return /\b(hi|hello|hey|namaste|namaskar|thanks|thank you|bye|goodbye|rakesh|owner|founder|desi officials|what is do|about do|brand|company|platform|marketplace|where can i|how do i|product|shop|hoodie|hoodies|tee|tees|t.?shirt|t.?shirts|jacket|jackets|shirt|shirts|jogger|joggers|trouser|trousers|pant|pants|catalog|catalogue|colour|color|product|order|track|tracking|payment|upi|refund|cancel|return|exchange|delivery|shipping|seller|membership|account|login|profile|address|phone|email|support|help|contact|career|job|theme|size|price|stock|availability|checkout|cart|purchase|buy|website|menu|navigate|how to|where do i|stuck|not working|issue|problem|complaint|policy|terms|privacy|condition|wrong|failed|unable|cannot|cant|missing|late|received|placed|apply|register|join|change|update|forgot|reset|otp|password|mera|meri|mere|mujhe|kaha|kahaan|kaise|kaisa|kitna|kitne|chahiye|dikhao|batao|bataiye|paise|paisa|wapas|kab|abhi|pahucha|pahuncha|dukan|khole|karu|nahi|samasya)\b|नमस्ते|नमस्कार|धन्यवाद|ऑर्डर|पेमेंट|मदद|सहायता|खरीद|कीमत|प्रोडक्ट|डिलीवरी|लॉगिन|सदस्यता|कहाँ|स्थिति|रिफंड|वापस|दुकान/i.test(q);
}

export function classifyDOIIntent(value) {
  const q = normalizeDOIText(value);
  if (!isDOICustomerQuery(q)) return "out_of_scope";
  const has = (...patterns) => patterns.some(pattern => pattern.test(q));
  if (!q) return "empty";
  if (/(^|\s)(hi|hello|hey|namaste|namaskar)(\s|$)/.test(q) || /नमस्ते|नमस्कार|राम राम/.test(q)) return "greeting";
  if (has(/\b(thanks?|thank you|thx)\b/, /धन्यवाद|शुक्रिया/)) return "gratitude";
  if (has(/\b(goodbye|bye|see you)\b/, /अलविदा/)) return "goodbye";
  if (has(/\b(track|tracking|order status|my order|where is my order)\b/, /ऑर्डर.*(कहाँ|स्थिति|ट्रैक)/, /\b(order|parcel|package).*(kaha|kahaan|kab|status|track|pahucha|pahuncha)\b/, /\b(mera|mere)\s+(order|parcel)\b/)) return "order_tracking";
  if (has(/\b(cancel|cancellation)\b/, /रद्द|कैंसिल/, /\b(order|parcel).*(cancel|cancell? kar)\b/, /\bcancel karna\b/)) return "cancellation";
  if (has(/\b(refund|money back)\b/, /रिफंड|पैसे वापस/, /\b(paise|paisa)\s+wapas\b/, /\bmoney return\b/)) return "refund";
  if (has(/\b(return|exchange|replace|damaged|wrong item)\b/, /वापसी|बदलना/)) return "returns";
  if (has(/\b(upi|utr|payment|paid|pay|qr|transaction)\b/, /पेमेंट|भुगतान|यूपीआई/, /\b(payment|paisa|paise).*(ho gaya|nahi hua|pending|kat gaya)\b/, /\bpaise? (deduct|cut)\b/)) return "payment";
  if (has(/\b(shipping|delivery|courier|dispatch|shipment)\b/, /शिपिंग|डिलीवरी|कूरियर/, /\b(delivery|parcel).*(kab|late|nahi aaya|nahi aayi)\b/)) return "shipping";
  if (has(/\b(membership|member plan|join the do|subscription)\b/, /सदस्यता|मेंबरशिप/, /\b(member|membership) kaise\b/)) return "membership";
  if (has(/\b(seller|sell on do|become a seller|vendor|storefront)\b/, /सेलर|दुकान खोल|स्टोर खोल/, /\b(seller|sell) kaise\b/, /\bdukan (kaise|khole)\b/)) return "seller";
  if (has(/\b(product|products|hoodies?|tees?|t.?shirts?|jackets?|shirts?|joggers?|trousers?|pants?|catalog|catalogue|stock|prices?|sizes?|colours?|colors?)\b/, /प्रोडक्ट|कपड़े|कीमत|साइज़/, /\b(hoodie|product|kapde?) (chahiye|dikhao)\b/, /\b(price|size) (batao|bataiye)\b/)) return "product";
  if (has(/\b(account|login|log in|sign in|sign up|profile|google sign)\b/, /लॉगिन|अकाउंट/, /\b(login|otp|account).*(nahi|problem|issue)\b/)) return "account";
  if (has(/\b(theme|layout|style|palette|colour theme|color theme)\b/)) return "themes";
  if (has(/\b(career|job|vacancy|work with do|collaborate)\b/)) return "careers";
  if (has(/\b(unique do|one.of.one|unique collection)\b/)) return "unique_do";
  if (has(/\b(contact|support|help|complaint|issue)\b/, /संपर्क|मदद|शिकायत/, /\b(meri|mujhe).*(madad|problem|samasya)\b/)) return "support";
  if (has(/rakesh( kumar)? sunda|rakesh sunda|owner.*(do|desi officials)|(do|desi officials).*owner|owns?.*(do|desi officials)|(do|desi officials).*owns?|ownership.*(do|desi officials)|founder.*(do|desi officials)|(do|desi officials).*founder/i)) return "owner";
  if (has(/\b(policy|policies|terms|conditions|privacy|rules)\b/, /नियम|शर्तें/)) return "policies";
  if (has(/\b(what is do|about do|desi officials|who are you|brand|company|platform|marketplace)\b/, /डीओ क्या है|डो क्या है/)) return "about";
  if (has(/\b(navigate|menu|where can i|where do i|how do i find|open page)\b/)) return "navigation";
  return "unknown";
}

function documentSet(context = {}) {
  const docs = [];
  for (const page of Array.isArray(context.publicPages) ? context.publicPages : []) {
    docs.push({
      type: "page",
      title: safeText(page.title || page.path || "DO website page", 160),
      path: safeText(page.path || "/", 240),
      text: safeText(page.text, 5000)
    });
  }
  for (const article of Array.isArray(context.publishedArticles) ? context.publishedArticles : []) {
    docs.push({
      type: "article",
      title: safeText(article.title || "DO article", 160),
      path: article.slug ? "/articles/" + encodeURIComponent(String(article.slug).slice(0,100)) : "/",
      text: safeText(article.content, 3000)
    });
  }
  for (const product of Array.isArray(context.liveProducts) ? context.liveProducts : []) {
    const slug = String(product.slug || "").slice(0,100);
    docs.push({
      type: "product",
      title: safeText(product.name || "DO product", 160),
      path: slug ? "/products/" + encodeURIComponent(slug) : "/shop",
      text: safeText([
        product.name, product.category, product.description, product.seller,
        Array.isArray(product.sizes) ? product.sizes.join(" ") : "", product.price
      ].join(" "), 1200),
      product
    });
  }
  return docs;
}

export function rankDOISources(question, context = {}, limit = 5) {
  const query = normalizeDOIText(question);
  const terms = [...new Set(tokenizeDOI(query))];
  if (!terms.length) return [];
  const docs = documentSet(context);
  const ranked = docs.map(doc => {
    // Match whole normalized tokens, not arbitrary substrings (e.g. "tee" in "streetwear").
    const titleTerms = new Set(tokenizeDOI(doc.title));
    const pathTerms = new Set(tokenizeDOI(doc.path.replace(/[\\/_-]+/g, " ")));
    const bodyTerms = new Set(tokenizeDOI(doc.text));
    let score = 0;
    let matched = 0;
    for (const term of terms) {
      let weight = 0;
      if (titleTerms.has(term)) weight += 5;
      if (pathTerms.has(term)) weight += 4;
      if (bodyTerms.has(term)) weight += 1;
      if (weight) matched++;
      score += weight;
    }
    const coverage = matched / terms.length;
    score = score * (0.65 + coverage * 0.7);
    return { ...doc, score: Number(score.toFixed(2)), coverage };
  }).filter(doc => doc.score > 0)
    .sort((a,b) => b.score - a.score || a.title.localeCompare(b.title));
  return ranked.slice(0, Math.max(1, Math.min(10, Number(limit) || 5)));
}

function sourceLink(doc) {
  if (doc.type === "product") return "https://desiofficials.com" + doc.path;
  if (doc.type === "article") return "https://desiofficials.com" + doc.path;
  return "https://desiofficials.com" + (doc.path.startsWith("/") ? doc.path : "/" + doc.path);
}

function makeAnswer(intent, context, ranked, question = "") {
  const q = normalizeDOIText(question);
  const asksHow = /\b(how|kaise|kaisa|steps|process|join|apply)\b/.test(q);
  const asksPrice = /\b(price|cost|fee|charge|kitna|kitne|₹|rs|commission)\b/.test(q);
  const paymentFailed = /\b(failed|pending|not updated|not showing|nahi hua|nahi dikha|deducted|deduct|kat gaya)\b/.test(q);
  const paymentHow = /\b(how|kaise|pay|payment method|upi|qr)\b/.test(q) && !paymentFailed;
  const asksStatus = /\b(status|where|location|kaha|kahaan|pahucha|pahuncha|track)\b/.test(q);
  const pages = ranked.filter(item => item.type === "page" || item.type === "article");
  const products = ranked.filter(item => item.type === "product");
  const sources = ranked.slice(0,4).map(item => ({
    title: item.title,
    url: sourceLink(item),
    type: item.type
  }));

  if (intent === "out_of_scope") return {
    answer: "I can help with DO products, orders, payments, memberships and website support. What do you need help with?",
    sources: [{title:"DO Support",url:"https://desiofficials.com/support.html",type:"page"}],
    confidence: 1, needsHuman: false
  };
  if (intent === "greeting") {
    const timeGreeting = getDOITimeGreeting(context.timeZone || "UTC", context.now instanceof Date ? context.now : new Date());
    const nightNote = timeGreeting === "Hello" ? " I hope you're having a peaceful night." : "";
    return {
      answer: timeGreeting + "! I’m DOI, your DO assistant. Need help with a product, order, payment or membership?",
      sources: [], confidence: 1, needsHuman: false
    };
  }
  if (intent === "gratitude") return {
    answer: "You’re welcome! Anything else I can help with?",
    sources: [], confidence: 1, needsHuman: false
  };
  if (intent === "goodbye") return {
    answer: "Thanks for visiting DO — DESI OFFICIALS. You can open DOI again whenever you need help with the website.",
    sources: [], confidence: 1, needsHuman: false
  };
  if (intent === "owner") return {
    answer: "Rakesh Kumar Sunda is the owner of DO — DESI OFFICIALS. Read the [owner profile](https://desiofficials.com/founder.html).",
    sources: [{title:"Rakesh Kumar Sunda — Owner of DESI OFFICIALS",url:"https://desiofficials.com/founder.html",type:"page"},{title:"DO — DESI OFFICIALS",url:"https://desiofficials.com/",type:"page"}],
    confidence: 1, needsHuman: false
  };
  if (intent === "about") return {
    answer: "DO means DESI OFFICIALS — an independent fashion and lifestyle brand from Jaipur. Explore the [DO website](https://desiofficials.com/).",
    sources: [{title:"DO — DESI OFFICIALS",url:"https://desiofficials.com/",type:"page"},{title:"Owner profile",url:"https://desiofficials.com/founder.html",type:"page"}],
    confidence: 0.98, needsHuman: false
  };
  if (intent === "membership") return {
    answer: asksHow
      ? "Open **Membership Plans**, choose a duration (1, 6 or 12 months), then complete the UPI payment steps shown. Your membership activates after confirmation."
      : "Membership costs ₹99 for 1 month, ₹499 for 6 months, or ₹999 for 12 months. Open **Membership Plans** to compare and join.",
    sources: [{title:"Membership Plans",url:"https://desiofficials.com/#/account/membership",type:"navigation"}],
    confidence: 0.94, needsHuman: false
  };
  if (intent === "seller") return {
    answer: asksPrice
      ? "Seller charges and commission follow the current seller terms shown during onboarding. Open **Sell on DO** to review the applicable terms."
      : "Open **Sell on DO**, complete the seller registration and submit the requested brand details. Sellers manage their own packing and dispatch.",
    sources: [{title:"Sell on DO",url:"https://desiofficials.com/seller.html",type:"page"}],
    confidence: 0.9, needsHuman: false
  };
  if (intent === "shipping") return {
    answer: asksStatus
      ? "Open **Profile → Orders & Tracking** and select the order to view its latest tracking update. If no tracking appears, contact DO support with the order reference."
      : "The seller handles packing and dispatch. After dispatch, check **Profile → Orders & Tracking** for tracking details.",
    sources: [{title:"DO Support",url:"https://desiofficials.com/support.html",type:"page"}],
    confidence: 0.9, needsHuman: false
  };
  if (intent === "payment") return {
    answer: paymentFailed
      ? "If money was debited but the order has not updated, do not pay again. Keep your UTR/transaction reference and contact DO support for verification."
      : paymentHow
        ? "At checkout, choose UPI and scan the payment QR or follow the UPI instructions displayed. Submit the requested payment reference only after completing payment."
        : "Check the payment status on your order. If it remains unclear, contact DO support with the order reference. Never share your UPI PIN or OTP.",
    sources: [{title:"DO Support",url:"https://desiofficials.com/support.html",type:"page"}],
    confidence: 0.9, needsHuman: paymentFailed
  };
  if (intent === "order_tracking" || intent === "cancellation" || intent === "refund" || intent === "returns") return {
    answer: intent === "order_tracking"
      ? "I can’t see your private order record in this chat. Sign in and open **Profile → Orders & Tracking** to view its status. If it is missing, contact DO support."
      : intent === "cancellation"
        ? "Open **Profile → Orders & Tracking**, select the order and check whether **Cancel** is available. If not, send a support request with the order reference. It is not cancelled until DO confirms it."
        : intent === "refund"
          ? "Refund timing depends on payment verification and order review. Check **Profile → Orders & Tracking**; if no update appears, contact support with the order reference."
          : "Check the return terms on the product/order page, then contact DO support with the order reference.",
    sources: [{title:"DO Support",url:"https://desiofficials.com/support.html",type:"page"}],
    confidence: 0.92, needsHuman: true
  };
  if (intent === "account") return {
    answer: /\b(login|log in|sign in|otp|password|nahi|not working|problem|issue)\b/.test(q)
      ? "Try the same sign-in method you used when creating your DO account. Check the details and never share your password or OTP. If it still fails, contact DO support."
      : "Open **Profile** to view and manage your DO ID and account details.",
    sources: [{title:"DO Support",url:"https://desiofficials.com/support.html",type:"page"}],
    confidence: 0.88, needsHuman: false
  };
  if (intent === "themes") return {
    answer: "Use the palette icon in the top navigation to explore the available DO colour themes and storefront layouts. These settings change the website’s appearance, not product availability.",
    sources: [], confidence: 0.9, needsHuman: false
  };
  if (intent === "careers") return {
    answer: "Open Careers from the main website menu and complete the application form. The DO team can review the details you submit.",
    sources: [], confidence: 0.88, needsHuman: false
  };
  if (intent === "unique_do") return {
    answer: "Unique DO is the special one-of-one collection experience. Open Unique DO from the main menu and review each listing for its current details and availability.",
    sources: [], confidence: 0.88, needsHuman: false
  };
  if (intent === "support") return {
    answer: "You can contact the DO team through the support page. Choose the closest topic, describe the issue and include an order reference only when relevant. Never share passwords, OTPs or UPI PINs.",
    sources: [{title:"DO Support",url:"https://desiofficials.com/support.html",type:"page"}],
    confidence: 0.95, needsHuman: false
  };
  if (intent === "policies" && pages.length) {
    const selected = pages.slice(0,2);
    return {
      answer: "Relevant DO information: " + selected.map(doc => safeText(doc.text, 240) + " [Open page](" + sourceLink(doc) + ")").join(""),
      sources, confidence: Math.min(0.95, 0.55 + selected[0].coverage * 0.4), needsHuman: false
    };
  }
  if (intent === "product" && products.length) {
    return {
      answer: "I found these matching live DO catalogue listings:\n" + products.slice(0,5).map(doc => {
        const p = doc.product || {};
        const price = Number(p.price || 0);
        const sizes = Array.isArray(p.sizes) && p.sizes.length ? " · Sizes: " + p.sizes.join(", ") : "";
        return "• " + doc.title + (price > 0 ? " — ₹" + price.toLocaleString("en-IN") : "") + sizes + "\n" + sourceLink(doc);
      }).join("\n") + "\nOpen a listing to confirm its current details and availability.",
      sources, confidence: Math.min(0.98, 0.6 + products[0].coverage * 0.38), needsHuman: false
    };
  }
  if (pages.length) {
    const selected = pages.slice(0,2);
    const confidence = Math.min(0.9, 0.45 + selected[0].coverage * 0.4);
    if (confidence >= 0.58) return {
      answer: "On the DO website: " + selected.map(doc => safeText(doc.text, 260) + " [Open page](" + sourceLink(doc) + ")").join(""),
      sources, confidence, needsHuman: false
    };
  }
  return {
    answer: null, sources: [], confidence: 0, needsHuman: true
  };
}

export function resolveDOIQuestion(question, messages = []) {
  const latest = safeText(question, 1200);
  const words = tokenizeDOI(latest);
  const intent = classifyDOIIntent(latest);
  if (["greeting","gratitude","goodbye"].includes(intent)) return latest;
  const isFollowUp = words.length <= 3 ||
    /^(and|also|what about|how about|this|that|it|same|और|इसका|उसका)\b/i.test(normalizeDOIText(latest));
  if (!isFollowUp || !Array.isArray(messages)) return latest;
  const previous = [...messages].reverse().find(item =>
    item && item.role === "user" && typeof item.content === "string" &&
    safeText(item.content, 1200) !== latest
  );
  if (!previous) return latest;
  return (safeText(previous.content, 700) + " " + latest).slice(0, 1400);
}

export function answerDOIQuestion({ question, context = {}, messages = [] } = {}) {
  const cleanQuestion = resolveDOIQuestion(question, messages);
  const intent = classifyDOIIntent(cleanQuestion);
  const ranked = rankDOISources(cleanQuestion, context, 8);
  const result = makeAnswer(intent, context, ranked, cleanQuestion);
  return {
    engine: DOI_ENGINE_VERSION,
    intent,
    answer: result.answer,
    sources: result.sources,
    confidence: result.confidence,
    needsHuman: result.needsHuman,
    currentPage: safeText(context.currentPage || "/", 240),
    conversationMessagesUsed: Array.isArray(messages) ? Math.min(messages.length, 10) : 0
  };
}

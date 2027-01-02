import { answerDOIQuestion, resolveDOIQuestion, isDOICustomerQuery } from "./dai/engine.mjs";

function getRedirectUri(request) {
  return new URL("/auth/google/callback", request.url).toString();
}

const SESSION_COOKIE = "do_session";
const STATE_COOKIE = "do_oauth_state";
const SESSION_DURATION = 7 * 24 * 60 * 60;

/* Paid membership tiers (UPI, admin-approved). */
const MEMBERSHIP_PLANS = {
  // "Join The DO": one-time ₹49, lifetime DO membership (no expiry).
  infinite: { label: "Join The DO", price: 49, lifetime: true },
  m1:  { label: "1 Month",   price: 99,  days: 30 },
  m6:  { label: "6 Months",  price: 499, days: 183 },
  m12: { label: "12 Months", price: 999, days: 365 }
};
const DAY_MS = 86400000;

/* Payment destination is supplied only through the Cloudflare UPI_ID secret.
   Never commit a personal UPI address or payment identifier to source control. */
function doUpiId(env) { return String(env.UPI_ID || "").trim(); }

/* Sell on DO: sellers need an active DO Seller plan to list and to keep listings visible. */
const SELLER_PLANS = {
  seller_m1: { label: "DO Seller · 1 month", price: 999, days: 30, seller: true }
};

/* Terms & Conditions. Bump the version whenever /terms.html changes materially;
   members and sellers accept the current version before paying or opening a shop. */
const TERMS_VERSION = "2026-12-01";
function termsAccepted(body) { return body && (body.accept_terms === true || body.accept_terms === "true" || body.accept_terms === "on"); }
const TERMS_REQUIRED_ERROR = "Please read and accept the DO Terms & Conditions to continue.";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

/* =========================================
   GENERAL HELPERS
========================================= */

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...JSON_HEADERS,
      ...extraHeaders
    }
  });
}

function base64url(data) {
  const bytes = data instanceof Uint8Array
    ? data
    : new Uint8Array(data);

  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeBase64url(value) {
  const normalized = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const padded = normalized.padEnd(
    Math.ceil(normalized.length / 4) * 4,
    "="
  );

  return Uint8Array.from(
    atob(padded),
    char => char.charCodeAt(0)
  );
}

function randomString(length = 32) {
  return base64url(
    crypto.getRandomValues(new Uint8Array(length))
  );
}

function getCookie(request, name) {
  const header = request.headers.get("Cookie") || "";

  for (const item of header.split(";")) {
    const separator = item.indexOf("=");

    if (separator === -1) continue;

    if (item.slice(0, separator).trim() === name) {
      return item.slice(separator + 1).trim();
    }
  }

  return null;
}

function cookie(name, value, maxAge) {
  return `${name}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

function clearCookie(name) {
  return `${name}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

function isAdmin(email, env) {
  const configured = String(env?.ADMIN_EMAILS || "").split(",")
    .map(value => value.trim().toLowerCase()).filter(Boolean);
  return configured.includes(String(email || "").trim().toLowerCase());
}

function isValidId(value) {
  return typeof value === "string" &&
    /^[a-zA-Z0-9_-]{1,100}$/.test(value);
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100);
}

function errorMessage(error) {
  return error?.message || "Something went wrong.";
}

function checkOrigin(request) {
  const origin = request.headers.get("Origin");

  if (!origin) return false;

  try {
    return new URL(origin).origin ===
      new URL(request.url).origin;
  } catch {
    return false;
  }
}

async function readJSON(request) {
  const contentType =
    request.headers.get("Content-Type") || "";

  if (!contentType.includes("application/json")) {
    throw new Error("Content-Type must be application/json.");
  }

  const length = Number(
    request.headers.get("Content-Length") || 0
  );

  if (length > 20000) {
    throw new Error("Request is too large.");
  }

  const text = await request.text();

  if (text.length > 20000) {
    throw new Error("Request is too large.");
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON request body.");
  }
}

function databaseError(error) {
  const message = errorMessage(error);

  if (
    message.includes("UNIQUE constraint failed") ||
    message.includes("PRIMARY KEY")
  ) {
    return json({
      error: "This record already exists."
    }, 409);
  }

  console.error("Database operation failed:", error);

  return json({
    error: "Database operation failed."
  }, 500);
}

/* =========================================
   SESSION MANAGEMENT
========================================= */

async function getSigningKey(env) {
  if (
    !env.SESSION_SECRET ||
    env.SESSION_SECRET.length < 32
  ) {
    throw new Error("Session configuration unavailable.");
  }

  return crypto.subtle.importKey(
    "raw",
    encoder.encode(env.SESSION_SECRET),
    {
      name: "HMAC",
      hash: "SHA-256"
    },
    false,
    ["sign", "verify"]
  );
}

async function createSession(user, env) {
  const payload = {
    email: user.email,
    name: user.name || "",
    picture: user.picture || "",
    customerId: user.customerId,
    role: env.ADMIN_EMAILS && isAdmin(user.email, env) ? "admin" : "customer",
    exp: Math.floor(Date.now() / 1000) + SESSION_DURATION
  };

  const encoded = base64url(
    encoder.encode(JSON.stringify(payload))
  );

  const key = await getSigningKey(env);

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(encoded)
  );

  return `${encoded}.${base64url(signature)}`;
}

async function verifySession(token, env) {
  if (!token) return null;

  try {
    const parts = token.split(".");

    if (parts.length !== 2) return null;

    const [payload, signature] = parts;
    const key = await getSigningKey(env);

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64url(signature),
      encoder.encode(payload)
    );

    if (!valid) return null;

    const user = JSON.parse(
      decoder.decode(decodeBase64url(payload))
    );

    if (
      !user.exp ||
      user.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return user;

  } catch {
    return null;
  }
}

async function getCurrentUser(request, env) {
  return verifySession(
    getCookie(request, SESSION_COOKIE),
    env
  );
}

async function requireCustomer(request, env) {
  const user = await getCurrentUser(request, env);

  if (!user || !user.customerId) {
    return {
      error: json({
        authenticated: false,
        error: "Please sign in to continue."
      }, 401)
    };
  }

  return { user };
}

async function requireAdmin(request, env) {
  if (!String(env.ADMIN_EMAILS || "").trim()) {
    return { error: json({ error: "ADMIN_EMAILS secret is not configured. Administrator access is disabled until it is set." }, 503) };
  }
  const user = await getCurrentUser(request, env);
  if (!user || !isAdmin(user.email, env)) {
    return { error: json({ error: "Administrator access required." }, 403) };
  }
  return { user };
}

/* =========================================
   CUSTOMER DATABASE
========================================= */

/* Customer activity counters: aggregate totals only; no IP, device fingerprint, or page history. */
let customerMetricsReady = null;
async function ensureCustomerMetricsSchema(env) {
  if (!env.DB) return;
  if (!customerMetricsReady) {
    customerMetricsReady = (async () => {
      const info = await env.DB.prepare("PRAGMA table_info(customers)").all();
      const columns = new Set((info.results || []).map(column => column.name));
      for (const [name, definition] of [
        ["login_count", "INTEGER NOT NULL DEFAULT 0"],
        ["visit_count", "INTEGER NOT NULL DEFAULT 0"],
        ["last_visit_at", "TEXT"]
      ]) {
        if (columns.has(name)) continue;
        try {
          await env.DB.prepare(`ALTER TABLE customers ADD COLUMN ${name} ${definition}`).run();
        } catch (error) {
          if (!String(error.message || "").toLowerCase().includes("duplicate column")) throw error;
        }
      }
    })().catch(error => { customerMetricsReady = null; throw error; });
  }
  return customerMetricsReady;
}

async function saveGoogleCustomer(env, googleUser) {
  await ensureCustomerMetricsSchema(env);
  const email = String(
    googleUser.email || ""
  ).toLowerCase();

  const collectorId = String(
    googleUser.sub || ""
  );

  const fullName = String(
    googleUser.name || ""
  );

  const profilePhoto = String(
    googleUser.picture || ""
  );

  if (!email || !collectorId) {
    throw new Error("Google customer information is incomplete.");
  }

  const existing = await env.DB.prepare(`
    SELECT
      id,
      collector_id,
      full_name,
      email,
      phone,
      email_verified,
      account_status,
      created_at,
      member_id,
      profile_photo_url
    FROM customers
    WHERE collector_id = ?
       OR email = ?
    LIMIT 1
  `).bind(
    collectorId,
    email
  ).first();

  if (existing) {
    await env.DB.prepare(`
      UPDATE customers
      SET
        collector_id = ?,
        full_name = ?,
        email = ?,
        email_verified = 1,
        profile_photo_url = ?,
        last_login_at = CURRENT_TIMESTAMP,
        login_count = COALESCE(login_count, 0) + 1
      WHERE id = ?
    `).bind(
      collectorId,
      fullName,
      email,
      profilePhoto,
      existing.id
    ).run();

    return {
      id: existing.id,
      fullName,
      email,
      phone: existing.phone || "",
      accountStatus: existing.account_status || "active",
      memberId: existing.member_id || await assignMemberId(env, existing.id),
      profilePhoto
    };
  }

  const customerId = randomString(18);

  await env.DB.prepare(`
    INSERT INTO customers (
      id,
      collector_id,
      full_name,
      email,
      email_verified,
      account_status,
      created_at,
      profile_photo_url,
      last_login_at,
      login_count
    )
    VALUES (
      ?, ?, ?, ?, 1, 'active',
      CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, 1
    )
  `).bind(
    customerId,
    collectorId,
    fullName,
    email,
    profilePhoto
  ).run();

  const newMemberId = await assignMemberId(env, customerId);

  return {
    id: customerId,
    fullName,
    email,
    phone: "",
    accountStatus: "active",
    memberId: newMemberId,
    profilePhoto
  };
}

/* =========================================
   GOOGLE LOGIN
========================================= */

async function googleLogin(request, env) {
  if (!env.GOOGLE_CLIENT_ID) {
    return new Response(
      "Google login configuration is unavailable.",
      { status: 500 }
    );
  }

  const state = randomString();

  const requestedMode =
    new URL(request.url).searchParams.get("mode");

  const mode = ["admin", "seller"].includes(requestedMode)
    ? requestedMode
    : "customer";

  const googleURL = new URL(
    "https://accounts.google.com/o/oauth2/v2/auth"
  );

  googleURL.searchParams.set(
    "client_id",
    env.GOOGLE_CLIENT_ID
  );

  googleURL.searchParams.set(
    "redirect_uri",
    getRedirectUri(request)
  );

  googleURL.searchParams.set("response_type", "code");
  googleURL.searchParams.set("scope", "openid email profile");
  googleURL.searchParams.set("state", state);
  googleURL.searchParams.set("prompt", "select_account");

  return new Response(null, {
    status: 302,
    headers: {
      "Location": googleURL.toString(),
      "Set-Cookie": cookie(
        STATE_COOKIE,
        `${state}.${mode}`,
        600
      )
    }
  });
}

async function googleCallback(request, env) {
  const url = new URL(request.url);

  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");

  const savedState = getCookie(
    request,
    STATE_COOKIE
  );

  const stateParts = savedState
    ? savedState.split(".")
    : [];

  const savedRandomState = stateParts[0];
  const loginMode = stateParts[1];

  if (
    !code ||
    !returnedState ||
    !savedRandomState ||
    returnedState !== savedRandomState ||
    !["customer", "admin", "seller"].includes(loginMode)
  ) {
    return new Response(
      "Invalid login request. Please try again.",
      { status: 400 }
    );
  }

  if (
    !env.GOOGLE_CLIENT_ID ||
    !env.GOOGLE_CLIENT_SECRET
  ) {
    return new Response(
      "Google login configuration is incomplete.",
      { status: 500 }
    );
  }

  try {
    const tokenResponse = await fetch(
      "https://oauth2.googleapis.com/token",
      {
        method: "POST",
        headers: {
          "Content-Type":
            "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: getRedirectUri(request),
          grant_type: "authorization_code"
        })
      }
    );

    if (!tokenResponse.ok) {
      console.error(
        "Google token exchange failed:",
        await tokenResponse.text()
      );

      return new Response(
        "Google login failed. Please try again.",
        { status: 401 }
      );
    }

    const tokens = await tokenResponse.json();

    if (!tokens.id_token) {
      return new Response(
        "Google did not return a valid identity token.",
        { status: 401 }
      );
    }

    const verifyURL = new URL(
      "https://oauth2.googleapis.com/tokeninfo"
    );

    verifyURL.searchParams.set(
      "id_token",
      tokens.id_token
    );

    const verificationResponse = await fetch(verifyURL);

    if (!verificationResponse.ok) {
      return new Response(
        "Google identity verification failed.",
        { status: 401 }
      );
    }

    const googleUser =
      await verificationResponse.json();

    const validIssuer = [
      "accounts.google.com",
      "https://accounts.google.com"
    ].includes(googleUser.iss);

    const validAudience =
      googleUser.aud === env.GOOGLE_CLIENT_ID;

    const validExpiry =
      Number(googleUser.exp) >
      Math.floor(Date.now() / 1000);

    const verifiedEmail =
      googleUser.email_verified === true ||
      googleUser.email_verified === "true";

    if (
      !validIssuer ||
      !validAudience ||
      !validExpiry ||
      !verifiedEmail ||
      !googleUser.email ||
      !googleUser.sub
    ) {
      return new Response(
        "Google account verification failed.",
        { status: 401 }
      );
    }

    const email = googleUser.email.toLowerCase();

    if (loginMode === "admin" && !String(env.ADMIN_EMAILS || "").trim()) {
      return new Response("ADMIN_EMAILS secret is not configured. Administrator access is disabled until it is set.", { status: 503 });
    }
    if (loginMode === "admin" && !isAdmin(email, env)) {
      return new Response("Access denied. This account is not an authorized DO administrator.", { status: 403 });
    }

    const customer = await saveGoogleCustomer(
      env,
      googleUser
    );

    const session = await createSession({
      email,
      name: customer.fullName,
      picture: customer.profilePhoto,
      customerId: customer.id
    }, env);

    const headers = new Headers();

    headers.set(
      "Location",
      loginMode === "admin"
        ? "/admin/"
        : loginMode === "seller"
          ? "/seller.html"
          : "/#account"
    );

    headers.append(
      "Set-Cookie",
      cookie(
        SESSION_COOKIE,
        session,
        SESSION_DURATION
      )
    );

    headers.append(
      "Set-Cookie",
      clearCookie(STATE_COOKIE)
    );

    return new Response(null, {
      status: 302,
      headers
    });

  } catch (error) {
    console.error("Google callback error:", error);

    return new Response(
      "Login could not be completed. Please try again.",
      { status: 500 }
    );
  }
}

/* =========================================
   DO MEMBERSHIP SYSTEM
========================================= */

function generateDOMemberID() {
  const bytes = crypto.getRandomValues(
    new Uint8Array(5)
  );

  const randomPart = Array.from(bytes)
    .map(b => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

  return `DO${new Date().getFullYear()}-${randomPart}`;
}

async function getDOMembership(request, env) {
  const auth = await requireCustomer(request, env);

  if (auth.error) return auth.error;

  const customerId = auth.user.customerId;

  const result = await env.DB.prepare(`
    SELECT
      c.id,
      c.full_name,
      c.email,
      c.phone,
      c.member_id,
      c.profile_photo_url,
      c.account_status,
      c.created_at,
      m.id AS membership_id,
      m.membership_level,
      m.membership_status,
      m.joined_at,
      m.expires_at
    FROM customers c
    LEFT JOIN memberships m
      ON m.customer_id = c.id
      AND m.membership_status = 'ACTIVE'
    WHERE c.id = ?
    LIMIT 1
  `).bind(customerId).first();

  if (!result) {
    return json({
      success: false,
      error: "Customer account not found."
    }, 404);
  }

  const pending = await env.DB.prepare(`
    SELECT COUNT(*) AS total
    FROM membership_payments
    WHERE customer_id = ?
      AND status = 'pending'
  `).bind(customerId).first();

  return json({
    success: true,

    customer: {
      id: result.id,
      name: result.full_name,
      email: result.email,
      phone: result.phone,
      member_id: result.member_id,
      profile_photo: result.profile_photo_url,
      account_status: result.account_status,
      created_at: result.created_at
    },

    membership: result.membership_id ? {
      id: result.membership_id,
      level: result.membership_level,
      status: result.membership_status,
      joined_at: result.joined_at,
      expires_at: result.expires_at,
      lifetime: result.membership_level === "infinite",
      active_paid: !!(
        result.membership_level === "infinite" ||
        (result.expires_at &&
        new Date(result.expires_at).getTime() > Date.now())
      )
    } : null,

    pending_payments: Number(pending?.total || 0)
  });
}

async function joinDO(request, env) {
  const auth = await requireCustomer(request, env);

  if (auth.error) return auth.error;

  const joinBody = await readJSON(request).catch(() => ({}));
  if (!termsAccepted(joinBody)) {
    return json({ success: false, error: TERMS_REQUIRED_ERROR }, 400);
  }
  await termsAcceptanceStatement(env, request, auth.user.customerId, "join").run();

  const customerId = auth.user.customerId;

  const account = await env.DB.prepare(`
    SELECT
      id,
      member_id,
      account_status
    FROM customers
    WHERE id = ?
    LIMIT 1
  `).bind(customerId).first();

  if (!account) {
    return json({
      success: false,
      error: "Customer account not found."
    }, 404);
  }

  if (
    account.account_status &&
    account.account_status.toLowerCase() !== "active"
  ) {
    return json({
      success: false,
      error: "Your account is not active."
    }, 403);
  }

  /*
    Generate permanent Member ID.
    The customers.member_id column has a unique index.
  */

  let memberId = account.member_id || await assignMemberId(env, customerId);

  if (!memberId) {
    return json({
      success: false,
      error: "Member ID generation failed. Please try again."
    }, 500);
  }

  /*
    Check for an existing active membership.
  */

  let membership = await env.DB.prepare(`
    SELECT *
    FROM memberships
    WHERE customer_id = ?
      AND membership_status = 'ACTIVE'
    LIMIT 1
  `).bind(customerId).first();

  if (!membership) {
    try {
      await env.DB.prepare(`
        INSERT INTO memberships (
          id,
          customer_id,
          membership_level,
          membership_status,
          joined_at,
          created_at,
          updated_at
        )
        VALUES (
          ?,
          ?,
          'BASIC',
          'ACTIVE',
          CURRENT_TIMESTAMP,
          CURRENT_TIMESTAMP,
          CURRENT_TIMESTAMP
        )
      `).bind(
        crypto.randomUUID(),
        customerId
      ).run();

    } catch (error) {
      /*
        A concurrent request may have already
        created the active membership.
      */

      if (
        !String(error.message || "").includes("UNIQUE")
      ) {
        throw error;
      }
    }

    membership = await env.DB.prepare(`
      SELECT *
      FROM memberships
      WHERE customer_id = ?
        AND membership_status = 'ACTIVE'
      LIMIT 1
    `).bind(customerId).first();
  }

  if (!membership) {
    return json({
      success: false,
      error: "Membership could not be created."
    }, 500);
  }

  return json({
    success: true,
    message: "Welcome to Desi Officials!",

    member: {
      member_id: memberId,
      membership_level: membership.membership_level,
      membership_status: membership.membership_status,
      joined_at: membership.joined_at,
      expires_at: membership.expires_at
    }
  }, 201);
}

/* =========================================
   DO MEMBERSHIP PAYMENTS (UPI, admin-approved)
   Plans: ₹99 / 1 month, ₹499 / 6 months, ₹999 / 12 months
========================================= */

function getOrderHoldMinutes(env) {
  const configured = Number(env.ORDER_HOLD_MINUTES);
  return Number.isInteger(configured) && configured >= 15 && configured <= 10080
    ? configured
    : 120;
}

function getCheckoutConfig(env) {
  return json({
    turnstile_site_key: env.TURNSTILE_SECRET ? (env.TURNSTILE_SITE_KEY || "") : "",
    upi_ready: true,
    payment_link: "https://razorpay.me/@dodesiofficials",
    payment_qr: "/img/do-upi-qr.webp",
    order_hold_minutes: getOrderHoldMinutes(env)
  });
}
// Manual UPI adapter boundary. A future gateway can replace this adapter
// and the shared reference-registration helper without changing order state logic.
function getManualUPIPaymentDetails(env, amount = 0, note = "") {
  return {
    method: "manual_upi",
    id: doUpiId(env),
    name: String(env.UPI_PAYEE_NAME || env.PAYEE_NAME || "DO DESI OFFICIALS"),
    amount: Number(amount || 0),
    note: String(note || "")
  };
}

function paymentReferenceInsertStatement(env, utr, source, recordId, submittedAt = new Date().toISOString()) {
  return env.DB.prepare(`
    INSERT INTO payment_references (utr, source, record_id, submitted_at)
    VALUES (?, ?, ?, ?)
  `).bind(utr, source, recordId, submittedAt);
}

function getMembershipPlans(env) {
  const payment = getManualUPIPaymentDetails(env);
  return json({ plans: MEMBERSHIP_PLANS, seller_plans: SELLER_PLANS, upi_id: payment.id, payee: payment.name, payment_method: payment.method, terms_version: TERMS_VERSION });
}

async function submitMembershipPayment(request, env) {
  if (!await rateLimitRequest(request, env, "membership-pay", 6, 600)) {
    return json({ error: "Too many payment submissions. Please wait a few minutes and try again." }, 429);
  }
  const auth = await requireCustomer(request, env);
  if (auth.error) return auth.error;
  const body = await readJSON(request);
  const planKey = String(body.plan || "");
  const plan = MEMBERSHIP_PLANS[planKey] || SELLER_PLANS[planKey];
  const utr = normalizeUPIReference(body.utr);
  if (!plan) return json({ error: "Please choose a valid membership plan." }, 400);
  if (!utr) return json({ error: "Enter the 12-digit UTR / UPI reference number shown in your payment app." }, 400);
  if (!termsAccepted(body)) return json({ error: TERMS_REQUIRED_ERROR, fields: { accept_terms: TERMS_REQUIRED_ERROR } }, 400);
  if (plan.seller) {
    const sellerRow = await getSellerForCustomer(env, auth.user.customerId);
    if (!sellerRow) return json({ error: "Apply for your DO shop first, then buy the DO Seller plan." }, 409);
    if (sellerRow.status === "rejected") return json({ error: "Update your shop application before buying the DO Seller plan." }, 409);
  }
  const open = await env.DB.prepare(`
    SELECT COUNT(*) AS total FROM membership_payments
    WHERE customer_id = ? AND status = 'pending'
  `).bind(auth.user.customerId).first();
  if (Number(open?.total || 0) >= 3) {
    return json({ error: "You already have payments awaiting approval." }, 429);
  }
  const paymentId = randomString(18);
  try {
    await env.DB.batch([
      paymentReferenceInsertStatement(env, utr, "membership", paymentId),
      env.DB.prepare(`
        INSERT INTO membership_payments (
          id, customer_id, plan, amount, utr, status, created_at
        ) VALUES (?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP)
      `).bind(paymentId, auth.user.customerId, planKey, plan.price, utr),
      termsAcceptanceStatement(env, request, auth.user.customerId, plan.seller ? "seller_plan" : "membership")
    ]);
  } catch (error) {
    if (String(error.message || "").includes("UNIQUE")) {
      return json({ error: "This 12-digit UPI reference has already been submitted." }, 409);
    }
    return databaseError(error);
  }
  return json({ success: true, message: "Payment submitted. We'll confirm it shortly." }, 201);
}

async function adminMembershipPayments(env) {
  const result = await env.DB.prepare(`
    SELECT
      mp.id,
      mp.plan,
      mp.amount,
      mp.utr,
      mp.status,
      mp.created_at,
      mp.decided_at,
      c.id AS customer_id,
      c.full_name,
      c.email,
      c.phone,
      c.member_id
    FROM membership_payments mp
    JOIN customers c ON c.id = mp.customer_id
    ORDER BY (mp.status = 'pending') DESC, mp.created_at DESC
    LIMIT 200
  `).all();

  return json({
    payments: result.results || []
  });
}

async function decideMembershipPayment(request, env, id) {
  if (!isValidId(id)) {
    return json({ error: "Invalid payment ID." }, 400);
  }

  const body = await readJSON(request);
  const action = body.action;

  const payment = await env.DB.prepare(`
    SELECT * FROM membership_payments
    WHERE id = ? AND status = 'pending'
  `).bind(id).first();

  if (!payment) {
    return json({
      error: "Payment not found or already decided."
    }, 404);
  }

  if (action === "reject") {
    await env.DB.prepare(`
      UPDATE membership_payments
      SET status = 'rejected', decided_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(id).run();

    return json({ success: true });
  }

  if (action !== "approve") {
    return json({ error: "Invalid action." }, 400);
  }

  if (SELLER_PLANS[payment.plan]) {
    return approveSellerPlanPayment(env, payment);
  }

  const plan = MEMBERSHIP_PLANS[payment.plan];

  if (!plan) {
    return json({ error: "Unknown plan on this payment." }, 400);
  }

  const existing = await env.DB.prepare(`
    SELECT * FROM memberships
    WHERE customer_id = ?
      AND membership_status = 'ACTIVE'
    LIMIT 1
  `).bind(payment.customer_id).first();

  const base = Math.max(
    Date.now(),
    existing?.expires_at ? new Date(existing.expires_at).getTime() : 0
  );

  // Lifetime ("Join The DO") never expires, and an existing lifetime member stays lifetime.
  const isLifetime = !!plan.lifetime || existing?.membership_level === "infinite";
  const level = isLifetime ? "infinite" : payment.plan;
  const expiresAt = isLifetime ? null : new Date(base + plan.days * DAY_MS).toISOString();

  try {
    if (existing) {
      await env.DB.batch([
        env.DB.prepare(`
          UPDATE memberships
          SET membership_level = ?,
              membership_status = 'ACTIVE',
              expires_at = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).bind(level, expiresAt, existing.id),

        env.DB.prepare(`
          UPDATE membership_payments
          SET status = 'approved', decided_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).bind(id)
      ]);
    } else {
      await env.DB.batch([
        env.DB.prepare(`
          INSERT INTO memberships (
            id, customer_id, membership_level, membership_status,
            joined_at, expires_at, created_at, updated_at
          )
          VALUES (?, ?, ?, 'ACTIVE', CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        `).bind(crypto.randomUUID(), payment.customer_id, level, expiresAt),

        env.DB.prepare(`
          UPDATE membership_payments
          SET status = 'approved', decided_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).bind(id)
      ]);
    }
  } catch (error) {
    return databaseError(error);
  }

  return json({ success: true, expires_at: expiresAt, lifetime: isLifetime });
}

/* =========================================
   AUCTION SETTLEMENT
========================================= */

async function settleExpiredAuctions(env) {
  const now = new Date().toISOString();

  const expired = await env.DB.prepare(`
    SELECT id
    FROM products
    WHERE status = 'live'
      AND auction_end <= ?
    LIMIT 50
  `).bind(now).all();

  for (const product of expired.results || []) {
    await env.DB.batch([
      env.DB.prepare(`
        INSERT OR IGNORE INTO auction_history (
          id,
          product_id,
          winner_id,
          winning_bid_id,
          winning_amount,
          closed_at
        )
        SELECT
          ?,
          p.id,
          (
            SELECT b.customer_id
            FROM bids b
            WHERE b.product_id = p.id
            ORDER BY b.amount DESC, b.created_at ASC
            LIMIT 1
          ),
          (
            SELECT b.id
            FROM bids b
            WHERE b.product_id = p.id
            ORDER BY b.amount DESC, b.created_at ASC
            LIMIT 1
          ),
          (
            SELECT b.amount
            FROM bids b
            WHERE b.product_id = p.id
            ORDER BY b.amount DESC, b.created_at ASC
            LIMIT 1
          ),
          CURRENT_TIMESTAMP
        FROM products p
        WHERE p.id = ?
          AND p.status = 'live'
          AND p.auction_end <= ?
      `).bind(
        randomString(18),
        product.id,
        now
      ),

      env.DB.prepare(`
        UPDATE products
        SET status = 'closed'
        WHERE id = ?
          AND status = 'live'
          AND auction_end <= ?
      `).bind(product.id, now)
    ]);
  }
}

/* =========================================
   PRODUCT APIs
========================================= */


/* =========================================
   STORE CHECKOUT / ORDER APIs
   Uses isolated tables so existing site data is untouched.
========================================= */

function storeOrderId() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(12)),
    byte => byte.toString(16).padStart(2, "0")
  ).join("");
}

function normalizeUPIReference(value) {
  const utr = String(value || "").replace(/\s/g, "");
  return /^\d{12}$/.test(utr) ? utr : null;
}

async function rateLimitRequest(request, env, scope, max = 6, windowSeconds = 600) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(ip));
  const keyHash = Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
  const key = scope + ":" + keyHash;
  if (env.RATE_LIMITER && typeof env.RATE_LIMITER.limit === "function") {
    const result = await env.RATE_LIMITER.limit({ key });
    return !!result?.success;
  }
  const now = Math.floor(Date.now() / 1000);
  const start = now - (now % windowSeconds);
  const result = await env.DB.prepare(`
    INSERT INTO rate_limit_events (bucket_key, window_start, request_count)
    VALUES (?, ?, 1)
    ON CONFLICT(bucket_key) DO UPDATE SET
      request_count = CASE WHEN rate_limit_events.window_start = excluded.window_start
        THEN rate_limit_events.request_count + 1 ELSE 1 END,
      window_start = excluded.window_start
    RETURNING request_count
  `).bind(key, start).first();
  return Number(result?.request_count || 0) <= max;
}

async function verifyTurnstileIfEnabled(request, env, token) {
  if (!env.TURNSTILE_SECRET) return null;
  if (!env.TURNSTILE_SITE_KEY) return json({ error: "Security check is not fully configured. Please contact DO." }, 503);
  if (!token) return json({ error: "Please complete the security check and try again." }, 400);
  const form = new URLSearchParams({
    secret: env.TURNSTILE_SECRET,
    response: String(token),
    remoteip: request.headers.get("CF-Connecting-IP") || ""
  });
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      return json({ error: "Security check could not be verified. Please refresh and try again." }, 403);
    }
    return null;
  } catch {
    return json({ error: "Security check is temporarily unavailable. Please try again." }, 503);
  }
}

async function createStoreOrder(request, env) {
  let body;
  try {
    body = await readJSON(request);
  } catch (error) {
    return json({ error: errorMessage(error) }, 400);
  }

  const customer = body.customer || {};
  const name = String(customer.name || "").trim();
  const phone = String(customer.phone || "").replace(/\D/g, "");
  const pin = String(customer.pin || "").trim();
  const address = String(customer.address || "").trim();
  
  const items = Array.isArray(body.items) ? body.items : [];
  const limited = await rateLimitRequest(request, env, "order-create", 6, 600);
  if (!limited) return json({ error: "Too many order attempts. Please wait a few minutes and try again." }, 429);
  const turnstileError = await verifyTurnstileIfEnabled(request, env, body.turnstileToken || body.turnstile_token);
  if (turnstileError) return turnstileError;

  if (
    name.length < 2 || name.length > 100 ||
    !/^[6-9]\d{9}$/.test(phone) ||
    !/^\d{6}$/.test(pin) ||
    address.length < 10 || address.length > 500 ||
    items.length < 1 || items.length > 20
  ) {
    return json({ error: "Please provide valid delivery details and cart items." }, 400);
  }

  const openOrders = await env.DB.prepare(`
    SELECT COUNT(*) AS total FROM store_orders
    WHERE customer_phone = ?
      AND order_status IN ('awaiting_payment', 'pending', 'payment_submitted')
      AND payment_status IN ('pending', 'submitted')
  `).bind(phone).first();
  if (Number(openOrders?.total || 0) >= 3) {
    return json({ error: "You already have 3 unpaid orders open. Complete payment or contact DO for help." }, 429);
  }

  const normalized = [];
  const seen = new Set();
  let total = 0;

  for (const item of items) {
    const productId = String(item?.id || "");
    const size = String(item?.size || "").trim();
    const qty = Number(item?.qty);

    if (
      !isValidId(productId) ||
      !/^[A-Za-z0-9._ -]{1,12}$/.test(size) ||
      !Number.isInteger(qty) || qty < 1 || qty > 10
    ) {
      return json({ error: "One or more cart items are invalid." }, 400);
    }

    const key = productId + "|" + size;
    if (seen.has(key)) {
      return json({ error: "Duplicate cart lines are not allowed." }, 400);
    }
    seen.add(key);

    const product = await env.DB.prepare(`
      SELECT p.id, p.name, p.slug, p.price,
        CASE WHEN EXISTS (
          SELECT 1 FROM seller_products sp JOIN sellers s ON s.id = sp.seller_id
          WHERE sp.product_id = p.id AND (
            s.status != 'approved' OR sp.review_status != 'approved'
            OR NOT EXISTS (SELECT 1 FROM seller_plans pl WHERE pl.seller_id = s.id AND pl.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
          )
        ) THEN 'hidden' ELSE p.status END AS status
      FROM products p
      WHERE p.id = ?
      LIMIT 1
    `).bind(productId).first();

    if (!product || product.status !== "live") {
      return json({ error: "A product in your cart is no longer available. Please refresh your cart." }, 409);
    }

    const inventory = await env.DB.prepare(`
      SELECT stock FROM product_inventory WHERE product_id = ? AND size = ? LIMIT 1
    `).bind(productId, size).first();
    if (!inventory || Number(inventory.stock) < qty) {
      return json({ error: "Not enough stock for " + product.name + " in size " + size + ". Please update your cart." }, 409);
    }

    const unitPrice = Number(product.price);
    if (!Number.isSafeInteger(unitPrice) || unitPrice < 0) {
      return json({ error: "A product price is currently invalid. Please contact DO." }, 409);
    }

    const lineTotal = unitPrice * qty;
    if (!Number.isSafeInteger(lineTotal)) {
      return json({ error: "Cart total is invalid." }, 400);
    }

    total += lineTotal;
    if (!Number.isSafeInteger(total) || total > 100000000) {
      return json({ error: "Order total is outside the supported range." }, 400);
    }

    normalized.push({
      productId,
      code: product.slug || product.id,
      name: product.name,
      size,
      qty,
      unitPrice,
      lineTotal
    });
  }

  const id = storeOrderId();
  const createdAt = new Date().toISOString();
  const holdMinutes = getOrderHoldMinutes(env);
  const statements = [
    env.DB.prepare(`
      INSERT INTO store_orders (
        id, customer_name, customer_phone, delivery_pincode,
        delivery_address, total_amount, order_status, payment_status, created_at, stock_released_at, hold_minutes
      ) VALUES (?, ?, ?, ?, ?, ?, 'awaiting_payment', 'pending', ?, NULL, ?)
    `).bind(id, name, phone, pin, address, total, createdAt, holdMinutes),
    env.DB.prepare("DELETE FROM stock_reservation_guard"),
    env.DB.prepare("DELETE FROM order_open_limit_guard")
  ];
  for (const line of normalized) {
    statements.push(env.DB.prepare(`
      UPDATE product_inventory
      SET stock = stock - ?, updated_at = ?
      WHERE product_id = ? AND size = ? AND stock >= ?
    `).bind(line.qty, createdAt, line.productId, line.size, line.qty));
    // CHECK constraint makes a failed conditional decrement abort the entire D1 batch.
    statements.push(env.DB.prepare(`
      INSERT INTO stock_reservation_guard (ok)
      VALUES (CASE WHEN changes() = 1 THEN 1 ELSE 0 END)
    `));
  }
  statements.push(env.DB.prepare("DELETE FROM stock_reservation_guard"));
  statements.push(env.DB.prepare(`
    INSERT INTO order_open_limit_guard (ok)
    VALUES (CASE WHEN (
      SELECT COUNT(*) FROM store_orders
      WHERE customer_phone = ?
        AND order_status IN ('awaiting_payment', 'pending', 'payment_submitted')
        AND payment_status IN ('pending', 'submitted')
    ) <= 3 THEN 1 ELSE 0 END)
  `).bind(phone));
  statements.push(env.DB.prepare("DELETE FROM order_open_limit_guard"));
  statements.push(...normalized.map(line => env.DB.prepare(`
    INSERT INTO store_order_items (
      id, order_id, product_id, product_code, product_name,
      size, quantity, unit_price, line_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    storeOrderId(), id, line.productId, line.code, line.name,
    line.size, line.qty, line.unitPrice, line.lineTotal
  )));

  try {
    await env.DB.batch(statements);
  } catch (error) {
    if (String(error?.message || "").includes("stock_reservation_guard")) {
      return json({ error: "Not enough stock" }, 409);
    }
    if (String(error?.message || "").includes("order_open_limit_guard")) {
      return json({ error: "You already have 3 unpaid orders open. Complete payment or contact DO for help." }, 429);
    }
    return databaseError(error);
  }

  return json({
    id,
    ts: createdAt,
    total,
    lines: normalized.map(line => ({
      code: line.code,
      name: line.name,
      size: line.size,
      qty: line.qty,
      price: line.unitPrice
    })),
    status: "awaiting_payment",
    hold_minutes: holdMinutes,
    upi: getManualUPIPaymentDetails(env, total, "DO ORDER " + id),
    payment_link: "https://razorpay.me/@dodesiofficials",
    payment_qr: "/img/do-upi-qr.webp"
  }, 201);
}


async function submitStoreOrderPayment(request, env) {
  if (!await rateLimitRequest(request, env, "order-pay", 8, 600)) {
    return json({ error: "Too many payment submissions. Please wait a few minutes and try again." }, 429);
  }
  let body;
  try { body = await readJSON(request); }
  catch (error) { return json({ error: errorMessage(error) }, 400); }
  const id = String(body.id || "").trim();
  const utr = normalizeUPIReference(body.utr);
  const paymentApp = String(body.payment_app || "").trim().toLowerCase();
  const allowedApps = ["gpay", "phonepe", "paytm", "bhim", "other"];
  const paymentTime = String(body.payment_time || "").trim();
  const payerLast4 = String(body.payer_last4 || "").replace(/\D/g, "");
  if (!/^[a-f0-9]{24}$/i.test(id) || !utr) {
    return json({ error: "Enter the 12-digit UTR / UPI reference number from your payment app." }, 400);
  }
  if (paymentApp && !allowedApps.includes(paymentApp)) return json({ error: "Choose a valid UPI app." }, 400);
  if (paymentTime && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(paymentTime)) return json({ error: "Enter a valid approximate payment time." }, 400);
  if (payerLast4 && !/^\d{4}$/.test(payerLast4)) return json({ error: "Enter only the last four digits." }, 400);
  const order = await env.DB.prepare(`
    SELECT id, order_status, payment_status, payment_reference, created_at, hold_minutes, razorpay_order_id
    FROM store_orders WHERE id = ? LIMIT 1
  `).bind(id).first();
  if (!order) return json({ error: "Order not found." }, 404);
  if (order.order_status === "cancelled") return json({ error: "This order is cancelled and cannot accept a payment reference." }, 409);
  if (order.payment_status === "paid") return json({ error: "This order has already been marked as paid." }, 409);
  const expiresAt = new Date(order.created_at).getTime() + (Number(order.hold_minutes) || 1440) * 60000;
  if (Number.isFinite(expiresAt) && Date.now() >= expiresAt) {
    return json({ error: "The stock reservation has expired. Contact DO before attempting payment again." }, 409);
  }
  if (order.payment_reference) return json({ error: "A payment reference has already been submitted for this order." }, 409);
  if (order.razorpay_order_id) return json({ error: "A Razorpay payment session has already been created for this order. Continue with Razorpay or contact DO before switching methods." }, 409);
  const now = new Date().toISOString();
  try {
    const result = await env.DB.batch([
      paymentReferenceInsertStatement(env, utr, "store", id, now),
      env.DB.prepare(`
        UPDATE store_orders
        SET payment_reference = ?, payment_status = 'submitted',
            order_status = 'payment_submitted', payment_submitted_at = ?,
            payment_app = ?, payment_time = ?, payer_last4 = ?
        WHERE id = ? AND order_status <> 'cancelled'
          AND payment_status = 'pending' AND payment_reference IS NULL
      `).bind(utr, now, paymentApp || null, paymentTime || null, payerLast4 || null, id),
      env.DB.prepare(`
        INSERT INTO payment_reference_guard (ok)
        VALUES (CASE WHEN changes() = 1 THEN 1 ELSE 0 END)
      `),
      env.DB.prepare("DELETE FROM payment_reference_guard")
    ]);
    if (!result?.[1]?.meta?.changes) {
      return json({ error: "Payment reference could not be saved. Refresh the order and try again." }, 409);
    }
  } catch (error) {
    if (String(error?.message || "").includes("UNIQUE")) {
      return json({ error: "This 12-digit UPI reference has already been submitted." }, 409);
    }
    if (String(error?.message || "").includes("payment_reference_guard")) {
      return json({ error: "This order can no longer accept a payment reference." }, 409);
    }
    return databaseError(error);
  }
  return json({ success: true, status: "payment_submitted" });
}

async function expireStaleStoreOrders(env, now = new Date()) {
  const stale = await env.DB.prepare(`
    SELECT id, created_at, hold_minutes FROM store_orders
    WHERE order_status IN ('awaiting_payment', 'pending')
      AND payment_status = 'pending'
      AND payment_reference IS NULL
      AND datetime(created_at, '+' || COALESCE(hold_minutes, 1440) || ' minutes') < datetime(?)
      AND stock_released_at IS NULL
    ORDER BY created_at ASC
    LIMIT 200
  `).bind(now.toISOString()).all();
  let expired = 0;
  for (const order of stale.results || []) {
    const marker = now.toISOString() + ":" + randomString(8);
    const result = await env.DB.batch([
      env.DB.prepare(`
        UPDATE store_orders
        SET order_status = 'cancelled', stock_released_at = ?,
            decided_at = ?, updated_at = ?
        WHERE id = ? AND order_status IN ('awaiting_payment', 'pending')
          AND payment_status = 'pending' AND payment_reference IS NULL
          AND created_at = ? AND hold_minutes = ? AND stock_released_at IS NULL
          AND datetime(created_at, '+' || COALESCE(hold_minutes, 1440) || ' minutes') < datetime(?)
      `).bind(marker, now.toISOString(), now.toISOString(), order.id, order.created_at, order.hold_minutes, now.toISOString()),
      env.DB.prepare(`
        UPDATE product_inventory
        SET stock = stock + (
          SELECT COALESCE(SUM(oi.quantity), 0)
          FROM store_order_items oi
          WHERE oi.order_id = ? AND oi.product_id = product_inventory.product_id
            AND oi.size = product_inventory.size
        ), updated_at = ?
        WHERE EXISTS (
          SELECT 1 FROM store_orders so
          WHERE so.id = ? AND so.stock_released_at = ?
        )
      `).bind(order.id, now.toISOString(), order.id, marker)
    ]);
    if (result?.[0]?.meta?.changes) expired++;
  }
  return expired;
}

async function lookupStoreOrder(request, env) {
  if (!await rateLimitRequest(request, env, "order-lookup", 10, 600)) {
    return json({ error: "Too many tracking attempts. Please wait a few minutes and try again." }, 429);
  }
  let body;
  try { body = await readJSON(request); }
  catch (error) { return json({ error: errorMessage(error) }, 400); }
  const id = String(body.id || "").trim();
  const phoneLast4 = String(body.phone_last4 || "").replace(/\D/g, "");
  if (!/^[a-f0-9]{24}$/i.test(id) || !/^\d{4}$/.test(phoneLast4)) {
    return json({ error: "Enter the order ID and the last 4 digits of the checkout phone number." }, 400);
  }
  const order = await env.DB.prepare(`
    SELECT id, order_status, payment_status, total_amount, created_at, hold_minutes,
           payment_submitted_at, payment_verified_at
    FROM store_orders
    WHERE id = ? AND substr(customer_phone, -4) = ?
    LIMIT 1
  `).bind(id, phoneLast4).first();
  if (!order) return json({ error: "We couldn't find an order matching those details. Check the order ID and phone digits." }, 404);
  const next = {
    awaiting_payment: "Complete the UPI payment and submit the 12-digit UTR to DO.",
    pending: "Complete the UPI payment and submit the 12-digit UTR to DO.",
    payment_submitted: "DO is checking your UTR, exact amount and payment credit time.",
    processing: "Payment verified. DO is preparing your order.",
    shipped: "Your order has shipped. Keep an eye on your delivery updates.",
    delivered: "Your order is marked delivered.",
    payment_rejected: "The submitted payment reference could not be verified. Contact DO before making another payment.",
    cancelled: "This order is cancelled. Contact DO if you need help."
  }[order.order_status] || "DO will update this order as it moves through fulfilment.";
  return json({
    id: order.id,
    status: order.order_status,
    payment_status: order.payment_status,
    expected_amount: Number(order.total_amount),
    created_at: order.created_at,
    payment_submitted_at: order.payment_submitted_at,
    payment_verified_at: order.payment_verified_at,
    hold_minutes: Number(order.hold_minutes) || 1440,
    expires_at: new Date(new Date(order.created_at).getTime() + (Number(order.hold_minutes) || 1440) * 60000).toISOString(),
    what_next: next
  });
}

async function cancelStoreOrder(request, env) {
  if (!await rateLimitRequest(request, env, "order-cancel", 5, 600)) {
    return json({ error: "Too many cancellation attempts. Please wait a few minutes and try again." }, 429);
  }
  let body;
  try { body = await readJSON(request); }
  catch (error) { return json({ error: errorMessage(error) }, 400); }

  const id = String(body.id || "").trim();
  const phoneLast4 = String(body.phone_last4 || "").replace(/\D/g, "");
  if (!/^[a-f0-9]{24}$/i.test(id) || !/^\d{4}$/.test(phoneLast4)) {
    return json({ error: "Enter a valid order ID and the last 4 digits of the checkout phone." }, 400);
  }

  const orderNotice = await env.DB.prepare("SELECT customer_name, customer_phone, total_amount FROM store_orders WHERE id = ? AND substr(customer_phone, -4) = ? LIMIT 1").bind(id, phoneLast4).first();
  const now = new Date().toISOString();
  const marker = now + ":" + randomString(8);
  try {
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE store_orders SET order_status = 'cancelled', stock_released_at = ?, decided_at = ?, updated_at = ? WHERE id = ? AND substr(customer_phone, -4) = ? AND order_status IN ('awaiting_payment', 'pending') AND payment_status = 'pending' AND payment_reference IS NULL AND stock_released_at IS NULL").bind(marker, now, now, id, phoneLast4),
      env.DB.prepare("UPDATE product_inventory SET stock = stock + (SELECT COALESCE(SUM(oi.quantity), 0) FROM store_order_items oi WHERE oi.order_id = ? AND oi.product_id = product_inventory.product_id AND oi.size = product_inventory.size), updated_at = ? WHERE EXISTS (SELECT 1 FROM store_orders so WHERE so.id = ? AND so.stock_released_at = ?) AND EXISTS (SELECT 1 FROM store_order_items oi WHERE oi.order_id = ? AND oi.product_id = product_inventory.product_id AND oi.size = product_inventory.size)").bind(id, now, id, marker, id)
    ]);
    if (!result?.[0]?.meta?.changes) {
      return json({ error: "This order cannot be cancelled online. It may already be paid, under review, shipped, or the details do not match." }, 409);
    }
    if (orderNotice) {
      await sendDOEmail(env, {
        subject: "DO order cancellation · " + id,
        text: "An unpaid DO order was cancelled by the customer.\nOrder: " + id + "\nCustomer: " + orderNotice.customer_name + "\nPhone: " + orderNotice.customer_phone + "\nAmount: INR " + orderNotice.total_amount,
        html: "<h2>Customer order cancellation</h2><p>An unpaid order was cancelled from order tracking.</p><p><b>Order:</b> " + id + "</p><p><b>Customer:</b> " + escapeEmailHtml(orderNotice.customer_name) + "</p><p><b>Phone:</b> " + escapeEmailHtml(orderNotice.customer_phone) + "</p><p><b>Amount:</b> ₹" + Number(orderNotice.total_amount).toLocaleString("en-IN") + "</p>"
      }).catch(error => console.error("DO cancellation email failed:", error));
    }
    return json({ success: true, id, status: "cancelled", message: "Your unpaid order has been cancelled and reserved stock released." });
  } catch (error) {
    return databaseError(error);
  }
}

async function getStoreOrder(env, id) {
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    return json({ error: "Invalid order ID." }, 400);
  }

  const order = await env.DB.prepare(`
    SELECT id, order_status, payment_status, created_at, hold_minutes
    FROM store_orders
    WHERE id = ?
    LIMIT 1
  `).bind(id).first();

  if (!order) return json({ error: "Order not found." }, 404);

  return json({
    id: order.id,
    status: order.order_status,
    payment_status: order.payment_status,
    ts: order.created_at,
    hold_minutes: Number(order.hold_minutes) || 1440,
    expires_at: new Date(new Date(order.created_at).getTime() + (Number(order.hold_minutes) || 1440) * 60000).toISOString()
  });
}


const INVENTORY_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "One Size"];

function normalizeStockBySize(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out = {};
  for (const [size, raw] of Object.entries(value)) {
    if (!INVENTORY_SIZES.includes(size)) return null;
    const stock = Number(raw);
    if (!Number.isInteger(stock) || stock < 0 || stock > 9999) return null;
    out[size] = stock;
  }
  return out;
}

async function attachProductInventory(env, products) {
  if (!products.length) return products;
  const result = await env.DB.prepare(
    "SELECT product_id, size, stock FROM product_inventory"
  ).all();
  const inventory = new Map();
  for (const row of result.results || []) {
    if (!inventory.has(row.product_id)) inventory.set(row.product_id, {});
    inventory.get(row.product_id)[row.size] = Number(row.stock);
  }
  return products.map(product => ({
    ...product,
    stock_by_size: inventory.get(product.id) || {}
  }));
}

async function saveProductInventory(env, productId, stockBySize) {
  // Upsert submitted sizes without deleting omitted rows: an open order may
  // already hold a reservation against a size that the editor omits.
  const statements = Object.entries(stockBySize).map(([size, stock]) => env.DB.prepare(`
    INSERT INTO product_inventory (product_id, size, stock, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(product_id, size) DO UPDATE SET
      stock = excluded.stock,
      updated_at = CURRENT_TIMESTAMP
  `).bind(productId, size, stock));
  if (statements.length) await env.DB.batch(statements);
}

async function listProducts(env) {
  await settleExpiredAuctions(env);

  const result = await env.DB.prepare(`
    SELECT
      p.*,
      (
        SELECT MAX(b.amount)
        FROM bids b
        WHERE b.product_id = p.id
      ) AS current_bid,
      (
        SELECT COUNT(*)
        FROM bids b
        WHERE b.product_id = p.id
      ) AS bid_count,
      (
        SELECT s.shop_name
        FROM seller_products sp
        JOIN sellers s ON s.id = sp.seller_id
        WHERE sp.product_id = p.id
      ) AS seller_name,
      (
        SELECT s.shop_slug
        FROM seller_products sp
        JOIN sellers s ON s.id = sp.seller_id
        WHERE sp.product_id = p.id
      ) AS seller_slug,
      (
        SELECT sp.mrp
        FROM seller_products sp
        WHERE sp.product_id = p.id
      ) AS mrp
    FROM products p
    WHERE p.status IN ('live', 'closed')
      AND NOT EXISTS (
        SELECT 1
        FROM seller_products sp
        JOIN sellers s ON s.id = sp.seller_id
        WHERE sp.product_id = p.id
          AND (
            s.status != 'approved' OR sp.review_status != 'approved'
            OR NOT EXISTS (SELECT 1 FROM seller_plans pl WHERE pl.seller_id = s.id AND pl.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
          )
      )
    ORDER BY p.created_at DESC
  `).all();

  return json({
    products: await attachProductInventory(env, result.results || [])
  });
}

async function getProduct(env, slug) {
  await settleExpiredAuctions(env);

  const product = await env.DB.prepare(`
    SELECT
      p.*,
      (
        SELECT MAX(b.amount)
        FROM bids b
        WHERE b.product_id = p.id
      ) AS current_bid,
      (
        SELECT COUNT(*)
        FROM bids b
        WHERE b.product_id = p.id
      ) AS bid_count
    FROM products p
    WHERE p.slug = ?
      AND p.status IN ('live', 'closed')
  `).bind(slug).first();

  if (!product) {
    return json({
      error: "Product not found."
    }, 404);
  }

  const enriched = (await attachProductInventory(env, [product]))[0];
  return json({ product: enriched });
}

async function createProduct(request, env) {
  const body = await readJSON(request);

  const name = String(body.name || "").trim();
  const description = String(body.description || "");
  const category = String(body.category || "").trim();
  const imageUrl = String(body.image_url || "").trim();
  const backImageUrl = String(body.back_image_url || "").trim();

  const startingPrice = Number(body.starting_price);
  const price = Number(body.price ?? body.starting_price);

  const auctionStart = body.auction_start
    ? new Date(body.auction_start)
    : new Date();

  const auctionEnd = new Date(body.auction_end);
  const slug = slugify(body.slug || name);

  const status = [
    "draft",
    "live",
    "closed"
  ].includes(body.status)
    ? body.status
    : "draft";
  const stockBySize = normalizeStockBySize(body.stock_by_size || {});
  if (!stockBySize) return json({ error: "Stock must be whole numbers from 0 to 9999 for supported sizes." }, 400);

  if (
    !name ||
    !slug ||
    !Number.isSafeInteger(startingPrice) ||
    startingPrice < 0 ||
    !Number.isSafeInteger(price) ||
    price < 0 ||
    Number.isNaN(auctionStart.getTime()) ||
    Number.isNaN(auctionEnd.getTime()) ||
    auctionEnd <= auctionStart ||
    description.length > 10000 ||
    category.length > 100 ||
    imageUrl.length > 2000 ||
    backImageUrl.length > 2000
  ) {
    return json({
      error: "Please provide valid product details."
    }, 400);
  }

  if (backImageUrl && !backImageUrl.startsWith("/") && !/^https:\/\//i.test(backImageUrl)) return json({ error: "Back product image must use a site path or HTTPS URL." }, 400);

  if (
    imageUrl &&
    !imageUrl.startsWith("/") &&
    !/^https:\/\//i.test(imageUrl)
  ) {
    return json({
      error: "Product image must use a site path or HTTPS URL."
    }, 400);
  }

  const id = randomString(18);

  try {
    await env.DB.prepare(`
      INSERT INTO products (
        id,
        name,
        price,
        slug,
        description,
        category,
        image_url,
        back_image_url,
        starting_price,
        auction_start,
        auction_end,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id,
      name,
      price,
      slug,
      description,
      category,
      imageUrl,
      backImageUrl || null,
      startingPrice,
      auctionStart.toISOString(),
      auctionEnd.toISOString(),
      status
    ).run();

    await saveProductInventory(env, id, stockBySize);
  } catch (error) {
    return databaseError(error);
  }

  return json({
    success: true,
    product: {
      id,
      name,
      price,
      slug,
      description,
      category,
      image_url: imageUrl,
      back_image_url: backImageUrl || null,
      starting_price: startingPrice,
      auction_start: auctionStart.toISOString(),
      auction_end: auctionEnd.toISOString(),
      status,
      stock_by_size: stockBySize
    }
  }, 201);
}

async function updateProduct(request, env, id) {
  if (!isValidId(id)) {
    return json({
      error: "Invalid product ID."
    }, 400);
  }

  const body = await readJSON(request);

  const existing = await env.DB.prepare(`
    SELECT *
    FROM products
    WHERE id = ?
  `).bind(id).first();

  if (!existing) {
    return json({
      error: "Product not found."
    }, 404);
  }

  const name = String(
    body.name ?? existing.name
  ).trim();

  const description = String(
    body.description ?? existing.description
  );

  const category = String(
    body.category ?? existing.category
  ).trim();

  const imageUrl = String(
    body.image_url ?? existing.image_url
  ).trim();

  const backImageUrl = String(body.back_image_url ?? existing.back_image_url ?? "").trim();

  const startingPrice = Number(
    body.starting_price ?? existing.starting_price
  );

  const price = Number(
    body.price ?? existing.price
  );

  const auctionStart = new Date(
    body.auction_start ?? existing.auction_start
  );

  const auctionEnd = new Date(
    body.auction_end ?? existing.auction_end
  );

  const slug = slugify(body.slug || name);

  const status = body.status ?? existing.status;
  const stockBySize = body.stock_by_size === undefined ? null : normalizeStockBySize(body.stock_by_size);
  if (body.stock_by_size !== undefined && !stockBySize) return json({ error: "Stock must be whole numbers from 0 to 9999 for supported sizes." }, 400);

  if (
    !name ||
    !slug ||
    !Number.isSafeInteger(startingPrice) ||
    startingPrice < 0 ||
    !Number.isSafeInteger(price) ||
    price < 0 ||
    Number.isNaN(auctionStart.getTime()) ||
    Number.isNaN(auctionEnd.getTime()) ||
    auctionEnd <= auctionStart ||
    !["draft", "live", "closed"].includes(status) ||
    description.length > 10000 ||
    category.length > 100 ||
    imageUrl.length > 2000 ||
    backImageUrl.length > 2000
  ) {
    return json({
      error: "Please provide valid product details."
    }, 400);
  }

  if (backImageUrl && !backImageUrl.startsWith("/") && !/^https:\/\//i.test(backImageUrl)) return json({ error: "Back product image must use a site path or HTTPS URL." }, 400);

  if (
    imageUrl &&
    !imageUrl.startsWith("/") &&
    !/^https:\/\//i.test(imageUrl)
  ) {
    return json({
      error: "Product image must use a site path or HTTPS URL."
    }, 400);
  }

  try {
    await env.DB.prepare(`
      UPDATE products
      SET
        name = ?,
        price = ?,
        slug = ?,
        description = ?,
        category = ?,
        image_url = ?,
        back_image_url = ?,
        starting_price = ?,
        auction_start = ?,
        auction_end = ?,
        status = ?
      WHERE id = ?
    `).bind(
      name,
      price,
      slug,
      description,
      category,
      imageUrl,
      backImageUrl || null,
      startingPrice,
      auctionStart.toISOString(),
      auctionEnd.toISOString(),
      status,
      id
    ).run();

    if (stockBySize) await saveProductInventory(env, id, stockBySize);
  } catch (error) {
    return databaseError(error);
  }

  return json({
    success: true,
    message: "Product updated."
  });
}

async function deleteProduct(env, id) {
  if (!isValidId(id)) {
    return json({
      error: "Invalid product ID."
    }, 400);
  }

  const product = await env.DB.prepare(`
    SELECT id
    FROM products
    WHERE id = ?
  `).bind(id).first();

  if (!product) {
    return json({
      error: "Product not found."
    }, 404);
  }

  const bids = await env.DB.prepare(`
    SELECT COUNT(*) AS total
    FROM bids
    WHERE product_id = ?
  `).bind(id).first();

  if (Number(bids?.total || 0) > 0) {
    return json({
      error: "Products with bids cannot be deleted."
    }, 409);
  }

  try {
    await env.DB.batch([
      env.DB.prepare(`
        DELETE FROM auction_history
        WHERE product_id = ?
      `).bind(id),

      env.DB.prepare(`
        DELETE FROM products
        WHERE id = ?
      `).bind(id)
    ]);

  } catch (error) {
    return databaseError(error);
  }

  return json({ success: true });
}

/* =========================================
   BIDDING APIs
========================================= */

async function placeBid(request, env) {
  const auth = await requireCustomer(request, env);

  if (auth.error) return auth.error;

  const body = await readJSON(request);

  const productId = String(body.product_id || "");
  const amount = Number(body.amount);

  if (
    !isValidId(productId) ||
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    return json({
      error: "Please enter a valid bid."
    }, 400);
  }

  await settleExpiredAuctions(env);

  const now = new Date().toISOString();

  const result = await env.DB.prepare(`
    INSERT INTO bids (
      id,
      product_id,
      customer_id,
      amount
    )
    SELECT
      ?,
      p.id,
      ?,
      ?
    FROM products p
    WHERE p.id = ?
      AND p.status = 'live'
      AND p.auction_start <= ?
      AND p.auction_end > ?
      AND ? > MAX(
        p.starting_price,
        COALESCE(
          (
            SELECT MAX(b.amount)
            FROM bids b
            WHERE b.product_id = p.id
          ),
          0
        )
      )
  `).bind(
    randomString(18),
    auth.user.customerId,
    amount,
    productId,
    now,
    now,
    amount
  ).run();

  if (!result.meta || result.meta.changes !== 1) {
    return json({
      error: "Your bid was not accepted. The auction may have closed or your bid may be too low."
    }, 409);
  }

  return json({
    success: true,
    message: "Your bid has been placed.",
    amount
  }, 201);
}

async function getMyBids(env, customerId) {
  await settleExpiredAuctions(env);

  const result = await env.DB.prepare(`
    SELECT
      b.id,
      b.amount,
      b.created_at,
      b.product_id,
      p.name AS product_name,
      p.slug AS product_slug,
      p.image_url,
      p.status AS product_status,
      p.auction_end,
      (
        SELECT MAX(other.amount)
        FROM bids other
        WHERE other.product_id = b.product_id
      ) AS highest_bid
    FROM bids b
    JOIN products p ON p.id = b.product_id
    WHERE b.customer_id = ?
    ORDER BY b.created_at DESC
  `).bind(customerId).all();

  return json({
    bids: result.results || []
  });
}

/* =========================================
   ARTICLE APIs
========================================= */

async function listArticles(env) {
  const result = await env.DB.prepare(`
    SELECT
      id,
      title,
      slug,
      content,
      image_url,
      created_at,
      updated_at
    FROM articles
    WHERE status = 'published'
    ORDER BY created_at DESC
  `).all();

  return json({
    articles: result.results || []
  });
}

async function getArticle(env, slug) {
  const article = await env.DB.prepare(`
    SELECT
      id,
      title,
      slug,
      content,
      image_url,
      created_at,
      updated_at
    FROM articles
    WHERE slug = ?
      AND status = 'published'
  `).bind(slug).first();

  if (!article) {
    return json({
      error: "Article not found."
    }, 404);
  }

  return json({ article });
}

async function createArticle(request, env, adminEmail) {
  const body = await readJSON(request);

  const title = String(body.title || "").trim();
  const content = String(body.content || "");
  const imageUrl = String(body.image_url || "").trim();
  const slug = slugify(body.slug || title);

  const status = body.status === "published"
    ? "published"
    : "draft";

  if (
    !title ||
    !slug ||
    !content.trim() ||
    title.length > 250 ||
    content.length > 30000 ||
    imageUrl.length > 2000
  ) {
    return json({
      error: "Please provide valid article details."
    }, 400);
  }

  if (
    imageUrl &&
    !imageUrl.startsWith("/") &&
    !/^https:\/\//i.test(imageUrl)
  ) {
    return json({
      error: "Article image must use a site path or HTTPS URL."
    }, 400);
  }

  const id = randomString(18);

  try {
    await env.DB.prepare(`
      INSERT INTO articles (
        id,
        title,
        slug,
        content,
        image_url,
        status,
        author_email
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id,
      title,
      slug,
      content,
      imageUrl,
      status,
      adminEmail
    ).run();

  } catch (error) {
    return databaseError(error);
  }

  return json({
    success: true,
    id,
    slug
  }, 201);
}

async function updateArticle(request, env, id) {
  if (!isValidId(id)) {
    return json({
      error: "Invalid article ID."
    }, 400);
  }

  const body = await readJSON(request);

  const existing = await env.DB.prepare(`
    SELECT *
    FROM articles
    WHERE id = ?
  `).bind(id).first();

  if (!existing) {
    return json({
      error: "Article not found."
    }, 404);
  }

  const title = String(
    body.title ?? existing.title
  ).trim();

  const content = String(
    body.content ?? existing.content
  );

  const imageUrl = String(
    body.image_url ?? existing.image_url
  ).trim();

  const slug = slugify(body.slug || title);

  const status = body.status ?? existing.status;

  if (
    !title ||
    !slug ||
    !content.trim() ||
    title.length > 250 ||
    content.length > 30000 ||
    imageUrl.length > 2000 ||
    !["draft", "published"].includes(status)
  ) {
    return json({
      error: "Please provide valid article details."
    }, 400);
  }

  if (
    imageUrl &&
    !imageUrl.startsWith("/") &&
    !/^https:\/\//i.test(imageUrl)
  ) {
    return json({
      error: "Article image must use a site path or HTTPS URL."
    }, 400);
  }

  try {
    await env.DB.prepare(`
      UPDATE articles
      SET
        title = ?,
        slug = ?,
        content = ?,
        image_url = ?,
        status = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(
      title,
      slug,
      content,
      imageUrl,
      status,
      id
    ).run();

  } catch (error) {
    return databaseError(error);
  }

  return json({
    success: true,
    message: "Article updated."
  });
}

async function deleteArticle(env, id) {
  if (!isValidId(id)) {
    return json({
      error: "Invalid article ID."
    }, 400);
  }

  const result = await env.DB.prepare(`
    DELETE FROM articles
    WHERE id = ?
  `).bind(id).run();

  if (!result.meta || result.meta.changes !== 1) {
    return json({
      error: "Article not found."
    }, 404);
  }

  return json({ success: true });
}

/* =========================================
   ADMIN APIs
========================================= */

async function adminOverview(env) {
  await settleExpiredAuctions(env);

  const [
    customers,
    products,
    liveProducts,
    bids,
    articles,
    pendingPayments
  ] = await Promise.all([
    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM customers"
    ).first(),

    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM products"
    ).first(),

    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM products WHERE status = 'live'"
    ).first(),

    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM bids"
    ).first(),

    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM articles"
    ).first(),

    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM membership_payments WHERE status = 'pending'"
    ).first()
  ]);

  return json({
    customers: customers.total,
    products: products.total,
    live_products: liveProducts.total,
    bids: bids.total,
    articles: articles.total,
    pending_membership_payments: pendingPayments.total
  });
}

async function adminIntelligence(env) {
  const [orders, recentSales, topProducts, inventory, products] = await Promise.all([
    env.DB.prepare(`
      SELECT COUNT(*) AS total_orders,
        COALESCE(SUM(CASE WHEN payment_status = 'paid' AND order_status <> 'cancelled' THEN 1 ELSE 0 END), 0) AS paid_orders,
        COALESCE(SUM(CASE WHEN payment_status = 'paid' AND order_status <> 'cancelled' THEN total_amount ELSE 0 END), 0) AS verified_revenue,
        COALESCE(SUM(CASE WHEN payment_status = 'submitted' AND order_status <> 'cancelled' THEN 1 ELSE 0 END), 0) AS payment_reviews,
        COALESCE(SUM(CASE WHEN order_status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_orders
      FROM store_orders
    `).first(),
    env.DB.prepare(`
      SELECT date(created_at) AS day, COUNT(*) AS paid_orders,
        COALESCE(SUM(total_amount), 0) AS revenue
      FROM store_orders
      WHERE payment_status = 'paid' AND order_status <> 'cancelled'
        AND created_at >= datetime('now', '-13 days')
      GROUP BY date(created_at) ORDER BY day ASC
    `).all(),
    env.DB.prepare(`
      SELECT i.product_code, i.product_name, SUM(i.quantity) AS units_sold,
        SUM(i.line_total) AS revenue
      FROM store_order_items i
      INNER JOIN store_orders o ON o.id = i.order_id
      WHERE o.payment_status = 'paid' AND o.order_status <> 'cancelled'
      GROUP BY i.product_code, i.product_name
      ORDER BY units_sold DESC, revenue DESC LIMIT 5
    `).all(),
    env.DB.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock_variants,
        COALESCE(SUM(CASE WHEN stock BETWEEN 1 AND 2 THEN 1 ELSE 0 END), 0) AS low_stock_variants
      FROM product_inventory
    `).first(),
    env.DB.prepare(`
      SELECT COUNT(*) AS total_products,
        COALESCE(SUM(CASE WHEN status = 'live' THEN 1 ELSE 0 END), 0) AS live_products
      FROM products
    `).first()
  ]);
  return json({
    generated_at: new Date().toISOString(),
    orders: orders || {},
    recent_sales: recentSales.results || [],
    top_products: topProducts.results || [],
    inventory: inventory || {},
    products: products || {}
  });
}

async function adminCustomers(env) {
  const result = await env.DB.prepare(`
    SELECT
      id,
      collector_id,
      full_name,
      email,
      phone,
      email_verified,
      account_status,
      member_id,
      created_at
    FROM customers
    ORDER BY created_at DESC
  `).all();

  return json({
    customers: result.results || []
  });
}

async function adminBids(env) {
  await settleExpiredAuctions(env);

  const result = await env.DB.prepare(`
    SELECT
      b.id,
      b.amount,
      b.created_at,
      p.id AS product_id,
      p.name AS product_name,
      p.slug AS product_slug,
      c.id AS customer_id,
      c.full_name AS customer_name,
      c.email AS customer_email
    FROM bids b
    JOIN products p ON p.id = b.product_id
    JOIN customers c ON c.id = b.customer_id
    ORDER BY b.created_at DESC
  `).all();

  return json({
    bids: result.results || []
  });
}

async function adminProducts(env) {
  await settleExpiredAuctions(env);

  const result = await env.DB.prepare(`
    SELECT
      p.*,
      (
        SELECT MAX(b.amount)
        FROM bids b
        WHERE b.product_id = p.id
      ) AS current_bid,
      (
        SELECT COUNT(*)
        FROM bids b
        WHERE b.product_id = p.id
      ) AS bid_count
    FROM products p
    ORDER BY p.created_at DESC
  `).all();

  return json({
    products: await attachProductInventory(env, result.results || [])
  });
}

async function adminArticles(env) {
  const result = await env.DB.prepare(`
    SELECT *
    FROM articles
    ORDER BY created_at DESC
  `).all();

  return json({
    articles: result.results || []
  });
}

/* =========================================
   STORE ORDER ADMIN REVIEW
========================================= */

async function adminStoreOrders(env) {
  const orders = await env.DB.prepare(`
    SELECT id, customer_name, customer_phone, delivery_pincode,
           delivery_address, total_amount, order_status, payment_status,
           payment_reference, created_at, payment_submitted_at,
           payment_verified_at, payment_app, payment_time, payer_last4, hold_minutes,
           verified_by, decided_at, reject_reason, refund_note, stock_released_at,
           CASE WHEN payment_reference IS NOT NULL AND (
             (SELECT COUNT(*) FROM store_orders s2 WHERE s2.payment_reference = store_orders.payment_reference) +
             (SELECT COUNT(*) FROM membership_payments m2 WHERE UPPER(TRIM(m2.utr)) = UPPER(TRIM(store_orders.payment_reference)))
           ) > 1 THEN 1 ELSE 0 END AS duplicate_utr
    FROM store_orders
    ORDER BY created_at DESC
    LIMIT 200
  `).all();

  const items = await env.DB.prepare(`
    SELECT order_id, product_code, product_name, size, quantity,
           unit_price, line_total
    FROM store_order_items
    WHERE order_id IN (
      SELECT id FROM store_orders ORDER BY created_at DESC LIMIT 200
    )
    ORDER BY order_id
  `).all();

  const byOrder = new Map();
  for (const item of items.results || []) {
    if (!byOrder.has(item.order_id)) byOrder.set(item.order_id, []);
    byOrder.get(item.order_id).push(item);
  }

  return json({
    orders: (orders.results || []).map(order => ({
      ...order,
      items: byOrder.get(order.id) || []
    }))
  });
}

async function decideStoreOrder(request, env, id, adminEmail) {
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    return json({ error: "Invalid order ID." }, 400);
  }
  let body;
  try { body = await readJSON(request); }
  catch (error) { return json({ error: errorMessage(error) }, 400); }

  const action = String(body.action || "");
  const allowed = ["verify_payment", "reject_payment", "cancel", "ship", "deliver"];
  if (!allowed.includes(action)) return json({ error: "Unsupported order action." }, 400);

  const order = await env.DB.prepare(`
    SELECT id, order_status, payment_status, payment_reference,
           stock_released_at, total_amount,
           CASE WHEN payment_reference IS NOT NULL AND (
             (SELECT COUNT(*) FROM store_orders s2 WHERE s2.payment_reference = store_orders.payment_reference) +
             (SELECT COUNT(*) FROM membership_payments m2 WHERE UPPER(TRIM(m2.utr)) = UPPER(TRIM(store_orders.payment_reference)))
           ) > 1 THEN 1 ELSE 0 END AS duplicate_utr
    FROM store_orders WHERE id = ? LIMIT 1
  `).bind(id).first();
  if (!order) return json({ error: "Order not found." }, 404);
  if (order.order_status === "cancelled" &&
      ["verify_payment", "reject_payment", "cancel"].includes(action)) {
    return json({ error: "This order is cancelled and can no longer be reviewed." }, 409);
  }

  const now = new Date().toISOString();
  const marker = now + ":" + randomString(8);
  let statements = [];
  if (action === "verify_payment") {
    if (order.order_status === "cancelled" || order.payment_status !== "submitted" || !order.payment_reference) {
      return json({ error: "Only active orders with a submitted UTR can be verified." }, 409);
    }
    if (order.duplicate_utr) return json({ error: "This UTR appears on more than one payment record. Resolve the duplicate before verification." }, 409);
    statements = [env.DB.prepare(`
      UPDATE store_orders
      SET payment_status = 'paid', order_status = 'processing',
          payment_verified_at = ?, verified_by = ?, decided_at = ?, updated_at = ?
      WHERE id = ? AND order_status <> 'cancelled'
        AND payment_status = 'submitted' AND payment_reference IS NOT NULL
    `).bind(now, adminEmail, now, now, id)];
  } else if (action === "reject_payment") {
    if (order.order_status === "cancelled" || order.payment_status !== "submitted" || !order.payment_reference) {
      return json({ error: "Only active orders with a submitted UTR can be rejected." }, 409);
    }
    const rejectReason = String(body.reject_reason || "").trim().slice(0, 500);
    if (rejectReason.length < 3) return json({ error: "Enter a reason before rejecting this payment." }, 400);
    if (order.stock_released_at === "legacy-not-reserved") {
      statements = [env.DB.prepare(`
        UPDATE store_orders SET payment_status = 'rejected', order_status = 'payment_rejected',
          verified_by = ?, decided_at = ?, reject_reason = ?, updated_at = ?
        WHERE id = ? AND payment_status = 'submitted' AND payment_reference IS NOT NULL
          AND stock_released_at = 'legacy-not-reserved'
      `).bind(adminEmail, now, rejectReason, now, id)];
    } else {
      statements = [
        env.DB.prepare(`
          UPDATE store_orders SET payment_status = 'rejected', order_status = 'payment_rejected',
            verified_by = ?, decided_at = ?, reject_reason = ?, stock_released_at = ?, updated_at = ?
          WHERE id = ? AND order_status <> 'cancelled' AND payment_status = 'submitted'
            AND payment_reference IS NOT NULL AND stock_released_at IS NULL
        `).bind(adminEmail, now, rejectReason, marker, now, id),
        env.DB.prepare(`
          UPDATE product_inventory SET stock = stock + (
            SELECT COALESCE(SUM(oi.quantity), 0) FROM store_order_items oi
            WHERE oi.order_id = ? AND oi.product_id = product_inventory.product_id AND oi.size = product_inventory.size
          ), updated_at = ?
          WHERE EXISTS (SELECT 1 FROM store_orders so WHERE so.id = ? AND so.stock_released_at = ?)
        `).bind(id, now, id, marker)
      ];
    }
  } else if (action === "cancel") {
    if (["shipped", "delivered"].includes(order.order_status)) {
      return json({ error: "A shipped or delivered order cannot be cancelled here." }, 409);
    }
    const refundNote = String(body.refund_note || "").trim().slice(0, 500);
    if (["paid", "submitted"].includes(order.payment_status) &&
        (body.refund_confirmed !== true || refundNote.length < 5)) {
      return json({ error: "Confirm that the refund has been handled outside DO and enter its reference or handling note before cancelling this order." }, 400);
    }
    const legacyOrder = order.stock_released_at === "legacy-not-reserved";
    if (order.stock_released_at && !legacyOrder) return json({ error: "Stock for this order has already been released." }, 409);
    if (legacyOrder) {
      statements = [env.DB.prepare(`
        UPDATE store_orders SET order_status = 'cancelled', refund_note = ?, verified_by = ?,
          decided_at = ?, updated_at = ?
        WHERE id = ? AND order_status NOT IN ('shipped', 'delivered', 'cancelled')
          AND stock_released_at = 'legacy-not-reserved'
      `).bind(refundNote || null, adminEmail, now, now, id)];
    } else {
      statements = [
        env.DB.prepare(`
          UPDATE store_orders SET order_status = 'cancelled', refund_note = ?, verified_by = ?,
            decided_at = ?, stock_released_at = ?, updated_at = ?
          WHERE id = ? AND order_status NOT IN ('shipped', 'delivered', 'cancelled') AND stock_released_at IS NULL
        `).bind(refundNote || null, adminEmail, now, marker, now, id),
        env.DB.prepare(`
          UPDATE product_inventory SET stock = stock + (
            SELECT COALESCE(SUM(oi.quantity), 0) FROM store_order_items oi
            WHERE oi.order_id = ? AND oi.product_id = product_inventory.product_id AND oi.size = product_inventory.size
          ), updated_at = ?
          WHERE EXISTS (SELECT 1 FROM store_orders so WHERE so.id = ? AND so.stock_released_at = ?)
        `).bind(id, now, id, marker)
      ];
    }
  } else {
    if (order.payment_status !== "paid") {
      return json({ error: "Verify payment before fulfilment updates." }, 409);
    }
    const next = action === "ship" ? "shipped" : "delivered";
    const expected = action === "ship" ? "processing" : "shipped";
    statements = [env.DB.prepare(`
      UPDATE store_orders
      SET order_status = ?, verified_by = ?, decided_at = ?, updated_at = ?
      WHERE id = ? AND order_status = ? AND payment_status = 'paid'
    `).bind(next, adminEmail, now, now, id, expected)];
  }

  try {
    const result = await env.DB.batch(statements);
    if (!result?.[0]?.meta?.changes) {
      return json({ error: "Order status changed or action is no longer valid. Refresh and try again." }, 409);
    }
  } catch (error) {
    return databaseError(error);
  }
  return json({ success: true, action });
}

/* =========================================
   DO ID SEQUENCE · SELLER HUB · STUDIO GATE
   Tables here are created on demand with IF NOT EXISTS, so the live
   database does not need a manual migration (0007 mirrors this SQL).
========================================= */

const MEMBER_ID_PREFIX = "DO2026-";
const SELLER_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "One Size"];
const DEFAULT_SELLER_COMMISSION = 5;
const STUDIO_PATHS = new Set(["/studio", "/studio.html", "/studio/", "/store/admin", "/store/admin.html"]);

const DO_SCHEMA_SQL = [
  `CREATE TABLE IF NOT EXISTS do_sequences (
    name TEXT PRIMARY KEY,
    value INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS member_id_history (
    customer_id TEXT PRIMARY KEY,
    old_member_id TEXT,
    new_member_id TEXT NOT NULL,
    changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS sellers (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL UNIQUE,
    shop_name TEXT NOT NULL,
    shop_slug TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL,
    city TEXT NOT NULL,
    pincode TEXT NOT NULL,
    upi_id TEXT NOT NULL,
    gstin TEXT,
    category TEXT,
    about TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT,
    commission_pct INTEGER NOT NULL DEFAULT 5,
    created_at TEXT NOT NULL,
    updated_at TEXT,
    decided_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS seller_products (
    product_id TEXT PRIMARY KEY,
    seller_id TEXT NOT NULL,
    review_status TEXT NOT NULL DEFAULT 'review',
    review_note TEXT,
    mrp INTEGER,
    submitted_at TEXT NOT NULL,
    decided_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_seller_products_seller ON seller_products(seller_id)`,
  `CREATE TABLE IF NOT EXISTS seller_fulfilments (
    order_id TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'packed',
    courier TEXT,
    tracking TEXT,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (order_id, seller_id)
  )`,
  `CREATE TABLE IF NOT EXISTS seller_plans (
    seller_id TEXT PRIMARY KEY,
    plan TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    last_payment_id TEXT,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS seller_collab (
    seller_id TEXT PRIMARY KEY,
    template TEXT NOT NULL,
    accent TEXT NOT NULL,
    headline TEXT,
    tagline TEXT,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS terms_acceptances (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    terms_version TEXT NOT NULL,
    context TEXT NOT NULL,
    ip_country TEXT,
    accepted_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_terms_customer ON terms_acceptances(customer_id, terms_version)`,
  `CREATE TABLE IF NOT EXISTS support_cases (
    id TEXT PRIMARY KEY,
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed')),
    priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
    source TEXT NOT NULL DEFAULT 'website',
    admin_note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_support_cases_customer ON support_cases(customer_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_support_cases_status ON support_cases(status, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_support_cases_email ON support_cases(customer_email, created_at DESC)`,
  `UPDATE sellers SET commission_pct = 5 WHERE commission_pct <> 5`,
  /* One-time backfill: give every existing customer DO2026-1, DO2026-2 ... in join order.
     The old ID is kept in member_id_history. Guarded so it only ever runs once. */
  `INSERT OR IGNORE INTO member_id_history (customer_id, old_member_id, new_member_id)
    SELECT c.id, c.member_id, '${MEMBER_ID_PREFIX}' || o.n
    FROM customers c
    JOIN (SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, rowid) AS n FROM customers) o ON o.id = c.id
    WHERE NOT EXISTS (SELECT 1 FROM do_sequences WHERE name = 'member')`,
  `UPDATE customers
    SET member_id = (SELECT h.new_member_id FROM member_id_history h WHERE h.customer_id = customers.id)
    WHERE NOT EXISTS (SELECT 1 FROM do_sequences WHERE name = 'member')
      AND id IN (SELECT customer_id FROM member_id_history)`,
  `INSERT OR IGNORE INTO do_sequences (name, value)
    SELECT 'member', COUNT(*) FROM customers`
];

let doSchemaReady = null;

function ensureDOSchema(env) {
  if (!env.DB) return Promise.resolve();
  if (!doSchemaReady) {
    doSchemaReady = env.DB.batch(DO_SCHEMA_SQL.map(sql => env.DB.prepare(sql)))
      .catch(error => {
        doSchemaReady = null;
        console.error("DO schema bootstrap failed:", error);
      });
  }
  return doSchemaReady;
}

/* Next number in the DO ID sequence: DO2026-1, DO2026-2, ... */
async function assignMemberId(env, customerId) {
  await ensureDOSchema(env);

  const current = await env.DB.prepare(
    "SELECT member_id FROM customers WHERE id = ?"
  ).bind(customerId).first();

  if (current?.member_id) return current.member_id;

  for (let attempt = 0; attempt < 5; attempt++) {
    const next = await env.DB.prepare(
      "UPDATE do_sequences SET value = value + 1 WHERE name = 'member' RETURNING value"
    ).first();

    if (!next) throw new Error("DO ID sequence is unavailable.");

    const candidate = MEMBER_ID_PREFIX + next.value;

    try {
      const result = await env.DB.prepare(
        "UPDATE customers SET member_id = ? WHERE id = ? AND member_id IS NULL"
      ).bind(candidate, customerId).run();

      if (result.meta?.changes === 1) return candidate;

      const again = await env.DB.prepare(
        "SELECT member_id FROM customers WHERE id = ?"
      ).bind(customerId).first();

      if (again?.member_id) return again.member_id;
    } catch (error) {
      if (!String(error.message || "").includes("UNIQUE")) throw error;
    }
  }

  return null;
}

async function studioGate(request, env) {
  const user = await getCurrentUser(request, env).catch(() => null);

  if (!user || !String(env.ADMIN_EMAILS || "").trim() || !isAdmin(user.email, env)) {
    return new Response(null, {
      status: 302,
      headers: {
        "Location": "/admin/?next=studio",
        "Cache-Control": "no-store"
      }
    });
  }

  const target = new URL(request.url);
  if (target.pathname.startsWith("/store/admin")) target.pathname = "/studio";

  const asset = await env.ASSETS.fetch(new Request(target.toString(), request));
  const response = new Response(asset.body, asset);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

/* ---------- Seller helpers ---------- */

function cleanText(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function escapeEmailHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

async function sendDOEmail(env, message) {
  if (!env.RESEND_API_KEY) return { sent: false, reason: "not_configured" };
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL || "Desi Officials <careers@desiofficials.com>",
        to: ["desiofficials@gmail.com"],
        subject: String(message.subject || "DO notification").slice(0, 180),
        text: String(message.text || "").slice(0, 12000),
        html: String(message.html || "").slice(0, 20000)
      })
    });
    if (!response.ok) {
      console.error("DO email provider rejected a message:", response.status);
      return { sent: false, reason: "provider_error" };
    }
    return { sent: true };
  } catch (error) {
    console.error("DO email provider request failed:", String(error?.message || error));
    return { sent: false, reason: "network_error" };
  }
}

async function submitCareerApplication(request, env) {
  if (!checkOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  if (!await rateLimitRequest(request, env, "career-application", 3, 3600)) {
    return json({ error: "Too many applications from this connection. Please try again later." }, 429);
  }
  let body;
  try { body = await readJSON(request); }
  catch (error) { return json({ error: errorMessage(error) }, 400); }

  /* Honeypot: silently accept automated submissions without emailing them. */
  if (cleanText(body.website, 120)) return json({ success: true, message: "Thank you. Your message has been received." });

  const name = cleanText(body.name, 100);
  const email = cleanText(body.email, 160).toLowerCase();
  const interest = cleanText(body.interest, 100);
  const portfolio = cleanText(body.portfolio, 500);
  const message = String(body.message || "").trim().slice(0, 2500);
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      interest.length < 2 || message.length < 20) {
    return json({ error: "Please add your name, a valid email, your area of interest and a message of at least 20 characters." }, 400);
  }
  if (body.age_confirmed !== true) return json({ error: "This opportunity form is for applicants aged 18 or older." }, 400);
  if (portfolio && !/^https:\/\//i.test(portfolio)) return json({ error: "Portfolio links must start with https://." }, 400);
  if (!env.RESEND_API_KEY) {
    return json({ error: "Online applications are not configured yet. Please email desiofficials@gmail.com directly." }, 503);
  }

  const safe = {
    name: escapeEmailHtml(name),
    email: escapeEmailHtml(email),
    interest: escapeEmailHtml(interest),
    portfolio: escapeEmailHtml(portfolio),
    message: escapeEmailHtml(message).replace(/\n/g, "<br>")
  };
  const sent = await sendDOEmail(env, {
    subject: "DO Careers application · " + interest,
    text: "New DO Careers enquiry\nName: " + name + "\nEmail: " + email + "\nArea of interest: " + interest + "\nPortfolio: " + (portfolio || "Not provided") + "\n\nMessage:\n" + message,
    html: "<h2>New DO Careers enquiry</h2><p><b>Name:</b> " + safe.name + "</p><p><b>Email:</b> " + safe.email + "</p><p><b>Area of interest:</b> " + safe.interest + "</p><p><b>Portfolio:</b> " + (safe.portfolio || "Not provided") + "</p><p><b>Message:</b><br>" + safe.message + "</p><hr><p>Applicant confirmed they are 18 or older.</p>"
  });
  if (!sent.sent) return json({ error: "We could not send your application right now. Please email desiofficials@gmail.com directly." }, 503);
  return json({ success: true, message: "Your application has been sent to the DO team." });
}

function sellerPublic(seller) {
  if (!seller) return null;
  return {
    id: seller.id,
    shop_name: seller.shop_name,
    shop_slug: seller.shop_slug,
    phone: seller.phone,
    city: seller.city,
    pincode: seller.pincode,
    upi_id: seller.upi_id,
    gstin: seller.gstin || "",
    category: seller.category || "",
    about: seller.about || "",
    status: seller.status,
    admin_note: seller.admin_note || "",
    commission_pct: Number(seller.commission_pct ?? DEFAULT_SELLER_COMMISSION),
    created_at: seller.created_at,
    decided_at: seller.decided_at,
    store_latitude: seller.map_location_public ? Number(seller.store_latitude) : null,
    store_longitude: seller.map_location_public ? Number(seller.store_longitude) : null,
    map_location_public: !!seller.map_location_public
  };
}

async function getSellerForCustomer(env, customerId) {
  return env.DB.prepare("SELECT * FROM sellers WHERE customer_id = ?").bind(customerId).first();
}

function validateSellerApplication(body) {
  const data = {
    shop_name: cleanText(body.shop_name, 60),
    phone: String(body.phone || "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, ""),
    city: cleanText(body.city, 60),
    pincode: String(body.pincode || "").replace(/\D/g, ""),
    upi_id: String(body.upi_id || "").trim().toLowerCase(),
    gstin: String(body.gstin || "").trim().toUpperCase(),
    category: cleanText(body.category, 60),
    about: String(body.about || "").trim().slice(0, 600),
    store_latitude: body.store_latitude === "" || body.store_latitude == null ? null : Number(body.store_latitude),
    store_longitude: body.store_longitude === "" || body.store_longitude == null ? null : Number(body.store_longitude),
    map_location_public: body.map_location_public === true || body.map_location_public === "true" || body.map_location_public === "on"
  };
  const errors = {};
  if (data.shop_name.length < 3) errors.shop_name = "Shop name needs at least 3 characters.";
  if (!/^[6-9]\d{9}$/.test(data.phone)) errors.phone = "Enter a 10-digit Indian mobile number.";
  if (data.city.length < 2) errors.city = "Enter your city.";
  if (!/^[1-9]\d{5}$/.test(data.pincode)) errors.pincode = "Enter a 6-digit pincode.";
  if (!/^[a-z0-9.\-_]{2,256}@[a-z]{2,64}$/.test(data.upi_id)) errors.upi_id = "Enter a valid UPI ID, for example name@okaxis.";
  if (data.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(data.gstin)) errors.gstin = "GSTIN looks wrong. Leave it empty if you don't have one.";
  if (data.map_location_public && (!Number.isFinite(data.store_latitude) || data.store_latitude < -90 || data.store_latitude > 90 || !Number.isFinite(data.store_longitude) || data.store_longitude < -180 || data.store_longitude > 180)) errors.map_location = "Set a valid public shop location before publishing it.";
  if (!data.map_location_public) { data.store_latitude = null; data.store_longitude = null; }
  return { data, errors };
}

function validateSellerProduct(body) {
  const data = {
    name: cleanText(body.name, 120),
    category: cleanText(body.category, 60),
    description: String(body.description || "").trim().slice(0, 4000),
    image_url: String(body.image_url || "").trim(),
    back_image_url: String(body.back_image_url || "").trim(),
    price: Number(body.price),
    mrp: body.mrp === "" || body.mrp == null ? null : Number(body.mrp),
    stock_by_size: normalizeStockBySize(body.stock_by_size || {})
  };
  const errors = {};
  if (data.name.length < 3) errors.name = "Product name needs at least 3 characters.";
  if (!data.category) errors.category = "Pick a category.";
  if (!Number.isSafeInteger(data.price) || data.price < 49 || data.price > 200000) errors.price = "Price must be a whole number from ₹49 to ₹2,00,000.";
  if (data.mrp !== null && (!Number.isSafeInteger(data.mrp) || data.mrp < data.price)) errors.mrp = "MRP must be a whole number and not lower than the price.";
  if (!data.image_url || data.image_url.length > 2000 || !(/^https:\/\//i.test(data.image_url) || data.image_url.startsWith("/"))) errors.image_url = "Add an HTTPS image link (or a site path).";
  if (data.back_image_url && (data.back_image_url.length > 2000 || !(/^https:\/\//i.test(data.back_image_url) || data.back_image_url.startsWith("/")))) errors.back_image_url = "Add a valid HTTPS image link or upload a back photo.";
  if (!data.stock_by_size) errors.stock = "Stock must be whole numbers from 0 to 9999.";
  return { data, errors };
}

async function sellerProductRows(env, sellerId) {
  const result = await env.DB.prepare(`
    SELECT p.*, sp.review_status, sp.review_note, sp.mrp, sp.submitted_at, sp.decided_at,
      (SELECT COALESCE(SUM(i.quantity), 0)
         FROM store_order_items i JOIN store_orders o ON o.id = i.order_id
        WHERE i.product_id = p.id AND o.payment_status = 'paid' AND o.order_status != 'cancelled') AS units_sold
    FROM seller_products sp
    JOIN products p ON p.id = sp.product_id
    WHERE sp.seller_id = ?
    ORDER BY sp.submitted_at DESC
  `).bind(sellerId).all();
  return attachProductInventory(env, result.results || []);
}

async function sellerOrderRows(env, seller) {
  const result = await env.DB.prepare(`
    SELECT o.id, o.customer_name, o.customer_phone, o.delivery_address, o.delivery_pincode,
      o.order_status, o.payment_status, o.created_at,
      i.product_id, i.product_name, i.size, i.quantity, i.unit_price, i.line_total,
      f.status AS fulfil_status, f.courier, f.tracking, f.updated_at AS fulfil_updated_at
    FROM store_order_items i
    JOIN store_orders o ON o.id = i.order_id
    JOIN seller_products sp ON sp.product_id = i.product_id
    LEFT JOIN seller_fulfilments f ON f.order_id = o.id AND f.seller_id = sp.seller_id
    WHERE sp.seller_id = ?
    ORDER BY o.created_at DESC
    LIMIT 300
  `).bind(seller.id).all();

  const map = new Map();
  for (const row of result.results || []) {
    if (!map.has(row.id)) {
      const paid = row.payment_status === "paid";
      map.set(row.id, {
        id: row.id,
        created_at: row.created_at,
        order_status: row.order_status,
        payment_status: row.payment_status,
        customer_name: row.customer_name,
        /* Contact and address are shared only after DO has verified the payment. */
        customer_phone: paid ? row.customer_phone : null,
        delivery_address: paid ? row.delivery_address : null,
        delivery_pincode: row.delivery_pincode,
        fulfil_status: row.fulfil_status || null,
        courier: row.courier || "",
        tracking: row.tracking || "",
        items: [],
        seller_total: 0
      });
    }
    const order = map.get(row.id);
    order.items.push({ product_id: row.product_id, product_name: row.product_name, size: row.size, quantity: row.quantity, unit_price: row.unit_price, line_total: row.line_total });
    order.seller_total += Number(row.line_total || 0);
  }
  return [...map.values()];
}

function sellerStats(seller, products, orders) {
  const pct = Number(seller.commission_pct ?? DEFAULT_SELLER_COMMISSION);
  const settled = orders.filter(o => o.payment_status === "paid" && o.order_status !== "cancelled");
  const gross = settled.reduce((n, o) => n + o.seller_total, 0);
  const commission = Math.round(gross * pct / 100);
  const delivered = settled.filter(o => o.order_status === "delivered").reduce((n, o) => n + o.seller_total, 0);
  return {
    listings: products.length,
    live: products.filter(p => p.status === "live" && p.review_status === "approved").length,
    in_review: products.filter(p => p.review_status === "review").length,
    rejected: products.filter(p => p.review_status === "rejected").length,
    low_stock: products.filter(p => Object.values(p.stock_by_size || {}).some(n => Number(n) > 0 && Number(n) <= 2)).length,
    orders: orders.length,
    to_ship: settled.filter(o => !["shipped", "delivered"].includes(o.order_status) && o.fulfil_status !== "shipped").length,
    awaiting_payment: orders.filter(o => o.payment_status !== "paid" && o.order_status !== "cancelled").length,
    gross_sales: gross,
    commission_pct: pct,
    commission,
    net_earnings: gross - commission,
    ready_to_settle: delivered - Math.round(delivered * pct / 100)
  };
}

/* ---------- Seller routes (signed-in DO ID holders) ---------- */

/* ---------- Terms acceptance, seller plan, collab themes ---------- */

function termsAcceptanceStatement(env, request, customerId, context) {
  return env.DB.prepare(`
    INSERT INTO terms_acceptances (id, customer_id, terms_version, context, ip_country, accepted_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(randomString(18), customerId, TERMS_VERSION, context, String(request.cf?.country || request.headers.get("CF-IPCountry") || "").slice(0, 2) || null, new Date().toISOString());
}

async function latestTermsAcceptance(env, customerId) {
  return env.DB.prepare(`
    SELECT terms_version, context, accepted_at FROM terms_acceptances
    WHERE customer_id = ? ORDER BY accepted_at DESC LIMIT 1
  `).bind(customerId).first();
}

async function getSellerPlan(env, sellerId) {
  const row = await env.DB.prepare("SELECT * FROM seller_plans WHERE seller_id = ?").bind(sellerId).first();
  if (!row) return { active: false, expires_at: null, plan: null };
  return { active: new Date(row.expires_at).getTime() > Date.now(), expires_at: row.expires_at, plan: row.plan };
}

async function approveSellerPlanPayment(env, payment) {
  const plan = SELLER_PLANS[payment.plan];
  const seller = await getSellerForCustomer(env, payment.customer_id);
  if (!seller) return json({ error: "This customer has no DO shop yet. Ask them to apply first, or reject the payment." }, 409);
  const current = await getSellerPlan(env, seller.id);
  const base = Math.max(Date.now(), current.expires_at ? new Date(current.expires_at).getTime() : 0);
  const expiresAt = new Date(base + plan.days * DAY_MS).toISOString();
  const now = new Date().toISOString();
  try {
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO seller_plans (seller_id, plan, expires_at, last_payment_id, updated_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(seller_id) DO UPDATE SET plan = excluded.plan, expires_at = excluded.expires_at,
          last_payment_id = excluded.last_payment_id, updated_at = excluded.updated_at
      `).bind(seller.id, payment.plan, expiresAt, payment.id, now),
      env.DB.prepare(`
        UPDATE membership_payments SET status = 'approved', decided_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'pending'
      `).bind(payment.id)
    ]);
  } catch (error) {
    return databaseError(error);
  }
  return json({ success: true, expires_at: expiresAt, seller_plan: true });
}

const COLLAB_TEMPLATES = {
  frequency: { label: "Frequency", bg: "#07090a", ink: "#f2f6ea" },
  studio: { label: "Studio White", bg: "#f4f2ee", ink: "#111111" },
  heritage: { label: "Desi Heritage", bg: "#2a0f12", ink: "#fbecd6" },
  chrome: { label: "Midnight Chrome", bg: "#0d1020", ink: "#e8ecff" },
  desert: { label: "Desert Modern", bg: "#261b13", ink: "#fff0d8" },
  editorial: { label: "Editorial", bg: "#f7f4ed", ink: "#24201d" },
  arcade: { label: "Arcade Neon", bg: "#160d25", ink: "#f6edff" },
  botanical: { label: "Botanical", bg: "#10251c", ink: "#e6f4e8" }
};

function validateCollab(body) {
  const template = COLLAB_TEMPLATES[body.template] ? body.template : null;
  const accent = /^#[0-9a-f]{6}$/i.test(String(body.accent || "")) ? String(body.accent).toLowerCase() : null;
  const headline = cleanText(body.headline, 60);
  const tagline = cleanText(body.tagline, 140);
  const errors = {};
  if (!template) errors.template = "Choose a collab template.";
  if (!accent) errors.accent = "Choose an accent colour.";
  return { data: { template, accent, headline, tagline }, errors };
}

async function getCollab(env, sellerId) {
  const row = await env.DB.prepare("SELECT template, accent, headline, tagline, updated_at FROM seller_collab WHERE seller_id = ?").bind(sellerId).first();
  return row || null;
}

/* Public shop page data: only approved shops with an active DO Seller plan. */
async function publicShop(env, slug) {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return json({ error: "Shop not found." }, 404);
  const seller = await env.DB.prepare("SELECT id, shop_name, shop_slug, city, category, about, decided_at, created_at FROM sellers WHERE shop_slug = ? AND status = 'approved'").bind(slug).first();
  if (!seller) return json({ error: "Shop not found." }, 404);
  const plan = await getSellerPlan(env, seller.id);
  if (!plan.active) return json({ error: "This shop is not open right now." }, 404);
  const collab = await getCollab(env, seller.id);
  return json({
    shop: {
      name: seller.shop_name, slug: seller.shop_slug, city: seller.city, category: seller.category || "",
      about: seller.about || "", since: seller.decided_at || seller.created_at,
      collab: collab || { template: "frequency", accent: "#c6ff1a", headline: "", tagline: "" }
    }
  });
}

/* Public DO Maps directory: opted-in public shop pins only; active clothing stores. */
async function publicNearbyClothingPlaces(env, url) {
  const raw = String(url.searchParams.get("bbox") || "");
  const parts = raw.split(",").map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isFinite(n))) {
    return json({ error: "A valid map bounding box is required." }, 400);
  }
  const [south, west, north, east] = parts;
  if (south < -85 || north > 85 || west < -180 || east > 180 ||
      south >= north || west >= east || north - south > 0.35 || east - west > 0.35) {
    return json({ error: "Zoom in to explore clothing shops in a smaller area." }, 400);
  }
  const rounded = [south, west, north, east].map(n => n.toFixed(3));
  const cacheUrl = new URL(url.origin + "/api/maps/nearby-cache?bbox=" + rounded.join(","));
  const cacheKey = new Request(cacheUrl.toString(), { method: "GET" });
  const cache = caches.default;
  const cached = await cache.match(cacheKey);
  if (cached) return new Response(cached.body, cached);

  const bbox = rounded.join(",");
  const query = '[out:json][timeout:20];(nwr["shop"~"^(clothes|fashion|boutique)$"](' + bbox + '););out center tags;';
  const endpoints = ["https://overpass.private.coffee/api/interpreter"];
  let upstream;
  for (const endpoint of endpoints) {
    try {
      upstream = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
          "user-agent": "DO-DesiOfficials-Maps/1.0 (+https://desiofficials.com/)",
          "accept": "application/json"
        },
        body: "data=" + encodeURIComponent(query),
        signal: AbortSignal.timeout(25000)
      });
      if (upstream.ok) break;
    } catch (_) { upstream = null; }
  }
  if (!upstream || !upstream.ok) {
    return json({ error: "Nearby public map listings are temporarily unavailable. DO seller pins are still shown." }, 502, {
      "Cache-Control": "no-store"
    });
  }
  let payload;
  try { payload = await upstream.json(); } catch (_) {
    return json({ error: "The public map source returned unreadable data." }, 502);
  }
  const places = (Array.isArray(payload.elements) ? payload.elements : []).map(item => {
    const tags = item.tags || {};
    const latitude = Number(item.lat ?? item.center?.lat);
    const longitude = Number(item.lon ?? item.center?.lon);
    const name = String(tags.name || tags.brand || tags.operator || "").trim();
    if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    const category = tags.shop === "boutique" ? "Boutique" :
      tags.shop === "fashion" ? "Fashion store" : "Clothing store";
    const address = [tags["addr:housenumber"], tags["addr:street"], tags["addr:suburb"], tags["addr:city"]]
      .filter(Boolean).join(", ").slice(0, 240);
    const website = String(tags.website || tags["contact:website"] || "").trim();
    const phone = String(tags.phone || tags["contact:phone"] || "").trim();
    const brand = String(tags.brand || "").trim();
    return {
      id: "osm-" + item.type + "-" + item.id,
      name: name.slice(0, 120), brand: brand.slice(0, 100), category,
      latitude, longitude, address,
      city: String(tags["addr:city"] || "").slice(0, 80),
      website: /^https?:\/\//i.test(website) ? website.slice(0, 300) : "",
      phone: phone.slice(0, 50),
      source: "OpenStreetMap"
    };
  }).filter(Boolean);
  const response = json({ places, source: "OpenStreetMap", attribution: "© OpenStreetMap contributors" }, 200, {
    "Cache-Control": "public, max-age=3600"
  });
  await cache.put(cacheKey, response.clone());
  return response;
}

async function publicMapStores(env, url) {
  const categories = ["T-shirts", "Shirts", "Hoodies & sweatshirts", "Jackets", "Joggers & track pants", "Jeans & cargos", "Co-ord sets"];
  const marks = categories.map(() => "?").join(", ");
  const requestedOffset = Number(url.searchParams.get("offset") || 0);
  const offset = Number.isSafeInteger(requestedOffset) && requestedOffset >= 0 && requestedOffset <= 1000000
    ? requestedOffset : 0;
  const pageSize = 200;
  const result = await env.DB.prepare(`
    SELECT s.shop_name, s.shop_slug, s.city, s.store_latitude, s.store_longitude,
      COUNT(DISTINCT p.id) AS product_count,
      GROUP_CONCAT(DISTINCT p.category) AS categories
    FROM sellers s
    JOIN seller_plans pl ON pl.seller_id = s.id
      AND pl.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    JOIN seller_products sp ON sp.seller_id = s.id AND sp.review_status = 'approved'
    JOIN products p ON p.id = sp.product_id AND p.status = 'live'
    WHERE s.status = 'approved' AND s.map_location_public = 1
      AND s.store_latitude BETWEEN -90 AND 90
      AND s.store_longitude BETWEEN -180 AND 180
      AND p.category IN (${marks})
    GROUP BY s.id
    ORDER BY s.shop_name COLLATE NOCASE, s.shop_slug
    LIMIT ? OFFSET ?
  `).bind(...categories, pageSize + 1, offset).all();
  const rows = result.results || [];
  const hasMore = rows.length > pageSize;
  return json({ stores: rows.slice(0, pageSize).map(row => ({
    name: row.shop_name, slug: row.shop_slug, city: row.city,
    latitude: Number(row.store_latitude), longitude: Number(row.store_longitude),
    product_count: Number(row.product_count || 0),
    categories: String(row.categories || "").split(",").filter(Boolean)
  })), has_more: hasMore, next_offset: hasMore ? offset + pageSize : null });
}
async function handleSellerRoute(request, env, path, method) {
  if (method !== "GET" && !checkOrigin(request)) {
    return json({ error: "Invalid request origin." }, 403);
  }

  const auth = await requireCustomer(request, env);
  if (auth.error) return auth.error;
  const customerId = auth.user.customerId;

  try {
    if (path === "/api/seller/me" && method === "GET") {
      const customer = await env.DB.prepare(
        "SELECT id, full_name, email, member_id, created_at FROM customers WHERE id = ?"
      ).bind(customerId).first();
      const memberId = customer?.member_id || await assignMemberId(env, customerId);
      const seller = await getSellerForCustomer(env, customerId);
      let stats = null;
      if (seller) {
        const [products, orders] = await Promise.all([sellerProductRows(env, seller.id), sellerOrderRows(env, seller)]);
        stats = sellerStats(seller, products, orders);
      }
      const plan = seller ? await getSellerPlan(env, seller.id) : null;
      const payment = getManualUPIPaymentDetails(env);
      const pendingPlan = seller ? await env.DB.prepare(`
        SELECT COUNT(*) AS total FROM membership_payments WHERE customer_id = ? AND status = 'pending' AND plan LIKE 'seller_%'
      `).bind(customerId).first() : null;
      return json({
        customer: customer ? { name: customer.full_name, email: customer.email, member_id: memberId, created_at: customer.created_at } : null,
        seller: sellerPublic(seller),
        stats,
        plan: plan ? { ...plan, pending_payments: Number(pendingPlan?.total || 0) } : null,
        collab: seller ? await getCollab(env, seller.id) : null,
        offer: { plans: SELLER_PLANS, upi_id: payment.id, payee: payment.name },
        terms: { version: TERMS_VERSION, accepted: await latestTermsAcceptance(env, customerId) }
      });
    }

    if (path === "/api/seller/apply" && method === "POST") {
      const body = await readJSON(request);
      const { data, errors } = validateSellerApplication(body);
      const existing = await getSellerForCustomer(env, customerId);
      const isProfileEdit = existing && (existing.status === "approved" || existing.status === "paused");
      if (!isProfileEdit && !termsAccepted(body)) errors.accept_terms = TERMS_REQUIRED_ERROR;
      if (existing?.status === "approved") delete errors.shop_name;
      if (Object.keys(errors).length) return json({ error: "Please fix the highlighted fields.", fields: errors }, 400);
      const now = new Date().toISOString();

      if (!isProfileEdit) await termsAcceptanceStatement(env, request, customerId, "seller_apply").run();

      if (existing) {
        if (existing.status === "approved" || existing.status === "paused") {
          await env.DB.prepare(`
            UPDATE sellers SET phone = ?, city = ?, pincode = ?, upi_id = ?, gstin = ?, category = ?, about = ?, store_latitude = ?, store_longitude = ?, map_location_public = ?, updated_at = ?
            WHERE id = ?
          `).bind(data.phone, data.city, data.pincode, data.upi_id, data.gstin || null, data.category, data.about, data.store_latitude, data.store_longitude, data.map_location_public ? 1 : 0, now, existing.id).run();
          return json({ success: true, message: "Shop profile saved.", seller: sellerPublic(await getSellerForCustomer(env, customerId)) });
        }
        await env.DB.prepare(`
          UPDATE sellers SET shop_name = ?, phone = ?, city = ?, pincode = ?, upi_id = ?, gstin = ?, category = ?, about = ?, store_latitude = ?, store_longitude = ?, map_location_public = ?,
            status = 'pending', admin_note = NULL, updated_at = ?
          WHERE id = ?
        `).bind(data.shop_name, data.phone, data.city, data.pincode, data.upi_id, data.gstin || null, data.category, data.about, data.store_latitude, data.store_longitude, data.map_location_public ? 1 : 0, now, existing.id).run();
        return json({ success: true, message: "Application updated. The DO team will review it.", seller: sellerPublic(await getSellerForCustomer(env, customerId)) });
      }

      const shopSlug = (slugify(data.shop_name) || "shop") + "-" + randomString(4).toLowerCase();
      await env.DB.prepare(`
        INSERT INTO sellers (id, customer_id, shop_name, shop_slug, phone, city, pincode, upi_id, gstin, category, about, store_latitude, store_longitude, map_location_public, status, commission_pct, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
      `).bind(randomString(18), customerId, data.shop_name, shopSlug, data.phone, data.city, data.pincode, data.upi_id, data.gstin || null, data.category, data.about, data.store_latitude, data.store_longitude, data.map_location_public ? 1 : 0, DEFAULT_SELLER_COMMISSION, now, now).run();
      return json({ success: true, message: "Application sent. The DO team will review it.", seller: sellerPublic(await getSellerForCustomer(env, customerId)) }, 201);
    }

    const seller = await getSellerForCustomer(env, customerId);
    if (!seller) return json({ error: "Apply to sell on DO first." }, 403);

    if (path === "/api/seller/products" && method === "GET") {
      return json({ products: await sellerProductRows(env, seller.id) });
    }

    if (path === "/api/seller/orders" && method === "GET") {
      return json({ orders: await sellerOrderRows(env, seller) });
    }

    if (seller.status !== "approved") {
      return json({ error: seller.status === "paused" ? "Your shop is paused. Contact the DO team." : "Your shop is waiting for DO approval." }, 403);
    }

    const sellerPlan = await getSellerPlan(env, seller.id);
    const PLAN_REQUIRED = { error: "Activate the DO Seller plan (₹999 / month) to add and publish listings.", plan_required: true };

    if (path === "/api/seller/media" && method === "POST") {
      if (!sellerPlan.active) return json(PLAN_REQUIRED, 402);
      if (!env.DO_MEDIA) return json({ error: "Image storage is not connected yet. Please use an HTTPS image link for now." }, 503);
      const requestBytes = Number(request.headers.get("Content-Length") || 0);
      if (requestBytes > 9 * 1024 * 1024) return json({ error: "Each photo must be 8 MB or smaller." }, 413);
      const form = await request.formData();
      const file = form.get("image");
      if (!(file instanceof File) || !file.size) return json({ error: "Choose an image to upload." }, 400);
      if (file.size > 8 * 1024 * 1024) return json({ error: "Each photo must be 8 MB or smaller." }, 413);
      const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
      const ext = extensions[file.type];
      if (!ext) return json({ error: "Use a JPG, PNG, WebP or AVIF image." }, 415);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
      const isWebp = String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
      const isAvif = String.fromCharCode(...bytes.slice(4, 12)).includes("ftypavif") || String.fromCharCode(...bytes.slice(4, 12)).includes("ftypavis");
      if (!(file.type === "image/jpeg" && isJpeg || file.type === "image/png" && isPng || file.type === "image/webp" && isWebp || file.type === "image/avif" && isAvif)) return json({ error: "The selected file does not match its image type." }, 415);
      const key = "seller/" + seller.id + "/" + randomString(18) + "." + ext;
      try {
        await env.DO_MEDIA.put(key, bytes, {
          httpMetadata: { contentType: file.type, cacheControl: "public, max-age=31536000, immutable" },
          customMetadata: { sellerId: seller.id }
        });
      } catch (error) {
        console.error("Seller media upload failed:", error);
        return json({ error: "Image storage is unavailable. Please use an HTTPS image link for now." }, 503);
      }
      return json({ success: true, url: "/media/" + key, size: file.size, type: file.type }, 201);
    }

    if (path === "/api/seller/collab" && method === "POST") {
      if (!sellerPlan.active) return json({ ...PLAN_REQUIRED, error: "Activate the DO Seller plan (₹999 / month) to unlock your DO collab theme." }, 402);
      const body = await readJSON(request);
      const { data, errors } = validateCollab(body);
      if (Object.keys(errors).length) return json({ error: "Please fix the highlighted fields.", fields: errors }, 400);
      await env.DB.prepare(`
        INSERT INTO seller_collab (seller_id, template, accent, headline, tagline, updated_at) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(seller_id) DO UPDATE SET template = excluded.template, accent = excluded.accent,
          headline = excluded.headline, tagline = excluded.tagline, updated_at = excluded.updated_at
      `).bind(seller.id, data.template, data.accent, data.headline || null, data.tagline || null, new Date().toISOString()).run();
      return json({ success: true, message: "Collab theme saved. It's live on your shop page.", collab: data });
    }

    if (path === "/api/seller/products" && method === "POST") {
      if (!sellerPlan.active) return json(PLAN_REQUIRED, 402);
      const body = await readJSON(request);
      const { data, errors } = validateSellerProduct(body);
      if (Object.keys(errors).length) return json({ error: "Please fix the highlighted fields.", fields: errors }, 400);
      const id = randomString(18);
      const now = new Date();
      const far = new Date(now); far.setFullYear(far.getFullYear() + 10);
      const slug = (slugify(data.name) || "item") + "-" + randomString(5).toLowerCase();
      await env.DB.batch([
        env.DB.prepare(`
          INSERT INTO products (id, name, price, slug, description, category, image_url, back_image_url, starting_price, auction_start, auction_end, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')
        `).bind(id, data.name, data.price, slug, data.description, data.category, data.image_url, data.back_image_url || null, data.price, now.toISOString(), far.toISOString()),
        env.DB.prepare(`
          INSERT INTO seller_products (product_id, seller_id, review_status, mrp, submitted_at) VALUES (?, ?, 'review', ?, ?)
        `).bind(id, seller.id, data.mrp, now.toISOString())
      ]);
      await saveProductInventory(env, id, data.stock_by_size);
      return json({ success: true, message: "Listing sent for DO review.", id }, 201);
    }

    const productMatch = path.match(/^\/api\/seller\/products\/([^/]+)(\/visibility)?$/);
    if (productMatch) {
      const productId = decodeURIComponent(productMatch[1]);
      if (!isValidId(productId)) return json({ error: "Invalid listing." }, 400);
      const owned = await env.DB.prepare(`
        SELECT sp.*, p.status FROM seller_products sp JOIN products p ON p.id = sp.product_id
        WHERE sp.product_id = ? AND sp.seller_id = ?
      `).bind(productId, seller.id).first();
      if (!owned) return json({ error: "Listing not found." }, 404);

      if (productMatch[2] && method === "POST") {
        const body = await readJSON(request);
        if (owned.review_status !== "approved") return json({ error: "Only approved listings can go live." }, 409);
        if (body.live && !sellerPlan.active) return json(PLAN_REQUIRED, 402);
        const status = body.live ? "live" : "draft";
        await env.DB.prepare("UPDATE products SET status = ? WHERE id = ?").bind(status, productId).run();
        return json({ success: true, status });
      }

      if (method === "PUT") {
        const body = await readJSON(request);
        if (body.stock_only) {
          const stock = normalizeStockBySize(body.stock_by_size || {});
          if (!stock) return json({ error: "Stock must be whole numbers from 0 to 9999." }, 400);
          await saveProductInventory(env, productId, stock);
          return json({ success: true, message: "Stock updated." });
        }
        const { data, errors } = validateSellerProduct(body);
        if (Object.keys(errors).length) return json({ error: "Please fix the highlighted fields.", fields: errors }, 400);
        await env.DB.batch([
          env.DB.prepare(`
            UPDATE products SET name = ?, price = ?, starting_price = ?, description = ?, category = ?, image_url = ?, back_image_url = ?, status = 'draft'
            WHERE id = ?
          `).bind(data.name, data.price, data.price, data.description, data.category, data.image_url, data.back_image_url || null, productId),
          env.DB.prepare(`
            UPDATE seller_products SET review_status = 'review', review_note = NULL, mrp = ?, submitted_at = ?, decided_at = NULL
            WHERE product_id = ?
          `).bind(data.mrp, new Date().toISOString(), productId)
        ]);
        await saveProductInventory(env, productId, data.stock_by_size);
        return json({ success: true, message: "Changes sent for DO review. The listing is hidden until approved." });
      }

      if (method === "DELETE") {
        const used = await env.DB.prepare("SELECT 1 FROM store_order_items WHERE product_id = ? LIMIT 1").bind(productId).first();
        if (used) {
          await env.DB.batch([
            env.DB.prepare("UPDATE products SET status = 'draft' WHERE id = ?").bind(productId),
            env.DB.prepare("UPDATE seller_products SET review_status = 'withdrawn' WHERE product_id = ?").bind(productId)
          ]);
          return json({ success: true, message: "This listing has orders, so it was hidden instead of deleted." });
        }
        await env.DB.batch([
          env.DB.prepare("DELETE FROM seller_products WHERE product_id = ?").bind(productId),
          env.DB.prepare("DELETE FROM products WHERE id = ?").bind(productId)
        ]);
        return json({ success: true, message: "Listing deleted." });
      }
    }

    const fulfilMatch = path.match(/^\/api\/seller\/orders\/([^/]+)\/fulfil$/);
    if (fulfilMatch && method === "POST") {
      const orderId = decodeURIComponent(fulfilMatch[1]);
      const body = await readJSON(request);
      const status = ["packed", "shipped"].includes(body.status) ? body.status : null;
      const courier = cleanText(body.courier, 60);
      const tracking = cleanText(body.tracking, 60);
      if (!status) return json({ error: "Choose packed or shipped." }, 400);
      if (status === "shipped" && (!courier || tracking.length < 4)) return json({ error: "Add the courier and tracking number." }, 400);
      const order = await env.DB.prepare(`
        SELECT o.payment_status, o.order_status FROM store_orders o
        WHERE o.id = ? AND EXISTS (
          SELECT 1 FROM store_order_items i JOIN seller_products sp ON sp.product_id = i.product_id
          WHERE i.order_id = o.id AND sp.seller_id = ?)
      `).bind(orderId, seller.id).first();
      if (!order) return json({ error: "Order not found." }, 404);
      if (order.payment_status !== "paid" || order.order_status === "cancelled") return json({ error: "Ship only after DO has verified the payment." }, 409);
      await env.DB.prepare(`
        INSERT INTO seller_fulfilments (order_id, seller_id, status, courier, tracking, updated_at) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(order_id, seller_id) DO UPDATE SET status = excluded.status, courier = excluded.courier, tracking = excluded.tracking, updated_at = excluded.updated_at
      `).bind(orderId, seller.id, status, courier, tracking, new Date().toISOString()).run();
      return json({ success: true, message: status === "shipped" ? "Marked as shipped. DO will update the customer." : "Marked as packed." });
    }

    return json({ error: "Not found." }, 404);
  } catch (error) {
    if (/Content-Type|JSON|too large/.test(String(error.message))) return json({ error: error.message }, 400);
    return databaseError(error);
  }
}

/* ---------- Admin: seller approvals ---------- */

async function handleAdminSellerRoute(request, env, path, method, adminUser) {
  const isSellerPath = path === "/api/admin/sellers" || path.startsWith("/api/admin/sellers/") ||
    path === "/api/admin/seller-products" || path.startsWith("/api/admin/seller-products/");
  if (!isSellerPath) return null;
  if (method !== "GET" && !checkOrigin(request)) return json({ error: "Invalid request origin." }, 403);

  try {
    if (path === "/api/admin/sellers" && method === "GET") {
      const result = await env.DB.prepare(`
        SELECT s.*, c.email, c.full_name, c.member_id,
          (SELECT COUNT(*) FROM seller_products sp WHERE sp.seller_id = s.id) AS listings,
          (SELECT COUNT(*) FROM seller_products sp WHERE sp.seller_id = s.id AND sp.review_status = 'review') AS in_review,
          (SELECT pl.expires_at FROM seller_plans pl WHERE pl.seller_id = s.id) AS plan_expires_at
        FROM sellers s LEFT JOIN customers c ON c.id = s.customer_id
        ORDER BY CASE s.status WHEN 'pending' THEN 0 ELSE 1 END, s.created_at DESC
      `).all();
      return json({ sellers: (result.results || []).map(r => ({ ...sellerPublic(r), email: r.email, full_name: r.full_name, member_id: r.member_id, listings: r.listings, in_review: r.in_review, plan_expires_at: r.plan_expires_at })) });
    }

    if (path === "/api/admin/seller-products" && method === "GET") {
      const result = await env.DB.prepare(`
        SELECT p.*, sp.review_status, sp.review_note, sp.mrp, sp.submitted_at, s.shop_name, s.id AS seller_id, c.member_id
        FROM seller_products sp
        JOIN products p ON p.id = sp.product_id
        JOIN sellers s ON s.id = sp.seller_id
        LEFT JOIN customers c ON c.id = s.customer_id
        ORDER BY CASE sp.review_status WHEN 'review' THEN 0 ELSE 1 END, sp.submitted_at DESC
        LIMIT 300
      `).all();
      return json({ listings: await attachProductInventory(env, result.results || []) });
    }

    const sellerMatch = path.match(/^\/api\/admin\/sellers\/([^/]+)$/);
    if (sellerMatch && method === "POST") {
      const id = decodeURIComponent(sellerMatch[1]);
      if (!isValidId(id)) return json({ error: "Invalid seller." }, 400);
      const body = await readJSON(request);
      const next = { approve: "approved", reject: "rejected", pause: "paused", resume: "approved" }[body.action];
      if (!next) return json({ error: "Unknown action." }, 400);
      const note = cleanText(body.note, 300) || null;
      if (next === "rejected" && !note) return json({ error: "Add a short reason so the seller knows what to fix." }, 400);
      const result = await env.DB.prepare(`
        UPDATE sellers SET status = ?, admin_note = ?, commission_pct = 5, decided_at = ?, updated_at = ?
        WHERE id = ?
      `).bind(next, note, new Date().toISOString(), new Date().toISOString(), id).run();
      if (!result.meta?.changes) return json({ error: "Seller not found." }, 404);
      console.log("seller decision", { id, next, by: adminUser.email });
      return json({ success: true, status: next });
    }

    const listingMatch = path.match(/^\/api\/admin\/seller-products\/([^/]+)$/);
    if (listingMatch && method === "POST") {
      const id = decodeURIComponent(listingMatch[1]);
      if (!isValidId(id)) return json({ error: "Invalid listing." }, 400);
      const body = await readJSON(request);
      if (!["approve", "reject"].includes(body.action)) return json({ error: "Unknown action." }, 400);
      const note = cleanText(body.note, 300) || null;
      if (body.action === "reject" && !note) return json({ error: "Add a short reason so the seller knows what to fix." }, 400);
      const now = new Date().toISOString();
      const approve = body.action === "approve";
      const results = await env.DB.batch([
        env.DB.prepare("UPDATE seller_products SET review_status = ?, review_note = ?, decided_at = ? WHERE product_id = ?")
          .bind(approve ? "approved" : "rejected", note, now, id),
        env.DB.prepare("UPDATE products SET status = ? WHERE id = ? AND EXISTS (SELECT 1 FROM seller_products WHERE product_id = ?)")
          .bind(approve ? "live" : "draft", id, id)
      ]);
      if (!results[0].meta?.changes) return json({ error: "Listing not found." }, 404);
      return json({ success: true, status: approve ? "approved" : "rejected" });
    }

    return json({ error: "Not found." }, 404);
  } catch (error) {
    if (/Content-Type|JSON|too large/.test(String(error.message))) return json({ error: error.message }, 400);
    return databaseError(error);
  }
}


/* =========================================
   MAIN REQUEST ROUTER
========================================= */

async function serveSellerMedia(request, env, path) {
  if (request.method !== "GET" || !env.DO_MEDIA) return new Response("Not found", { status: 404 });
  const key = path.slice("/media/".length);
  if (!/^seller\/[A-Za-z0-9_-]{8,80}\/[A-Za-z0-9_-]{12,40}\.(?:jpg|png|webp|avif)$/.test(key)) return new Response("Not found", { status: 404 });
  let object;
  try { object = await env.DO_MEDIA.get(key); }
  catch (error) {
    console.error("Seller media read failed:", String(error?.message || error));
    return new Response("Not found", { status: 404 });
  }
  if (!object) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Disposition", "inline");
  if (object.httpEtag) headers.set("ETag", object.httpEtag);
  return new Response(object.body, { headers });
}

async function dynamicSitemap(env) {
  const response = await listProducts(env);
  if (!response.ok) return new Response("Sitemap temporarily unavailable.", { status: 503 });
  const data = await response.json();
  const urls = new Set([
    "https://desiofficials.com/",
    "https://desiofficials.com/founder.html",
    "https://desiofficials.com/seller.html",
    "https://desiofficials.com/terms.html",
    "https://desiofficials.com/support.html"
  ]);
  const categories = new Set();
  for (const product of data.products || []) {
    if (product.slug) urls.add("https://desiofficials.com/products/" + encodeURIComponent(product.slug));
    if (product.category) categories.add(slugify(product.category));
    if (product.seller_slug) urls.add("https://desiofficials.com/s/" + encodeURIComponent(product.seller_slug));
  }
  for (const category of categories) {
    if (category) urls.add("https://desiofficials.com/category/" + encodeURIComponent(category));
  }
  const xml = value => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  const today = new Date().toISOString().slice(0, 10);
  const body = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    [...urls].sort().map(url => "  <url><loc>" + xml(url) + "</loc><lastmod>" + today + "</lastmod></url>").join("\n") +
    "\n</urlset>";
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=900"
    }
  });
}


/* =========================================
   DOI CUSTOMER SUPPORT
========================================= */
const SUPPORT_CATEGORIES = new Set(["orders","payments","membership","products","seller","returns_refunds","account","technical","general"]);

async function createSupportCase(request, env) {
  if (!checkOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  if (!await rateLimitRequest(request, env, "dai-support-case", 5, 3600)) return json({ error: "Too many support requests. Please try again later." }, 429);
  let body;
  try { body = await readJSON(request); } catch (error) { return json({ error: errorMessage(error) }, 400); }

  const session = await getCurrentUser(request, env).catch(() => null);
  let customerId = null;
  let name = cleanText(body.name, 100);
  let email = cleanText(body.email, 160).toLowerCase();
  if (session?.customerId) {
    const customer = await env.DB.prepare("SELECT id, full_name, email FROM customers WHERE id = ? LIMIT 1").bind(session.customerId).first();
    if (customer) {
      customerId = customer.id;
      name = customer.full_name || session.name || name;
      email = customer.email || session.email || email;
    }
  }

  const category = SUPPORT_CATEGORIES.has(String(body.category || "")) ? String(body.category) : "general";
  const subject = cleanText(body.subject, 120);
  const message = String(body.message || "").trim().slice(0, 3000);
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || subject.length < 4 || message.length < 15) {
    return json({ error: "Please provide your name, a valid email, a subject and a message of at least 15 characters." }, 400);
  }

  const id = "DO-" + randomString(12).toUpperCase();
  const now = new Date().toISOString();
  try {
    await env.DB.prepare(`
      INSERT INTO support_cases (
        id, customer_id, customer_name, customer_email, category,
        subject, message, status, priority, source, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', 'normal', 'website', ?, ?)
    `).bind(id, customerId, name, email, category, subject, message, now, now).run();
  } catch (error) { return databaseError(error); }
  return json({ success: true, case_id: id, status: "open", message: "Your support request has been received. Keep this case ID for reference." }, 201);
}


async function doiSiteKnowledge(env, requestUrl, question, currentPageHint = "/") {
  const origin = "https://desiofficials.com";
  let sitemapUrls = [];
  try {
    const sitemap = await dynamicSitemap(env);
    if (sitemap.ok) {
      const xml = await sitemap.text();
      sitemapUrls = [...xml.matchAll(/<loc>(https:\/\/desiofficials\.com[^<]+)<\/loc>/gi)]
        .map(match => match[1])
        .filter(value => { try { return new URL(value).origin === origin; } catch { return false; } })
        .slice(0, 160);
    }
  } catch (error) {
    console.error("DOI sitemap context unavailable:", String(error?.message || error));
  }
  const currentPage = (() => {
    const hint = String(currentPageHint || "/").slice(0, 240);
    if (!hint.startsWith("/") || hint.startsWith("//") || /[\r\n]/.test(hint)) return "/";
    try { const parsed = new URL(hint, origin); return parsed.origin === origin ? parsed.pathname + parsed.hash : "/"; }
    catch { return "/"; }
  })();
  const currentPath = currentPage.split("#")[0].split("?")[0] || "/";
  const corePaths = ["/", "/seller.html", "/terms.html", "/support.html", "/founder.html"];
  const sitemapPaths = sitemapUrls.map(value => { try { return new URL(value).pathname; } catch { return null; } })
    .filter(path => path && (path === "/" || /\.html?$/i.test(path)));
  const candidates = [...new Set([currentPath, ...corePaths, ...sitemapPaths])]
    .filter(path => path.startsWith("/") && !path.startsWith("//") && !path.includes(".."));
  const queryTerms = (String(question || "").toLowerCase().match(/[a-z0-9\u0900-\u097f]+/g) || []).filter(term => term.length > 2);
  const selectedPaths = candidates.map(path => ({
    path,
    score: queryTerms.reduce((score, term) => score + (path.toLowerCase().includes(term) ? 3 : 0), 0) +
      (path === currentPath ? 5 : 0) + (corePaths.includes(path) ? 1 : 0)
  })).sort((a,b) => b.score-a.score).slice(0, 12).map(item => item.path);
  const pages = [];
  if (env.ASSETS?.fetch) {
    const fetchedPages = await Promise.all(selectedPaths.map(async path => {
      try {
        const response = await env.ASSETS.fetch(new Request(origin + path, { method: "GET", headers: { "Accept": "text/html" } }));
        if (!response.ok || !/text\/html/i.test(response.headers.get("content-type") || "")) return null;
        let html = await response.text();
        const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || path;
        const text = html.replace(/<(script|style|noscript|svg|nav|footer|header)[^>]*>[\s\S]*?<\/\1>/gi, " ")
          .replace(/<\/(?:p|div|section|article|h[1-6]|li|br|tr)>/gi, "\n").replace(/<[^>]+>/g, " ")
          .replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
          .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
          .replace(/\s+/g, " ").trim();
        return text ? { path, title: title.replace(/<[^>]+>/g, "").slice(0,160), text: text.slice(0,2400) } : null;
      } catch (error) {
        console.error("DOI page context skipped:", path, String(error?.message || error));
        return null;
      }
    }));
    pages.push(...fetchedPages.filter(Boolean));
  }
  let products = [], articles = [];
  try {
    const [productResponse, articleResponse] = await Promise.all([
      listProducts(env),
      env.DB.prepare("SELECT title, slug, content FROM articles WHERE status = 'published' ORDER BY created_at DESC LIMIT 40").all()
    ]);
    const productData = await productResponse.json();
    products = (productData.products || []).filter(p => p.status === "live").map(p => ({
      name: String(p.name || "").slice(0,100), slug: String(p.slug || "").slice(0,100),
      category: String(p.category || "").slice(0,60), price: Number(p.price || 0),
      description: String(p.description || "").replace(/<[^>]*>/g," ").replace(/\s+/g," ").slice(0,320),
      sizes: Array.isArray(p.sizes) ? p.sizes.slice(0,12) : [],
      seller: String(p.seller_name || "").slice(0,80)
    })).slice(0,100);
    articles = (articleResponse.results || []).map(a => ({
      title: String(a.title || "").slice(0,140), slug: String(a.slug || "").slice(0,100),
      content: String(a.content || "").replace(/<[^>]*>/g," ").replace(/\s+/g," ").slice(0,500)
    }));
  } catch (error) {
    console.error("DOI catalogue/article context unavailable:", String(error?.message || error));
  }
  return JSON.stringify({
    currentPage, sitemapUrls: sitemapUrls.map(value => value.replace(origin,"")).slice(0,120),
    publicPages: pages, liveProducts: products, publishedArticles: articles
  }).slice(0,26000);
}

function doiProductSearch(catalogue, question) {
  const query = String(question || "").toLowerCase().normalize("NFKC");
  const stop = new Set(["the","and","for","are","you","your","show","find","with","this","that","what","which","available","product","products","price","size","stock","please","do","how","much","want","need","have","any","में","का","की","के","है","क्या","मुझे"]);
  const words = (query.match(/[a-z0-9\u0900-\u097f]+/g) || []).filter(word => word.length > 2 && !stop.has(word)).map(word => ({hoodies:"hoodie",tees:"tee",jackets:"jacket",shirts:"shirt",joggers:"jogger",trousers:"trouser",pants:"pant"}[word] || word));
  const rows = (catalogue || []).filter(product => product.status === "live").map(product => {
    const name = String(product.name || "").toLowerCase();
    const haystack = [product.name, product.category, product.description, product.seller_name].join(" ").toLowerCase();
    const score = words.reduce((total, word) => total + (haystack.includes(word) ? (name.includes(word) ? 4 : 1) : 0), 0);
    return { product, score };
  }).filter(row => !words.length || row.score > 0).sort((a, b) => b.score - a.score);
  return rows.slice(0, 5).map(row => row.product);
}

function doiKnowledgeReply(message) {
  const q = String(message || "").toLowerCase().normalize("NFKC").replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
  const has = (...terms) => terms.some(term => q.includes(term));
  if (!q) return null;
  if (/(^|\s)(hi|hello|hey)(\s|$)/.test(q) || has("namaste", "namaskar", "नमस्ते", "हेलो", "हाय", "राम राम")) {
    return "Namaste! Welcome to DO — DESI OFFICIALS. I’m DOI, your DO website guide. I can guide you with products, orders, UPI payments, membership, seller onboarding and account help. What would you like to know?";
  }
  if (has("thank", "thanks", "धन्यवाद", "शुक्रिया", "thx")) return "You’re welcome! Happy to help. Is there anything else about your DO experience I can guide you with?";
  if (has("bye", "goodbye", "see you", "अलविदा", "फिर मिलेंगे")) return "Thanks for visiting DO. Have a great day — you can open DOI again whenever you need help!";
  if (has("cod", "cash on delivery", "cash delivery")) return "DO checkout currently uses UPI-based payment; cash on delivery is not offered in this checkout flow. Follow the payment instructions displayed at checkout. For payment help, use the Payment / UTR topic on the Support page.";
  if (has("password", "otp", "upi pin", "pin share", "पासवर्ड", "ओटीपी")) return "For your safety, never share your password, OTP or UPI PIN with anyone — including DOI or DO support. DO will never need those details in chat.";
  if (has("track", "tracking", "where is my order", "order status", "मेरा ऑर्डर", "ऑर्डर कहाँ", "ऑर्डर ट्रैक")) return "To check an order, sign in with the account used at checkout and open Profile → Orders & Tracking. I can’t see private order records in this chat. If the order is missing or the status looks wrong, submit a support case at https://desiofficials.com/support.html.";
  if (has("cancel", "cancellation", "cancel order", "रद्द", "कैंसिल")) return "For an order cancellation, open Profile → Orders & Tracking and check the options shown for that order. If no cancellation option is available, send a request through https://desiofficials.com/support.html with your order details. Cancellation is not confirmed until the DO team reviews it.";
  if (has("refund", "money back", "पैसे वापस", "रिफंड")) return "Refund requests need review by the DO team. Please create a support case at https://desiofficials.com/support.html and include your order reference and a short explanation. DOI cannot approve or promise a refund.";
  if (has("upi", "utr", "payment", "paid", "payment failed", "qr", "पेमेंट", "भुगतान", "यूपीआई")) return "DO checkout currently uses UPI-based payment. Follow the payment instructions shown for your order and enter the exact details requested. If money was debited but the order is not updated, do not pay repeatedly; submit a Payment / UTR support case at https://desiofficials.com/support.html. DOI cannot verify payments.";
  if (has("membership", "member plan", "join the do", "₹99", "₹499", "₹999", "सदस्यता", "मेंबरशिप")) return "DO membership options currently include ₹99 for 1 month, ₹499 for 6 months and ₹999 for 12 months. Check the Membership Plans section on the website for the current benefits and checkout instructions. If a membership payment is not reflected, contact support with your payment reference.";
  if (has("seller", "sell on do", "become a seller", "vendor", "स्टोर खोल", "सेलर")) return "Interested in selling on DO? Open the “Sell on DO” section and follow the seller onboarding steps. DO provides a platform for discovery and promotion; sellers are responsible for packing and shipping their own orders. For onboarding help, choose Seller Support at https://desiofficials.com/support.html.";
  if (has("shipping", "delivery", "courier", "dispatch", "शिपिंग", "डिलीवरी", "कूरियर")) return "Delivery and dispatch are handled by the seller for marketplace orders. Check the order details and tracking information in your account. If tracking is unavailable or you need help with a delivery issue, submit a support case with the order reference.";
  if (has("what products", "which products", "show products", "list products", "product catalogue", "available products", "products under", "price of", "how much is", "stock of", "is this product", "is it available")) return null;
  if (has("product", "size", "colour", "color", "stock", "available", "price", "प्रोडक्ट", "साइज़", "कीमत")) return "Browse the Shop section and open a product page to check its current images, description, price, sizes and options. Availability can change, so the product page is the source of truth. If you tell me the product name, I can try to find its public listing.";
  if (has("account", "login", "sign in", "signup", "sign up", "google", "लॉगिन", "अकाउंट")) return "Use the Profile / account option on the website to sign in or manage your account. If sign-in is not working, try again with the same method used when creating the account. For an unresolved issue, submit an Account / Login support case.";
  if (has("contact", "email", "instagram", "support team", "कॉन्टैक्ट", "संपर्क")) return "You can reach the DO support desk through the form at https://desiofficials.com/support.html. Choose the closest topic and include a clear description. Please never include passwords, OTPs or UPI PINs.";
  if (has("return", "exchange", "replace", "wrong item", "damaged", "size exchange", "वापसी", "बदलना")) return "Need a return or exchange? Eligibility depends on the order and the applicable listing terms, so I can’t confirm it in chat. Open your order details and contact the DO team through the Support page with the order reference and a brief description.";
  if (has("card", "credit card", "debit card", "net banking")) return "The current DO checkout flow guides customers through UPI-based payment. Please use the payment method shown on the checkout screen and never send payment credentials in chat.";
  if (has("theme", "colour theme", "color theme", "layout", "style")) return "You can personalise the storefront using the palette icon in the top navigation. Choose a colour theme or store layout; this changes the appearance, not product availability.";
  if (has("unique do", "unique collection", "one of one", "one-of-one")) return "Unique DO is DO’s special one-of-one collection experience. Open Unique DO from the main menu to explore its featured pieces and read the details shown on each listing. The individual listing is the source of truth for its current availability and terms.";
  if (has("career", "job", "work with do", "collaborate", "vacancy")) return "Want to work or collaborate with DO? Open Careers from the main menu and complete the application form. Share accurate details about your skills and interests for the DO team to review.";
  if (has("shop", "seller store", "storefront", "find seller", "seller shops")) return "Explore the Shop section to browse products and categories. Open a seller name or shop link to view its public storefront where available. Marketplace sellers handle their own packing and dispatch.";
  if (has("360", "360°", "product view", "product analysis")) return "Some product experiences may offer additional imagery or interactive views. Open the product page and use the viewing controls shown there; not every listing has a 360° view.";
  if (has("what is do", "about do", "desi officials", "who are you", "आप कौन", "do kya hai")) return "DO stands for DESI OFFICIALS — an independent Indian fashion and marketplace platform based in Jaipur. It brings together DO’s fashion identity and discovery for independent sellers. DOI guides visitors with store navigation, products, membership, orders and support.";
  return null;
}

let doiRateLimitSchemaReady = null;

async function ensureDOIRateLimitSchema(env) {
  if (!env.DB) throw new Error("DOI database binding is unavailable.");
  if (!doiRateLimitSchemaReady) {
    doiRateLimitSchemaReady = env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS rate_limit_events (
        bucket_key TEXT PRIMARY KEY,
        window_start INTEGER NOT NULL,
        request_count INTEGER NOT NULL DEFAULT 0
      )
    `).run().catch(error => {
      doiRateLimitSchemaReady = null;
      throw error;
    });
  }
  await doiRateLimitSchemaReady;
}

async function supportChat(request, env) {
  if (!checkOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  try {
    await ensureDOIRateLimitSchema(env);
  } catch (error) {
    console.error("DOI rate-limit storage unavailable:", String(error?.message || error));
    return json({ error: "DOI is temporarily unavailable. Please try again shortly." }, 503);
  }
  if (!await rateLimitRequest(request, env, "doi-support-chat", 20, 600)) return json({ error: "Please wait a moment before sending another message." }, 429);
  let body;
  try { body = await readJSON(request); } catch (error) { return json({ error: errorMessage(error) }, 400); }
  const messages = Array.isArray(body.messages) ? body.messages.slice(-10) : [];
  const cleanMessages = messages.filter(item => item && ["user","assistant"].includes(item.role) && typeof item.content === "string")
    .map(item => ({ role:item.role, content:item.content.trim().slice(0,1200) })).filter(item => item.content);
  if (!cleanMessages.length || cleanMessages[cleanMessages.length - 1].role !== "user") return json({ error:"Send a message to start the conversation." },400);
  const latestQuestion = cleanMessages[cleanMessages.length - 1].content;
  const interpretedQuestion = resolveDOIQuestion(latestQuestion, cleanMessages);
  if (!isDOICustomerQuery(interpretedQuestion)) return json({ success:true, ai_enabled:false, independent:true, engine:"doi-local-core", engine_version:"1.3.0", intent:"out_of_scope", needs_human:false, reply:"I can help with DO products, orders, payments, memberships and website support. What do you need help with?" });
  const productIntent = /\b(product|products|hoodies?|tees?|t.?shirts?|jackets?|shirts?|joggers?|trousers?|pants?|clothes|clothing|apparel|size|colour|color|stock|catalogue|catalog|price|प्रोडक्ट|कपड़े|कीमत|साइज़)\b/i.test(interpretedQuestion)
    || /(?:show|find|search|looking for|available|price|cost|how much|what do you sell|दिखाओ|खोजो|कीमत)/i.test(interpretedQuestion);
  if (productIntent) {
    try {
      const catalogueResponse = await listProducts(env);
      const catalogue = (await catalogueResponse.json()).products || [];
      const matches = doiProductSearch(catalogue, interpretedQuestion);
      if (matches.length) {
        const lines = matches.map(product => {
          const price = Number(product.price || 0);
          const sizes = Array.isArray(product.sizes) && product.sizes.length ? " · Sizes: " + product.sizes.join(", ") : "";
          const seller = product.seller_name ? " · By " + String(product.seller_name).slice(0,60) : "";
          const link = product.slug ? "https://desiofficials.com/products/" + encodeURIComponent(product.slug) : "https://desiofficials.com/#/shop";
          return "• " + String(product.name || "DO product").slice(0,100) + (price ? " — ₹" + price.toLocaleString("en-IN") : "") + sizes + seller + "\n" + link;
        });
        return json({ success:true, ai_enabled:false, independent:true, engine:"doi-local-core", knowledge_base:true, needs_human:false,
          reply:"Here are matching DO products:\n" + lines.slice(0,3).join("\n") + "\n[Browse all products](https://desiofficials.com/#/shop)." });
      }
      const queryWords = interpretedQuestion.match(/[a-z0-9\u0900-\u097f]{3,}/gi) || [];
      if (queryWords.length > 2) return json({ success:true, ai_enabled:false, independent:true, engine:"doi-local-core", knowledge_base:true, needs_human:false,
        reply:"I couldn’t find that product. Try another name or [browse the shop](https://desiofficials.com/#/shop)." });
    } catch (error) { console.error("DOI product lookup failed:", String(error?.message || error)); }
  }
  // Answer common, well-defined questions immediately. Do not make greetings,
  // order guidance, payment guidance or membership help depend on page crawling.
  const quickLocal = answerDOIQuestion({
    question: interpretedQuestion,
    context: { currentPage: String(body.page || "/").slice(0, 240), timeZone: String(body.timeZone || "UTC").slice(0, 80) },
    messages: cleanMessages
  });
  if (quickLocal.answer) return json({
    success:true, ai_enabled:false, independent:true, engine:"doi-local-core", engine_version:quickLocal.engine,
    intent:quickLocal.intent, confidence:quickLocal.confidence, sources:quickLocal.sources, knowledge_base:true,
    needs_human:quickLocal.needsHuman, reply:quickLocal.answer
  });

  let publicKnowledge = "{}";
  try { publicKnowledge = await doiSiteKnowledge(env, request.url, interpretedQuestion, body.page || "/"); }
  catch (error) { console.error("DOI public site knowledge lookup failed:", String(error?.message || error)); }
  let context = {};
  try { context = JSON.parse(publicKnowledge); } catch { context = {}; }
  const local = answerDOIQuestion({ question:interpretedQuestion, context, messages:cleanMessages });
  if (local.answer) return json({
    success:true, ai_enabled:false, independent:true, engine:"doi-local-core", engine_version:local.engine,
    intent:local.intent, confidence:local.confidence, sources:local.sources, knowledge_base:true,
    needs_human:local.needsHuman, reply:local.answer
  });
  const knowledgeReply = doiKnowledgeReply(interpretedQuestion);
  if (knowledgeReply) return json({ success:true, ai_enabled:false, independent:true, engine:"doi-local-core", knowledge_base:true, needs_human:false, reply:knowledgeReply });
  return json({ success:true, ai_enabled:false, independent:true, engine:"doi-local-core", knowledge_base:true, needs_human:true,
    reply:"I’m not sure about that. Please [contact DO support](https://desiofficials.com/support.html) and the team can help." });
}

async function adminSupportCases(env, url) {
  const status = url.searchParams.get("status");
  const allowed = new Set(["open","in_progress","waiting_customer","resolved","closed"]);
  if (status && !allowed.has(status)) return json({ error: "Invalid support status filter." }, 400);
  const query = status
    ? env.DB.prepare("SELECT id, customer_id, customer_name, customer_email, category, subject, message, status, priority, source, admin_note, created_at, updated_at FROM support_cases WHERE status = ? ORDER BY created_at DESC LIMIT 200").bind(status)
    : env.DB.prepare("SELECT id, customer_id, customer_name, customer_email, category, subject, message, status, priority, source, admin_note, created_at, updated_at FROM support_cases ORDER BY created_at DESC LIMIT 200");
  const result = await query.all();
  return json({ cases: result.results || [] });
}

async function updateSupportCase(request, env, id) {
  if (!/^[A-Za-z0-9_-]{8,60}$/.test(id)) return json({ error: "Invalid support case ID." }, 400);
  let body;
  try { body = await readJSON(request); } catch (error) { return json({ error: errorMessage(error) }, 400); }
  const status = String(body.status || "");
  const priority = String(body.priority || "");
  const note = body.admin_note === undefined ? undefined : String(body.admin_note).trim().slice(0, 1000);
  const validStatuses = new Set(["open","in_progress","waiting_customer","resolved","closed"]);
  const validPriorities = new Set(["low","normal","high"]);
  if (!validStatuses.has(status) && !validPriorities.has(priority) && note === undefined) return json({ error: "No valid support-case update was supplied." }, 400);
  const existing = await env.DB.prepare("SELECT id FROM support_cases WHERE id = ? LIMIT 1").bind(id).first();
  if (!existing) return json({ error: "Support case not found." }, 404);
  await env.DB.prepare(`
    UPDATE support_cases SET
      status = COALESCE(?, status),
      priority = COALESCE(?, priority),
      admin_note = CASE WHEN ? = 1 THEN ? ELSE admin_note END,
      updated_at = ?
    WHERE id = ?
  `).bind(validStatuses.has(status) ? status : null, validPriorities.has(priority) ? priority : null,
    note === undefined ? 0 : 1, note === undefined ? null : note, new Date().toISOString(), id).run();
  return json({ success: true, case_id: id });
}

async function handleRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === "/sitemap.xml" && method === "GET") { await ensureDOSchema(env); return dynamicSitemap(env); }

  if (["GET", "HEAD"].includes(method) &&
      (/^\/products\/[a-z0-9-]+$/i.test(path) ||
       /^\/s\/[a-z0-9-]+$/i.test(path) ||
       /^\/category\/[a-z0-9-]+$/i.test(path))) {
    const indexUrl = new URL("/index.html", url);
    return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
  }

  if (path.startsWith("/media/seller/")) return serveSellerMedia(request, env, path);

  /* Product studio and the old studio stub are for DO administrators only. */
  if (STUDIO_PATHS.has(path)) {
    return studioGate(request, env);
  }

  if (path.startsWith("/api/") || path.startsWith("/auth/")) {
    await ensureDOSchema(env);
  }

  const shopMatch = path.match(/^\/api\/shops\/([^/]+)$/);
  if (shopMatch && method === "GET") {
    try { return await publicShop(env, decodeURIComponent(shopMatch[1])); } catch (error) { return databaseError(error); }
  }

  if (path === "/api/maps/nearby" && method === "GET") {
    try { return await publicNearbyClothingPlaces(env, url); } catch (error) {
      return json({ error: "Nearby public map listings are temporarily unavailable." }, 502, { "Cache-Control": "no-store" });
    }
  }

  if (path === "/api/maps/stores" && method === "GET") {
    try { return await publicMapStores(env, url); } catch (error) { return databaseError(error); }
  }

  if (path === "/api/terms" && method === "GET") {
    return json({ version: TERMS_VERSION, url: "/terms.html", business: "Desi Officials" });
  }

  if (path.startsWith("/api/seller/") || path === "/api/seller") {
    return handleSellerRoute(request, env, path, method);
  }

  /* Probe optional Unique DO turntable assets without exposing browser-side 404s. */
  if (path.startsWith("/assets/images/unique1/frame-") && path.endsWith(".webp") && method === "HEAD") {
    const asset = await env.ASSETS.fetch(request);
    return new Response(null, {
      status: 200,
      headers: {
        "X-DO-Frame-Present": asset.ok ? "true" : "false",
        "Cache-Control": "no-store"
      }
    });
  }

  /* HEALTH CHECK */

  if (path === "/api/status" && method === "GET") {
    return json({ status: "ok" });
  }

  if (path === "/api/careers/apply" && method === "POST") {
    return submitCareerApplication(request, env);
  }

  /* GOOGLE AUTHENTICATION */

  if (path === "/auth/google" && method === "GET") {
    return googleLogin(request, env);
  }

  if (
    path === "/auth/google/callback" &&
    method === "GET"
  ) {
    return googleCallback(request, env);
  }

  /* CURRENT USER */

  if (path === "/api/me" && method === "GET") {
    await ensureCustomerMetricsSchema(env);
    const user = await getCurrentUser(request, env);

    if (!user) {
      return json({
        authenticated: false
      }, 401);
    }

    let memberId = null;
    try {
      const row = await env.DB.prepare("SELECT member_id, full_name, email, login_count, visit_count FROM customers WHERE id = ?").bind(user.customerId).first();
      memberId = row?.member_id || null;
      user.name = row?.full_name || user.name;
      user.email = row?.email || user.email;
      user.loginCount = Number(row?.login_count || 0);
      user.visitCount = Number(row?.visit_count || 0);
    } catch { /* member ID is optional in this response */ }

    return json({
      authenticated: true,
      user: {
        customerId: user.customerId,
        email: user.email,
        name: user.name,
        picture: user.picture,
        memberId,
        loginCount: Number(user.loginCount || 0),
        visitCount: Number(user.visitCount || 0),
        role: env.ADMIN_EMAILS && isAdmin(user.email, env)
          ? "admin"
          : "customer"
      }
    });
  }

  /* One count per authenticated browser tab session. */
  if (path === "/api/visit" && method === "POST") {
    if (!checkOrigin(request)) return json({ error: "Invalid request origin." }, 403);
    const auth = await requireCustomer(request, env);
    if (auth.error) return auth.error;
    await ensureCustomerMetricsSchema(env);
    await env.DB.prepare(
      "UPDATE customers SET visit_count = COALESCE(visit_count, 0) + 1, last_visit_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(auth.user.customerId).run();
    return json({ success: true });
  }

  /* LOGOUT */

  if (path === "/auth/logout" && method === "POST") {
    if (!checkOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    return new Response(null, {
      status: 204,
      headers: {
        "Set-Cookie": clearCookie(SESSION_COOKIE)
      }
    });
  }

  /* =====================================
     DO MEMBERSHIP API
  ===================================== */

  if (
    path === "/api/membership" &&
    method === "GET"
  ) {
    return getDOMembership(request, env);
  }

  if (
    path === "/api/membership/join" &&
    method === "POST"
  ) {
    if (!checkOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    return joinDO(request, env);
  }

  /* DO MEMBERSHIP PAID PLANS (UPI) */

  if (
    path === "/api/membership/plans" &&
    method === "GET"
  ) {
    return getMembershipPlans(env);
  }

  if (
    path === "/api/membership/pay" &&
    method === "POST"
  ) {
    if (!checkOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    return submitMembershipPayment(request, env);
  }


  if (path === "/api/checkout-config" && method === "GET") {
    return getCheckoutConfig(env);
  }

  /* STORE CHECKOUT / ORDER ROUTES */

  if (path === "/api/order/lookup" && method === "POST") {
    if (!checkOrigin(request)) return json({ error: "Invalid request origin." }, 403);
    return lookupStoreOrder(request, env);
  }

  if (path === "/api/order" && method === "POST") {
    if (!checkOrigin(request)) {
      return json({ error: "Invalid request origin." }, 403);
    }
    return createStoreOrder(request, env);
  }

  if (path === "/api/order/pay" && method === "POST") {
    if (!checkOrigin(request)) {
      return json({ error: "Invalid request origin." }, 403);
    }
    return submitStoreOrderPayment(request, env);
  }

  if (path === "/api/order/cancel" && method === "POST") {
    if (!checkOrigin(request)) return json({ error: "Invalid request origin." }, 403);
    return cancelStoreOrder(request, env);
  }

  const storeOrderMatch = path.match(/^\/api\/order\/([^/]+)$/);
  if (storeOrderMatch && method === "GET") {
    let orderId;
    try {
      orderId = decodeURIComponent(storeOrderMatch[1]);
    } catch {
      return json({ error: "Invalid order ID." }, 400);
    }
    return getStoreOrder(env, orderId);
  }

  /* DOI customer support — public chat, case creation and private case history. */
  if (path === "/api/support/chat" && method === "POST") return supportChat(request, env);
  if (path === "/api/support/cases" && method === "POST") return createSupportCase(request, env);
  if (path === "/api/support/cases" && method === "GET") {
    const auth = await requireCustomer(request, env);
    if (auth.error) return auth.error;
    const result = await env.DB.prepare("SELECT id, category, subject, status, priority, created_at, updated_at FROM support_cases WHERE customer_id = ? ORDER BY created_at DESC LIMIT 50").bind(auth.user.customerId).all();
    return json({ cases: result.results || [] });
  }

  /* PUBLIC PRODUCTS */

  if (path === "/api/products" && method === "GET") {
    return listProducts(env);
  }

  if (
    path.startsWith("/api/products/") &&
    method === "GET"
  ) {
    let slug;

    try {
      slug = decodeURIComponent(
        path.slice("/api/products/".length)
      );
    } catch {
      return json({
        error: "Invalid product slug."
      }, 400);
    }

    return getProduct(env, slug);
  }

  /* PLACE BID */

  if (path === "/api/bids" && method === "POST") {
    if (!checkOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    return placeBid(request, env);
  }

  /* CUSTOMER BID HISTORY */

  if (path === "/api/my-bids" && method === "GET") {
    const auth = await requireCustomer(request, env);

    if (auth.error) return auth.error;

    return getMyBids(
      env,
      auth.user.customerId
    );
  }

  /* PUBLIC ARTICLES */

  if (path === "/api/articles" && method === "GET") {
    return listArticles(env);
  }

  if (
    path.startsWith("/api/articles/") &&
    method === "GET"
  ) {
    let slug;

    try {
      slug = decodeURIComponent(
        path.slice("/api/articles/".length)
      );
    } catch {
      return json({
        error: "Invalid article slug."
      }, 400);
    }

    return getArticle(env, slug);
  }

  /* ADMIN ROUTES */

  if (path.startsWith("/api/admin/")) {
    const auth = await requireAdmin(request, env);
    if (!auth.error) {
      const sellerAdmin = await handleAdminSellerRoute(request, env, path, method, auth.user);
      if (sellerAdmin) return sellerAdmin;
    }

    if (auth.error) return auth.error;

    if (
      method !== "GET" &&
      !checkOrigin(request)
    ) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    if (path === "/api/admin/media" && method === "POST") {
      if (!env.DO_MEDIA) return json({ error: "DO image storage is not connected. Add the DO_MEDIA R2 binding, then retry." }, 503);
      const requestBytes = Number(request.headers.get("Content-Length") || 0);
      if (requestBytes > 9 * 1024 * 1024) return json({ error: "Each product photo must be 8 MB or smaller." }, 413);
      const form = await request.formData();
      const file = form.get("image");
      if (!(file instanceof File) || !file.size) return json({ error: "Choose a product image to upload." }, 400);
      if (file.size > 8 * 1024 * 1024) return json({ error: "Each product photo must be 8 MB or smaller." }, 413);
      const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
      const ext = extensions[file.type];
      if (!ext) return json({ error: "Use a JPG, PNG, WebP or AVIF image." }, 415);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
      const isWebp = String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
      const isAvif = String.fromCharCode(...bytes.slice(4, 12)).includes("ftypavif") || String.fromCharCode(...bytes.slice(4, 12)).includes("ftypavis");
      if (!(file.type === "image/jpeg" && isJpeg || file.type === "image/png" && isPng || file.type === "image/webp" && isWebp || file.type === "image/avif" && isAvif)) return json({ error: "The selected file does not match its image type." }, 415);
      const key = "official-products/" + randomString(20) + "." + ext;
      try {
        await env.DO_MEDIA.put(key, bytes, {
          httpMetadata: { contentType: file.type, cacheControl: "public, max-age=31536000, immutable" },
          customMetadata: { purpose: "official-product-image" }
        });
      } catch (error) {
        console.error("Official product image upload failed:", error);
        return json({ error: "Product image storage failed. Check the DO_MEDIA R2 binding and try again." }, 503);
      }
      return json({ success: true, url: "/media/" + key, size: file.size, type: file.type }, 201);
    }

    if (
      path === "/api/admin/overview" &&
      method === "GET"
    ) {
      return adminOverview(env);
    }

    if (path === "/api/admin/support/cases" && method === "GET") return adminSupportCases(env, url);
    const supportCaseMatch = path.match(/^\/api\/admin\/support\/cases\/([^/]+)$/);
    if (supportCaseMatch && method === "PATCH") {
      let supportId;
      try { supportId = decodeURIComponent(supportCaseMatch[1]); }
      catch { return json({ error: "Invalid support case ID." }, 400); }
      return updateSupportCase(request, env, supportId);
    }

    if (path === "/api/admin/intelligence" && method === "GET") {
      return adminIntelligence(env);
    }

    if (
      path === "/api/admin/customers" &&
      method === "GET"
    ) {
      return adminCustomers(env);
    }

    if (
      path === "/api/admin/bids" &&
      method === "GET"
    ) {
      return adminBids(env);
    }

    if (
      path === "/api/admin/products" &&
      method === "GET"
    ) {
      return adminProducts(env);
    }

    if (
      path === "/api/admin/products" &&
      method === "POST"
    ) {
      return createProduct(request, env);
    }

    const productMatch = path.match(
      /^\/api\/admin\/products\/([^/]+)$/
    );

    if (productMatch) {
      let id;

      try {
        id = decodeURIComponent(productMatch[1]);
      } catch {
        return json({
          error: "Invalid product ID."
        }, 400);
      }

      if (
        method === "PUT" ||
        method === "PATCH"
      ) {
        return updateProduct(request, env, id);
      }

      if (method === "DELETE") {
        return deleteProduct(env, id);
      }
    }

    if (
      path === "/api/admin/articles" &&
      method === "GET"
    ) {
      return adminArticles(env);
    }

    if (
      path === "/api/admin/articles" &&
      method === "POST"
    ) {
      return createArticle(
        request,
        env,
        auth.user.email
      );
    }

    const articleMatch = path.match(
      /^\/api\/admin\/articles\/([^/]+)$/
    );

    if (articleMatch) {
      let id;

      try {
        id = decodeURIComponent(articleMatch[1]);
      } catch {
        return json({
          error: "Invalid article ID."
        }, 400);
      }

      if (
        method === "PUT" ||
        method === "PATCH"
      ) {
        return updateArticle(request, env, id);
      }

      if (method === "DELETE") {
        return deleteArticle(env, id);
      }
    }

    /* STORE ORDER REVIEW */
    if (path === "/api/admin/orders" && method === "GET") {
      return adminStoreOrders(env);
    }

    const storeAdminOrderMatch = path.match(/^\/api\/admin\/orders\/([^/]+)$/);
    if (storeAdminOrderMatch && method === "POST") {
      let id;
      try {
        id = decodeURIComponent(storeAdminOrderMatch[1]);
      } catch {
        return json({ error: "Invalid order ID." }, 400);
      }
      return decideStoreOrder(request, env, id, auth.user.email);
    }

    /* MEMBERSHIP PAYMENT APPROVAL */

    if (
      path === "/api/admin/membership-payments" &&
      method === "GET"
    ) {
      return adminMembershipPayments(env);
    }

    const paymentMatch = path.match(
      /^\/api\/admin\/membership-payments\/([^/]+)$/
    );

    if (paymentMatch && method === "POST") {
      let id;

      try {
        id = decodeURIComponent(paymentMatch[1]);
      } catch {
        return json({
          error: "Invalid payment ID."
        }, 400);
      }

      return decideMembershipPayment(request, env, id);
    }

    return json({
      error: "Admin API route not found."
    }, 404);
  }

  /* UNKNOWN API ROUTES */

  if (path.startsWith("/api/")) {
    return json({
      error: "API endpoint not found.",
      path
    }, 404);
  }

  /* STATIC WEBSITE */

  return env.ASSETS.fetch(request);
}

/* =========================================
   WORKER ENTRY POINT
========================================= */

function addSecurityHeaders(request, response) {
  const headers = new Headers(response.headers);
  const url = new URL(request.url);
  const path = url.pathname;
  headers.set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com; img-src 'self' data: https: blob:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://accounts.google.com https://oauth2.googleapis.com https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self' https://accounts.google.com");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=(self)");
  headers.set("X-Permitted-Cross-Domain-Policies", "none");
  headers.set("X-DNS-Prefetch-Control", "off");
  headers.set("Origin-Agent-Cluster", "?1");
  headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");

  if (url.protocol === "https:") {
    headers.set("Strict-Transport-Security", "max-age=31536000");
  }

  const privatePath = path.startsWith("/api/") ||
    path.startsWith("/auth/") ||
    path === "/admin" ||
    path.startsWith("/admin/") ||
    path === "/admin.html" ||
    path === "/studio" ||
    path.startsWith("/studio/");
  if (privatePath) {
    headers.set("Cache-Control", "no-store, private");
    headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }

  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(expireStaleStoreOrders(env).catch(error => {
      console.error("Scheduled order expiry failed:", error);
    }));
  },
  async fetch(request, env) {
    let response;
    try {
      response = await handleRequest(request, env);
    } catch (error) {
      console.error("Worker error:", error);
      const path = new URL(request.url).pathname;
      response = path.startsWith("/api/")
        ? json({ error: "Internal server error." }, 500)
        : new Response("Something went wrong. Please try again.", { status: 500 });
    }
    return addSecurityHeaders(request, response);
  }
};

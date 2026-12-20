/**
 * DAI — Desi Artificial Intelligence
 * Foundation policy engine. This module does not access the database or execute
 * business actions. It validates proposed tool calls before a future adapter
 * is allowed to execute them.
 *
 * Keep this module provider-independent and free of secrets.
 */

export const DAI_VERSION = "0.1.0";

export const DAI_ROLES = Object.freeze([
  "customer",
  "seller",
  "admin",
  "system"
]);

/**
 * Tool catalogue is intentionally allow-listed.
 * "approval": "none" is reserved for read-only operations.
 * Mutating operations must use "human".
 */
export const DAI_TOOL_POLICY = Object.freeze({
  search_products: Object.freeze({
    roles: ["customer", "seller", "admin"],
    approval: "none",
    mutation: false
  }),
  get_my_orders: Object.freeze({
    roles: ["customer"],
    approval: "none",
    mutation: false
  }),
  get_seller_orders: Object.freeze({
    roles: ["seller"],
    approval: "none",
    mutation: false
  }),
  get_business_summary: Object.freeze({
    roles: ["admin"],
    approval: "none",
    mutation: false
  }),
  prepare_product_draft: Object.freeze({
    roles: ["seller", "admin"],
    approval: "none",
    mutation: false
  }),
  create_support_case: Object.freeze({
    roles: ["customer", "seller", "admin"],
    approval: "none",
    mutation: true,
    effect: "creates_support_record"
  }),
  request_order_cancellation: Object.freeze({
    roles: ["customer", "admin"],
    approval: "human",
    mutation: true,
    effect: "may_change_order_state"
  }),
  approve_payment: Object.freeze({
    roles: ["admin"],
    approval: "human",
    mutation: true,
    effect: "financial"
  }),
  issue_refund: Object.freeze({
    roles: ["admin"],
    approval: "human",
    mutation: true,
    effect: "financial"
  }),
  change_payment_settings: Object.freeze({
    roles: ["admin"],
    approval: "human",
    mutation: true,
    effect: "financial_configuration"
  }),
  delete_customer_data: Object.freeze({
    roles: ["admin"],
    approval: "human",
    mutation: true,
    effect: "destructive"
  })
});

const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/;
const SAFE_TOOL = /^[a-z][a-z0-9_]{1,63}$/;

export function normalizeDAIActor(actor) {
  if (!actor || typeof actor !== "object") {
    return { authenticated: false, role: "anonymous", customerId: null };
  }

  const role = DAI_ROLES.includes(actor.role) ? actor.role : "anonymous";
  const customerId = typeof actor.customerId === "string" &&
    SAFE_ID.test(actor.customerId) ? actor.customerId : null;

  return {
    authenticated: Boolean(customerId && role !== "system"),
    role,
    customerId
  };
}

/**
 * A model may suggest a tool, but it cannot grant itself permission.
 * The server must pass the actor from a verified session, never from model text.
 */
export function authorizeDAITool(actorInput, toolName, options = {}) {
  const actor = normalizeDAIActor(actorInput);

  if (!SAFE_TOOL.test(String(toolName || ""))) {
    return { allowed: false, reason: "invalid_tool_name" };
  }

  const policy = DAI_TOOL_POLICY[toolName];
  if (!policy) {
    return { allowed: false, reason: "tool_not_allowlisted" };
  }

  if (!actor.authenticated || !policy.roles.includes(actor.role)) {
    return { allowed: false, reason: "role_not_authorized" };
  }

  if (policy.approval === "human" && options.humanApproved !== true) {
    return {
      allowed: false,
      reason: "human_approval_required",
      approvalRequired: true
    };
  }

  return {
    allowed: true,
    tool: toolName,
    mutation: policy.mutation,
    effect: policy.effect || "read_only",
    approvalRequired: policy.approval === "human"
  };
}

/**
 * Produces a minimal audit event. Do not put prompts, access tokens,
 * full customer records, addresses, UPI identifiers or payment secrets here.
 */
export function createDAIAuditEvent({
  actor,
  toolName,
  outcome,
  reason = null,
  requestId = null,
  timestamp = new Date().toISOString()
} = {}) {
  const safeActor = normalizeDAIActor(actor);
  const safeOutcome = ["allowed", "blocked", "completed", "failed"].includes(outcome)
    ? outcome
    : "failed";

  return Object.freeze({
    version: DAI_VERSION,
    timestamp,
    requestId: typeof requestId === "string" && SAFE_ID.test(requestId)
      ? requestId
      : null,
    actorRole: safeActor.role,
    actorId: safeActor.customerId,
    tool: SAFE_TOOL.test(String(toolName || "")) ? toolName : "unknown",
    outcome: safeOutcome,
    reason: typeof reason === "string" ? reason.slice(0, 120) : null
  });
}

/**
 * DAI must not infer a successful business action from a model response.
 * Only a trusted adapter may return a completed result after its database
 * operation has succeeded.
 */
export function formatDAIResult({ success, message, data = null } = {}) {
  return {
    success: success === true,
    message: typeof message === "string"
      ? message.slice(0, 1000)
      : "The operation could not be confirmed.",
    data: success === true ? data : null
  };
}

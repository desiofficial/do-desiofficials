# DOI — Desi Artificial Intelligence

Status: Foundation scaffold, not yet connected to live business operations.

## Purpose

DOI is intended to become the permission-controlled intelligence and operations assistant for Desi Officials. It will serve customers, sellers and administrators through one modular system.

## Current files

- `core.js`: provider-independent policy engine. It normalizes a server-authenticated actor, checks a fixed tool allow-list, requires human approval for sensitive actions, and creates minimal audit events.
- This module deliberately does not connect to D1, R2, UPI, customer records, or an AI provider.

## Non-negotiable security rules

1. The actor must come from the existing verified DO session. Never accept a role, customer ID, or admin claim supplied by the model or browser.
2. The model may propose a tool call; server code authorizes it independently.
3. Customer and seller data access must be scoped to the authenticated owner.
4. Financial, destructive, account, payment-configuration, refund, and order-state actions require explicit human approval.
5. Never place secrets, UPI identifiers, access tokens, full addresses, or full customer records in model prompts or audit logs.
6. DOI must report a business action as complete only after the trusted adapter confirms the database operation.
7. AI provider keys must remain server-side as Cloudflare Worker secrets.

## Implementation sequence

### Stage 1 — Secure foundation
- Add unit tests for role boundaries and approval requirements.
- Add authenticated Worker routes using existing session helpers.
- Add rate limits and request-size limits.
- Add a D1 audit table through a new migration only after checking applied migration history.

### Stage 2 — Read-only tools
- Product search using the existing public product query logic.
- Customer's own orders only.
- Seller's own orders only.
- Admin business summary using existing verified business-intelligence queries.

### Stage 3 — Model adapter
- Select a supported AI provider and configure its secret in Cloudflare.
- Send only the minimum data needed for each task.
- Validate every proposed tool call against `core.js`.
- Add timeouts, token limits, rate limits, and safe fallback responses.

### Stage 4 — Approved workflows
- Support-case creation.
- Product draft preparation.
- Order cancellation request workflow.
- Human-reviewed payment and refund workflows.

### Stage 5 — Operations
- Scheduled health checks, alerts, reporting and carefully scoped automation.

## Current limitations

This scaffold is not a chatbot and does not yet perform live actions. It is the security boundary that future DOI tools must pass through. No AI provider, database migration, payment workflow, or live Worker route is changed by this commit.


## Customer support executive (added 2026-12-17)

- `/support.html` is the customer-facing DOI support page, linked from the storefront footer.
- `POST /api/support/chat` provides a guarded support conversation. It uses a configured Cloudflare Workers AI binding (`env.AI`) when present, or an OpenAI-compatible API key stored as the Worker secret `DOI_API_KEY`. An optional `DOI_MODEL` variable selects the model.
- `POST /api/support/cases` stores support requests in D1. Guest cases require name and email; signed-in cases take identity from the verified DO session.
- Customers can list their own account-linked cases through `GET /api/support/cases`.
- Admins can review cases through `GET /api/admin/support/cases` and update status, priority and internal notes through `PATCH /api/admin/support/cases/:id`. The inbox is integrated into the existing Admin Control Room.
- The support-case table is included in the Worker schema bootstrap and in migration `0012_dai_support_cases.sql`.
- Rate limits are applied to chat and case creation. Payment, refund, cancellation and account actions are not performed by the chat model.

### Activation and availability boundary

The support page and ticket storage are implemented, but generative AI is not active until a provider is configured. No AI binding or paid API key has been added to Wrangler, and no paid provider usage has been enabled. To activate model replies, the owner must deliberately configure a Cloudflare AI binding or set the `DOI_API_KEY` Worker secret (and optionally `DOI_MODEL`). Without a provider, DOI returns an honest fallback and customers can still submit support cases. This is not yet a guarantee of staffed 24/7 human response.

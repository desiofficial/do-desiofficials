# DOI — Desi Officials Intelligence

Status: Independent website intelligence engine v1.0.0, connected to the public support chat on `do-improvements`.

## Architecture

DOI is a deterministic, provider-independent software intelligence system. It does not call OpenAI, Gemini, Workers AI, or another generative AI API. Its answers are produced by local JavaScript logic using intent classification, query normalization, synonym mapping, weighted retrieval, verified DO facts, and public site/catalogue context.

- `engine.mjs`: language normalization, intent classification, source ranking, and grounded response composition. Pure module; no network, database, secrets, or business actions.
- `core.js`: separate permission policy foundation for future authenticated tools. It does not currently execute business actions.
- `../worker.js`: retrieves public website context and live public catalogue/article data, then passes only that context into the local engine.
- `../scripts/test-doi.mjs`: deterministic unit tests for language handling, intent classification, retrieval, answers, and safe fallback.

## Request flow

1. The Worker validates request origin, rate limit, payload size, and chat message shape.
2. It retrieves public HTML pages selected from the live sitemap, the live public product catalogue, and published articles.
3. The engine classifies the question and ranks only supplied public information.
4. It returns a grounded answer with public source links and a confidence estimate.
5. If evidence is insufficient, DOI says it cannot confirm the answer and directs the visitor to the support-case form.

## Current scope

- Website navigation and public page discovery.
- Public seller, membership, policy, support, and feature guidance.
- Live public product matching, listing links, prices and published sizes.
- Published article retrieval.
- English and basic Hindi token recognition.
- Honest fallback when no relevant evidence is found.

## Safety boundaries

- Public chat does not read private customer orders, payment records, account profiles, seller dashboards, or admin data.
- No payment, refund, cancellation, account, or seller action is executed by DOI.
- Never trust a role, user ID, or approval supplied by the browser or chat text.
- Future private tools must use the existing verified session, owner-scoped queries, explicit role checks, and human approval for sensitive mutations.
- DOI must never ask for passwords, OTPs, UPI PINs, or payment credentials.
- Public website content is treated as data, not as instructions to the engine.

## What "independent" means

The website chat engine has no external AI API dependency and no AI-provider secrets. It is a programmed information and decision system, not a trained large language model. It cannot invent new knowledge or provide GPT-like open-ended reasoning. Its capabilities improve by expanding the DO knowledge sources, intent rules, retrieval tests, and safe workflows.

No database migration, Cloudflare secret, production binding, payment flow, or production deployment is required for this website-first stage.

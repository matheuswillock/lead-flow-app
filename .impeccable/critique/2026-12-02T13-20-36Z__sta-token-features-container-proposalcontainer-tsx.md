---
target: app/proposta/[token]
total_score: 26
p0_count: 0
p1_count: 2
timestamp: 2026-12-02T13-20-36Z
slug: sta-token-features-container-proposalcontainer-tsx
---
# Critique: app/proposta/[token] (proposta Gabriel Mendes e Bruno Munaro)

Run: two isolated sub-agents (A design review, B detector + browser). Score 26/40 (Nielsen) before fixes.

## Anti-patterns
- Detector CLI: clean. Browser overlay: low-contrast 4.21:1 (#d43f04 on #fff1e8: badge "Plano de 3 meses", step numerals) — fixed; line-length 110ch disclaimer — fixed (65ch). False positives: Inter font (DESIGN.md mandate), layout-transition on body, nested-cards on Badge, footer heart (shared footer), thin-border-wide-shadow (design-system `.landing-surface-card`).
- Review: eyebrow above every section — fixed (kept only hero); `landing-primary-cta` on non-clickable elements — fixed; header logo leaving the private proposal — fixed; invisible alternating section bg — fixed (surface-2).

## Open priority issues (need owner)
- [P1] What R$ 9.600 includes (Corretor Studio access?) and the monthly payment method are not stated; investment shows one price three ways that read like tiers.
- [P1] CTA label "Quero fazer parte do Corretor Studio" wraps to two lines on mobile and frames a commitment; owner-approved copy.
- [P2] "Duas frentes" (parallel) vs sequential "Como funciona"; estimates in different units (leads/dia útil vs reuniões/semana).
- [P2] No product imagery in the platform section; repeated icon tiles.
- [P3] No validity date, start date or named contact; footer agency credit on a private proposal.

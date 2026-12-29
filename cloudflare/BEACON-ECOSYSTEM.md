# Beacon Worker operations

The national Beacon Worker routes and their contracts are documented in [the National Beacon Ecosystem implementation guide](../docs/enterprise/NATIONAL-BEACON-ECOSYSTEM.md).

The runtime module is `src/beacon-ecosystem.mjs`. It imports only versioned public data from `../site/data/community/`, and it is wired through `src/index.mjs`.

Before deploying:
1. Review D1 migrations `migrations/0011_national_beacon_ecosystem.sql` and `migrations/0012_national_resource_source_sync.sql`.
2. Run `npm run check`, `npm test`, and `npm run deploy:dry-run`.
3. Apply migration 0011 to the intended D1 database using the selected Cloudflare release procedure.
4. Confirm `BEACON_REFERRAL_LIMITER` is provisioned. Keep source sync modes at `MANUAL_REVIEW` or `AWAITING_AUTHORIZATION` until source-owner permission and adapter contracts are documented.
5. Keep verification and partner credentials absent until real, independently authorized identities and signed partner agreements exist.

The default deployment has no active referral partners. Public resource records are discovery metadata; a listing is not a partnership, a capacity guarantee, or an eligibility decision.

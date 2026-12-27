# GODFirst Beacon Verification and Service Safeguards

## Mission

The platform welcomes churches, ministries, faith communities, nonprofits, and public-service organizations as beacons of practical help. Love, Grace, and Mercy are expressed through dignified service, truthfulness, compassion, and respect for every person.

**Faith is offered, never required. Assistance is never conditioned on belief, prayer, worship, church membership, or religious affiliation.**

## Verification levels

| Dimension | Meaning | Does not prove |
|---|---|---|
| Organization identity | Public official source identifies the organization | A physical facility, open services, capacity, or eligibility |
| Source-listed location | Official page publishes a street address and coordinates | Independent confirmation that the site is still operating |
| Human location review | Reviewer checks the public address against the official source | Live hours, open intake, or a current service offering |
| Service confirmation | Provider or official source confirms a named service at that location | Availability or eligibility for an individual |
| Intake status | Dated provider confirmation for a named service | A guaranteed appointment or reserved capacity |

## Exact map-pin rule

A physical Beacon pin is published only when all of the following are true:

1. The organization has a valid HTTPS public source.
2. A public physical street address is present.
3. Both latitude and longitude are present and within valid geographic bounds.
4. The address is not a PO Box.
5. The source record and location precision are retained in the public JSON.

The public map labels these as source-listed coordinates, not independently confirmed coordinates. A record with only a state, city, ZIP centroid, or coordinates without a street address remains a state-level summary and is never rendered as a facility pin.

## Faith-based service safeguards

1. Faith-based organizations may participate on the same basis as other eligible organizations where the applicable funding rules permit.
2. Explicitly religious activities are separate from publicly funded service delivery and are voluntary.
3. A person who declines religious activities receives the same access to assistance and referrals.
4. The platform does not ask a resident to state a religion, belief, church membership, or willingness to participate in religious activities.
5. A provider's religious identity is not a service category, eligibility rule, or quality score.
6. Public service descriptions must not imply that prayer or religious participation is a prerequisite for food, shelter, housing, health care, employment assistance, education, or other aid.

Applicable primary references: [45 CFR Part 87](https://www.ecfr.gov/current/title-45/part-87), [6 CFR Part 19](https://www.ecfr.gov/current/title-6/part-19), and [28 CFR Part 38](https://www.ecfr.gov/current/title-28/part-38). Requirements differ by agency, program, award, and funding source; reviewers must check the controlling award terms and agency regulation.

## Public submissions

The Beacon issue form accepts only public organization information. Submissions enter a review queue; they do not publish automatically. Reviewers must check the official website, public location page, state/jurisdiction, and any stated service area. Beneficiary personal information must never be added to a Beacon record or public issue.

## Data minimization and status expiry

- Keep beneficiary-level case data out of the public Beacon registry.
- Do not collect personal identifiers or sensitive documents in the public submission form.
- Availability defaults to `UNKNOWN`; eligibility defaults to `NOT_ASSESSED`.
- A positive service/intake status requires a dated evidence record, responsible reviewer, and expiry. Expired evidence returns to `UNKNOWN`.

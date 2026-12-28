const SERVICE_LABELS = Object.freeze({
  food: "Food assistance",
  utilities: "Utility assistance",
  housing: "Housing assistance",
  shelter: "Shelter referral",
  "rental-assistance": "Rental assistance",
  "energy-assistance": "Energy assistance",
  employment: "Employment assistance",
  "job-training": "Job training",
  reentry: "Reentry support",
  education: "Education support",
  literacy: "Literacy support",
  "digital-access": "Digital access",
  health: "Health services",
  "behavioral-health": "Behavioral health services",
  "family-support": "Family support",
  "victim-support": "Victim support",
  transportation: "Transportation assistance",
  "legal-aid": "Legal aid",
  childcare: "Childcare",
  "elder-services": "Elder services",
  "disability-support": "Disability support",
  "community-action": "Community Action services",
  other: "Community services",
});

function categoryFor(services) {
  if (services.some((code) => ["health", "behavioral-health"].includes(code))) return "health-center";
  if (services.some((code) => ["employment", "job-training", "reentry"].includes(code))) return "workforce-provider";
  if (services.some((code) => ["housing", "shelter", "rental-assistance"].includes(code))) return "housing-provider";
  if (services.includes("community-action")) return "community-action";
  return "social-service";
}

export async function loadApprovedCommunityBeacons(db, snapshot, zipCode, now = new Date(), jurisdictions = []) {
  if (!db || typeof db.prepare !== "function") return { status: "NOT_CONFIGURED", providers: [], excluded_unresolved_geography: 0 };
  if (!snapshot || !snapshot.zip_centroids || !/^[0-9]{5}$/.test(String(zipCode || ""))) {
    return { status: "UNAVAILABLE", providers: [], excluded_unresolved_geography: 0 };
  }
  const target = snapshot.zip_centroids[String(zipCode)];
  if (!target || !/^[A-Z]{2}$/.test(String(target.state || "").toUpperCase())) {
    return { status: "UNAVAILABLE", providers: [], excluded_unresolved_geography: 0 };
  }
  const states = [...new Set((Array.isArray(jurisdictions) ? jurisdictions : []).map((code) => String(code).toUpperCase()).filter((code) => /^[A-Z]{2}$/.test(code)))];
  if (!states.includes(String(target.state).toUpperCase())) states.unshift(String(target.state).toUpperCase());
  const boundedStates = states.slice(0, 12);
  const placeholders = boundedStates.map(() => "?").join(",");
  try {
    const result = await db.prepare(
      "SELECT id, jurisdiction_code, zip_code, item_json, published_at, expires_at FROM community_workflow_items WHERE item_type='SERVICE_BEACON' AND review_status='APPROVED' AND jurisdiction_code IN (" + placeholders + ") AND expires_at>? ORDER BY published_at DESC LIMIT 500"
    ).bind(...boundedStates, now.toISOString()).all();
    const providers = [];
    let excluded = 0;
    for (const row of result.results || []) {
      let item;
      try { item = JSON.parse(row.item_json); } catch { excluded += 1; continue; }
      const services = Array.isArray(item.services) ? [...new Set(item.services.filter((code) => Object.hasOwn(SERVICE_LABELS, code)))] : [];
      const centroid = snapshot.zip_centroids[row.zip_code];
      if (!centroid || String(centroid.state || "").toUpperCase() !== String(row.jurisdiction_code || "").toUpperCase() ||
          !Number.isFinite(Number(centroid.lat)) || !Number.isFinite(Number(centroid.lon)) ||
          Number(centroid.lat) < -90 || Number(centroid.lat) > 90 ||
          Number(centroid.lon) < -180 || Number(centroid.lon) > 180 || !services.length) {
        excluded += 1;
        continue;
      }
      const address = item.facility_address || null;
      providers.push({
        id: "community-beacon:" + row.id,
        name: item.organization_name,
        category: categoryFor(services),
        state: row.jurisdiction_code,
        address,
        city: item.city || centroid.city || null,
        zip: row.zip_code,
        county: centroid.county || null,
        county_fips: centroid.county_fips || null,
        service_counties: [],
        service_states: [],
        phone: item.public_contact_phone || null,
        email: item.public_contact_email || null,
        website: item.website_url,
        lat: Number(centroid.lat),
        lon: Number(centroid.lon),
        geocode_precision: "CENSUS_ZCTA_CENTROID",
        source_id: "community-beacon:" + row.id,
        source_url: item.website_url,
        source_as_of: row.published_at,
        services,
        pillar: item.pillar || "all",
        faith_participation_policy: item.faith_participation_policy || "VOLUNTARY_ONLY",
        service_access_policy: item.service_access_policy || "NO_RELIGIOUS_TEST_OR_WORSHIP_REQUIREMENT",
        location_verification_status: "SUBMITTED_ADDRESS_NOT_INDEPENDENTLY_CONFIRMED",
        map_pin_status: "CENSUS_ZCTA_CENTROID_NOT_FACILITY_COORDINATE",
        referral_instructions: "Community-submitted organization listing approved by two independent reviewers. Contact the organization directly to confirm service scope, intake, eligibility, hours and capacity before relying on this referral.",
        verification_status: "COMMUNITY_SUBMISSION_TWO_REVIEWER_APPROVED",
        contact_status: "PUBLISHED_BY_SUBMITTER_NOT_INDEPENDENTLY_CONFIRMED",
        availability_status: "UNKNOWN",
        eligibility_status: "NOT_ASSESSED",
        community_review: { status: "APPROVED", reviewer_count: 2, published_at: row.published_at, expires_at: row.expires_at },
      });
    }
    return { status: "OBSERVED", providers, excluded_unresolved_geography: excluded };
  } catch {
    return { status: "UNAVAILABLE", providers: [], excluded_unresolved_geography: 0 };
  }
}

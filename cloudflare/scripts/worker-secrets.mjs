const JURISDICTIONS = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR AS GU MP VI".split(" "));
const ID_PATTERN = /^[A-Za-z0-9._:-]{2,80}$/;

function scope(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(label + " jurisdiction scope is required.");
  }
  const codes = value.split(",").map((entry) => entry.trim().toUpperCase());
  if (!codes.length || codes.some((code) => !JURISDICTIONS.has(code)) ||
      new Set(codes).size !== codes.length) {
    throw new Error(label + " jurisdiction scopes must contain unique supported state or territory codes.");
  }
  return value;
}

export function buildWorkerSecretPayload(env) {
  const one = [env.REVIEWER_ONE_TOKEN, env.REVIEWER_ONE_ID, env.REVIEWER_ONE_JURISDICTIONS];
  const two = [env.REVIEWER_TWO_TOKEN, env.REVIEWER_TWO_ID, env.REVIEWER_TWO_JURISDICTIONS];
  const any = [...one, ...two].some(Boolean);
  const complete = [...one, ...two].every(Boolean);
  if (any && !complete) {
    throw new Error("Both independent reviewer identities, tokens and jurisdiction scopes must be configured together.");
  }

  const values = { COMMUNITY_SUBMISSIONS_ENABLED: "false" };
  const optionalSecrets = { SYNC_ADMIN_TOKEN: 32, DATA_GOV_API_KEY: 8, NOAA_CDO_TOKEN: 8, SAM_API_KEY: 8, CENSUS_API_KEY: 8, USGS_API_KEY: 8 };
  for (const [name, minimum] of Object.entries(optionalSecrets)) {
    const value = env[name];
    if (value) {
      if (typeof value !== "string" || value.trim().length < minimum || value !== value.trim()) {
        throw new Error(name + " must be a non-empty trimmed secret of at least " + minimum + " characters.");
      }
      values[name] = value;
    }
  }
  if (!complete) return values;

  if (one[0].length < 32 || two[0].length < 32 || one[0] === two[0]) {
    throw new Error("Reviewer tokens must be independently generated, distinct and at least 32 characters.");
  }
  if (!ID_PATTERN.test(one[1]) || !ID_PATTERN.test(two[1]) || one[1] === two[1]) {
    throw new Error("Reviewer IDs must be valid and distinct.");
  }

  scope(one[2], "Reviewer one");
  scope(two[2], "Reviewer two");
  Object.assign(values, {
    COMMUNITY_REVIEWER_ONE_TOKEN: one[0],
    COMMUNITY_REVIEWER_TWO_TOKEN: two[0],
    COMMUNITY_REVIEWER_ONE_ID: one[1],
    COMMUNITY_REVIEWER_TWO_ID: two[1],
    COMMUNITY_REVIEWER_ONE_JURISDICTIONS: one[2],
    COMMUNITY_REVIEWER_TWO_JURISDICTIONS: two[2]
  });

  const admin = [env.REVIEW_ADMIN_TOKEN, env.REVIEW_ADMIN_ID, env.REVIEW_ADMIN_JURISDICTIONS];
  if (admin.some(Boolean)) {
    if (!admin.every(Boolean) || admin[0].length < 32 ||
        [one[0], two[0]].includes(admin[0]) ||
        !ID_PATTERN.test(admin[1]) || [one[1], two[1]].includes(admin[1])) {
      throw new Error("Optional review administrator must have a distinct identity, token and jurisdiction scope.");
    }
    scope(admin[2], "Review administrator");
    Object.assign(values, {
      COMMUNITY_REVIEW_ADMIN_TOKEN: admin[0],
      COMMUNITY_REVIEW_ADMIN_ID: admin[1],
      COMMUNITY_REVIEW_ADMIN_JURISDICTIONS: admin[2]
    });
  }

  values.COMMUNITY_SUBMISSIONS_ENABLED =
    env.SUBMISSIONS_REQUESTED === "true" ? "true" : "false";
  return values;
}

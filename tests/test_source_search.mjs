import test from "node:test";
import assert from "node:assert/strict";
import { rankShard, tokenize } from "../site/source-search-core.mjs";

const shard = {
  schema: "icare.search-shard.v1",
  jurisdiction_code: "IN",
  model: "tfidf-v1",
  vocab: { health: 0, housing: 1, water: 2 },
  idf: { health: 2.5, housing: 1.8, water: 2.1 },
  docs: [
    { id: "health-agency", name: "Indiana health services", category: "health_human_services", url: "https://in.gov/health", level: "human_verified" },
    { id: "housing-agency", name: "Indiana housing development", category: "housing_community", url: "https://in.gov/ihcda", level: "connected" },
    { id: "water-agency", name: "Indiana water resources", category: "environment_water", url: "https://in.gov/idem", level: "listed" }
  ],
  vectors: [
    { "0": 0.96, "1": 0.2 },
    { "1": 0.98, "2": 0.1 },
    { "2": 0.99 }
  ]
};

test("tokenizer removes stop words and normalizes punctuation", () => {
  assert.deepEqual(tokenize("The HEALTH & Housing, for EVERY county!"), ["health", "housing", "every", "county"]);
});

test("sparse TF-IDF cosine ranking returns the closest source first", () => {
  const results = rankShard(shard, "health services", { limit: 3 });
  assert.equal(results[0].id, "health-agency");
  assert.equal(results[0].jurisdiction_code, "IN");
  assert.ok(results[0].score > results[1].score);
});

test("query vector uses per-shard inverse document frequency", () => {
  const results = rankShard(shard, "water", { limit: 3 });
  assert.equal(results[0].id, "water-agency");
  assert.equal(results[0].score, 0.99);
});

test("unsupported neural embedding shards fail explicitly instead of scoring incompatible vectors", () => {
  assert.throws(() => rankShard({ ...shard, model: "all-MiniLM-L6-v2" }, "health"), /requires its matching query embedding model/);
});

test("empty or out-of-vocabulary queries return no results", () => {
  assert.deepEqual(rankShard(shard, "the and for", { limit: 10 }), []);
  assert.deepEqual(rankShard(shard, "unrepresentedterm", { limit: 10 }), []);
});

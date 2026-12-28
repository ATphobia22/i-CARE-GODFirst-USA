const STOP_WORDS = new Set("the and for of to in a an or with on by from at is are be this that".split(" "));

export function tokenize(value) {
  return String(value ?? "")
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.filter((word) => word.length > 2 && !STOP_WORDS.has(word)) ?? [];
}

export function queryVector(query, vocabulary, idf = {}) {
  const counts = new Map();
  for (const token of tokenize(query)) {
    const index = vocabulary[token];
    if (Number.isInteger(index) && index >= 0) {
      counts.set(index, (counts.get(index) ?? 0) + 1);
    }
  }
  const weighted = new Map();
  let normSquared = 0;
  const idfByIndex = new Map(Object.entries(vocabulary).map(([token, index]) => [
    index, Number(idf[token] ?? 1)
  ]));
  for (const [index, count] of counts) {
    const inverseFrequency = idfByIndex.get(index) ?? 1;
    if (!Number.isFinite(inverseFrequency) || inverseFrequency <= 0) continue;
    const weight = (1 + Math.log(count)) * inverseFrequency;
    weighted.set(String(index), weight);
    normSquared += weight * weight;
  }
  if (normSquared === 0) return {};
  const norm = Math.sqrt(normSquared);
  return Object.fromEntries([...weighted].map(([index, weight]) => [index, weight / norm]));
}

export function cosineSparse(query, document) {
  let score = 0;
  for (const [index, weight] of Object.entries(query)) {
    score += weight * Number(document?.[index] ?? 0);
  }
  return Math.max(0, Math.min(1, score));
}

export function rankShard(shard, query, { limit = 20, minimumScore = 0 } = {}) {
  if (!shard || shard.schema !== "icare.search-shard.v1") {
    throw new TypeError("Unsupported search shard schema");
  }
  if (shard.model !== "tfidf-v1") {
    throw new Error("Search shard requires its matching query embedding model: " + String(shard.model));
  }
  if (!shard.vocab || !Array.isArray(shard.docs) || !Array.isArray(shard.vectors) ||
      shard.docs.length !== shard.vectors.length) {
    throw new TypeError("Search shard vocabulary, documents and vectors are inconsistent");
  }
  const vector = queryVector(query, shard.vocab, shard.idf ?? {});
  if (Object.keys(vector).length === 0) return [];
  const ranked = [];
  for (let index = 0; index < shard.docs.length; index += 1) {
    const document = shard.docs[index];
    const score = cosineSparse(vector, shard.vectors[index]);
    if (score < minimumScore) continue;
    ranked.push({
      ...document,
      jurisdiction_code: shard.jurisdiction_code,
      score: Number(score.toFixed(6))
    });
  }
  ranked.sort((left, right) =>
    right.score - left.score ||
    left.name.localeCompare(right.name) ||
    left.id.localeCompare(right.id));
  return ranked.slice(0, Math.max(0, Math.min(100, Number(limit) || 20)));
}

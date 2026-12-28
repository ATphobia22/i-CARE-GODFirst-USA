import gzip
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COMMUNITY = ROOT / "site" / "data" / "community"

class PublishedCommunitySnapshotTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        manifest_path = COMMUNITY / "providers-manifest.json"
        snapshot_path = COMMUNITY / "providers.json.gz"
        centroid_path = COMMUNITY / "zip-centroids.json.gz"
        if not manifest_path.is_file() or not snapshot_path.is_file() or not centroid_path.is_file():
            raise AssertionError("The committed national provider snapshot, manifest and ZIP centroid artifact must all exist")
        cls.manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        cls.snapshot = json.loads(gzip.decompress(snapshot_path.read_bytes()))
        cls.centroids = json.loads(gzip.decompress(centroid_path.read_bytes()))

    def test_national_manifest_and_snapshot_counts_are_consistent(self):
        self.assertEqual(self.manifest["schema"], "icare.community_providers.v1")
        self.assertEqual(self.snapshot["schema"], "icare.community_providers.v1")
        self.assertEqual(len(self.snapshot["providers"]), self.manifest["counts"]["providers"])
        self.assertEqual(len(self.snapshot["zip_centroids"]), self.manifest["counts"]["zip_centroids"])
        self.assertEqual(len(self.manifest["coverage_by_state"]), self.manifest["counts"]["states_covered"])
        self.assertGreaterEqual(self.manifest["counts"]["states_covered"], 50)
        self.assertEqual(self.manifest["states_without_source_records"], [])

    def test_all_provider_statuses_remain_truthful_and_non_inferred(self):
        providers = self.snapshot["providers"]
        self.assertEqual(len({item["id"] for item in providers}), len(providers))
        self.assertTrue(all(item["availability_status"] == "UNKNOWN" for item in providers))
        self.assertTrue(all(item["eligibility_status"] == "NOT_ASSESSED" for item in providers))
        self.assertTrue(all(item["contact_status"] in {"NOT_INDEPENDENTLY_CONFIRMED", "PUBLISHED_BY_NCAP_NOT_INDEPENDENTLY_CONFIRMED"} for item in providers))
        self.assertTrue(all(item["verification_status"] == "SOURCE_DATASET_MATCH" for item in providers))

    def test_acf_state_territory_csbg_fallback_is_published_for_56_jurisdictions(self):
        contacts = [item for item in self.snapshot["providers"] if item.get("source_id") == "acf-csbg-state-territory-contacts"]
        self.assertEqual(len(contacts), 56)
        self.assertEqual({item["state"] for item in contacts}, set(self.manifest["coverage_by_state"]))
        self.assertTrue(all(item["category"] == "community-action-state-office" for item in contacts))
        self.assertTrue(all(item["service_states"] == [item["state"]] for item in contacts))
        self.assertTrue(all(item["availability_status"] == "UNKNOWN" for item in contacts))
        self.assertTrue(all(item["contact_status"] == "NOT_INDEPENDENTLY_CONFIRMED" for item in contacts))

    def test_zip_centroid_artifact_contains_only_valid_five_digit_keys(self):
        self.assertEqual(self.centroids["schema"], "icare.community_zip_centroids.v1")
        values = self.centroids["zip_centroids"]
        self.assertEqual(len(values), self.manifest["counts"]["zip_centroids"])
        self.assertTrue(all(re.fullmatch(r"[0-9]{5}", code) for code in values))
        self.assertTrue(all(-90 <= point["lat"] <= 90 and -180 <= point["lon"] <= 180 for point in values.values()))

    def test_state_shards_cover_the_national_snapshot_without_duplicates(self):
        shards = self.manifest["provider_shards"]
        self.assertEqual(len(shards), self.manifest["shard_count"])
        self.assertGreaterEqual(len(shards), 50)
        all_ids = set()
        total = 0
        for state, relative_path in shards.items():
            self.assertRegex(state, r"^[A-Z]{2}$")
            path = ROOT / "site" / relative_path
            self.assertTrue(path.is_file(), f"Missing provider shard for {state}")
            shard = json.loads(gzip.decompress(path.read_bytes()))
            self.assertEqual(shard["schema"], "icare.community_provider_shard.v1")
            self.assertEqual(shard["state"], state)
            for provider in shard["providers"]:
                self.assertEqual(provider["state"], state)
                self.assertNotIn(provider["id"], all_ids)
                all_ids.add(provider["id"])
                total += 1
        self.assertEqual(total, len(self.snapshot["providers"]))
        self.assertEqual(len(all_ids), len(self.snapshot["providers"]))

if __name__ == "__main__":
    unittest.main()

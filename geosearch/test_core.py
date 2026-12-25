import unittest
from core import Store,MODEL
class GeoSearchTest(unittest.TestCase):
    def setUp(self):
        self.s=Store(":memory:")
    def record(self,key,v):
        return {"id":key,"scene_id":"TEST_ONLY","acquired_at":"2026-01-01T00:00:00Z",
        "latitude":0,"longitude":0,"source":"Copernicus CDSE Sentinel-2 L2A","model":MODEL,
        "checkpoint_sha256":"a"*64,"chip_sha256":"b"*64,"gsd_m":10,"chip_pixels":128,
        "preprocessing":{"test":True},"quality":dict(cloud_pct=0,water_pct=0,desert_pct=0,nodata_pct=0),
        "vector":v+[0]*(1024-len(v))}
    def test_rank_and_persist(self):
        for k,v in [("ref",[1,0]),("similar",[1,0.1]),("different",[0,1])]: self.s.add(self.record(k,v))
        r=self.s.publish("ref")
        self.assertEqual([x["id"] for x in r["candidates"]],["similar","different"])
        self.assertEqual(r["finding_id"],self.s.publish("ref")["finding_id"])
        self.assertEqual(self.s.finding(r["finding_id"])["validation"],"unvalidated_similarity_not_detection")
    def test_bad_quality(self):
        r=self.record("bad",[1]); r["quality"]["cloud_pct"]=1.1
        with self.assertRaises(ValueError): self.s.add(r)
    def test_bad_vector(self):
        with self.assertRaises(ValueError): self.s.add(self.record("bad",[0]))
    def test_bad_source(self):
        r=self.record("bad",[1]);r["source"]="other"
        with self.assertRaises(ValueError): self.s.add(r)
    def test_checkpoint_mismatch(self):
        self.s.add(self.record("ref",[1])); r=self.record("bad",[1]);r["checkpoint_sha256"]="c"*64
        self.s.add(r);self.assertEqual(self.s.search("ref")["candidates"],[])
    def test_every_candidate_can_be_requested(self):
        for i in range(151): self.s.add(self.record(f"c{i:03d}",[1,i/1000]))
        self.assertEqual(len(self.s.search("c000",limit=150)["candidates"]),150)
        with self.assertRaises(ValueError): self.s.search("c000",limit=0)
if __name__=="__main__": unittest.main()

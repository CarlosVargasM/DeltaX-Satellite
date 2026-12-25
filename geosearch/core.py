"""DeltaX GeoSearch: local, CPU-only retrieval; no synthetic production observations."""
import argparse
import datetime as dt
import hashlib
import json
import math
import sqlite3
import urllib.request
from pathlib import Path

import os
from urllib.parse import urljoin, urlparse

ARCHIVES = {
 "DeltaX-MRV":"https://raw.githubusercontent.com/CarlosVargasM/DeltaX-MRV/shared-satellite-archive/data/scenes.json",
 "DeltaX-EarthEngine":"https://raw.githubusercontent.com/CarlosVargasM/DeltaX-EarthEngine/shared-satellite-archive/data/scenes.json",
}
MODEL = "clay-v1.5-cls"
DIM = 1024

def catalog(bbox,start,end):
    if len(bbox)!=4 or not (-180<=bbox[0]<bbox[2]<=180 and -90<=bbox[1]<bbox[3]<=90):
        raise ValueError("Invalid bbox")
    if dt.date.fromisoformat(start)>dt.date.fromisoformat(end):raise ValueError("Invalid date interval")
    def rings(g):
        return g.get("coordinates",[]) if g.get("type")=="Polygon" else [r for p in g.get("coordinates",[]) for r in p]
    # Bounding-box screening is explicitly metadata-only, not a parcel coverage measurement.
    errors=[];success=0
    for source,url in ARCHIVES.items():
        try:
            with urllib.request.urlopen(url) as response:
                if response.geturl()!=url:raise ValueError("Unexpected redirect")
                doc=json.load(response)
            if doc.get("source")!=source:raise ValueError("Unexpected source")
            success+=1
            for f in doc["features"]:
                stamp=f.get("properties",{}).get("datetime","")[:10]
                if not start<=stamp<=end:continue
                pts=[p for r in rings(f.get("geometry",{})) for p in r]
                if not pts:continue
                if max(p[0] for p in pts)<bbox[0] or min(p[0] for p in pts)>bbox[2] or max(p[1] for p in pts)<bbox[1] or min(p[1] for p in pts)>bbox[3]:continue
                yield {**f,"assets":{},"links":[],"archive_source":source,"scope":"Stored scene metadata; bounding box screening only"}
        except Exception as e:errors.append(source+": "+str(e))
    if not success:raise RuntimeError("; ".join(errors))
    if errors:
        import warnings
        warnings.warn("; ".join(errors))

def unit(v):
    if len(v)!=DIM or any(not isinstance(x,(float,int)) or not math.isfinite(x) for x in v):
        raise ValueError("Expected 1024 finite numbers")
    norm=math.sqrt(math.fsum(x*x for x in v))
    if not math.isfinite(norm) or norm<=0: raise ValueError("Invalid vector norm")
    return [x/norm for x in v]

class Store:
    def __init__(self,path):
        self.db=sqlite3.connect(path)
        self.db.execute("CREATE TABLE IF NOT EXISTS chips (id TEXT PRIMARY KEY, metadata TEXT NOT NULL, vector TEXT NOT NULL)")
        self.db.execute("CREATE TABLE IF NOT EXISTS findings (id TEXT PRIMARY KEY, evidence TEXT NOT NULL)")
    def add(self, record):
        required=("id","scene_id","acquired_at","latitude","longitude","source","model","checkpoint_sha256","quality","vector","chip_sha256","gsd_m","chip_pixels","preprocessing")
        if any(k not in record for k in required): raise ValueError("Missing mandatory lineage")
        if record["source"]!="Copernicus CDSE Sentinel-2 L2A" or record["model"]!=MODEL:
            raise ValueError("Unapproved source or model")
        if not -90<=record["latitude"]<=90 or not -180<=record["longitude"]<=180:
            raise ValueError("Invalid coordinates")
        date=dt.datetime.fromisoformat(record["acquired_at"].replace("Z","+00:00"))
        if date.tzinfo is None: raise ValueError("Acquisition timezone required")
        if record["gsd_m"]!=10 or record["chip_pixels"]!=128: raise ValueError("Expected 128 pixels at 10m")
        for key in ("checkpoint_sha256","chip_sha256"):
            if len(record[key])!=64 or any(c not in "0123456789abcdef" for c in record[key]):
                raise ValueError("Invalid SHA256")
        q=record["quality"]
        for k in ("cloud_pct","water_pct","desert_pct","nodata_pct"):
            if not isinstance(q.get(k),(int,float)) or not 0<=q[k]<=100:
                raise ValueError("Missing measured quality: "+k)
        if any(q[k]>1 for k in ("cloud_pct","water_pct","desert_pct","nodata_pct")):
            raise ValueError("Quality threshold exceeded; manual review required")
        v=unit(record["vector"])
        meta={k:v for k,v in record.items() if k!="vector"}
        with self.db:
            self.db.execute("INSERT INTO chips VALUES (?,?,?)",(record["id"],json.dumps(meta,allow_nan=False),json.dumps(v,allow_nan=False)))
    def search(self, chip_id, limit=10):
        if limit<1: raise ValueError("limit must be at least 1")
        ref=self.db.execute("SELECT metadata,vector FROM chips WHERE id=?",(chip_id,)).fetchone()
        if ref is None: raise KeyError(chip_id)
        m,v=map(json.loads,ref)
        hits=[]
        for cid,metadata,vec in self.db.execute("SELECT id,metadata,vector FROM chips WHERE id!=?",(chip_id,)):
            candidate=json.loads(metadata)
            if any(candidate[k]!=m[k] for k in ("model","checkpoint_sha256","preprocessing","gsd_m","chip_pixels")): continue
            score=max(-1,min(1,math.fsum(a*b for a,b in zip(v,json.loads(vec)))))
            hits.append({"id":cid,"cosine_similarity":score,"lineage":candidate})
        hits.sort(key=lambda x:(-x["cosine_similarity"],x["id"]))
        return {"reference":m,"candidates":hits[:limit],"validation":"unvalidated_similarity_not_detection"}
    def publish(self, chip_id, limit=10):
        evidence=self.search(chip_id,limit)
        encoded=json.dumps(evidence,sort_keys=True,allow_nan=False)
        key=hashlib.sha256(encoded.encode()).hexdigest()
        with self.db: self.db.execute("INSERT OR IGNORE INTO findings VALUES (?,?)",(key,encoded))
        return {"finding_id":key,**evidence}
    def finding(self,key):
        row=self.db.execute("SELECT evidence FROM findings WHERE id=?",(key,)).fetchone()
        if row is None: raise KeyError(key)
        return json.loads(row[0])

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--db",default="geosearch.sqlite3")
    s=p.add_subparsers(dest="cmd",required=True)
    c=s.add_parser("catalog"); c.add_argument("--bbox",nargs=4,type=float,required=True); c.add_argument("--start",required=True); c.add_argument("--end",required=True)
    i=s.add_parser("ingest"); i.add_argument("jsonl")
    for command in ("search","publish"):
        a=s.add_parser(command); a.add_argument("chip_id"); a.add_argument("--limit",type=int,default=10)
    a=s.add_parser("finding"); a.add_argument("finding_id")
    a=p.parse_args()
    if a.cmd=="catalog":
        for item in catalog(a.bbox,a.start,a.end): print(json.dumps(item))
        return
    store=Store(a.db)
    if a.cmd=="ingest":
        with open(a.jsonl,encoding="utf8") as f:
            for line in f:
                if line.strip(): store.add(json.loads(line))
        print("Imported; see database")
    elif a.cmd=="finding": print(json.dumps(store.finding(a.finding_id),ensure_ascii=False))
    else: print(json.dumps(getattr(store,a.cmd)(a.chip_id,a.limit),ensure_ascii=False))

if __name__=="__main__": main()

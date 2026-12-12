"""Encode a prepared CDSE chip; requires actual calibrated pixels and measured QA."""
import argparse
import hashlib
import json
import math
from datetime import datetime
from pathlib import Path

from core import MODEL, unit

def sha(path):
    h=hashlib.sha256()
    with open(path,"rb") as f:
        for block in iter(lambda:f.read(1048576),b""): h.update(block)
    return h.hexdigest()

def cyc(a):
    return [math.sin(a),math.cos(a)]

def encode(npz, lineage, checkpoint, metadata, device="cpu"):
    import numpy as np
    import torch
    import yaml
    from claymodel.module import ClayMAEModule
    meta=yaml.safe_load(Path(metadata).read_text())["sentinel-2-l2a"]
    bands=meta["band_order"]
    with np.load(npz,allow_pickle=False) as data:
        pixels=data["pixels"].astype("float32")
        names=data["bands"].tolist()
    if names!=bands or pixels.shape!=(len(bands),128,128) or not np.isfinite(pixels).all():
        raise ValueError("Expected finite calibrated 128x128 pixels in official Clay band order")
    if lineage.get("source")!="Copernicus CDSE Sentinel-2 L2A":
        raise ValueError("Only Copernicus CDSE input accepted")
    if lineage.get("gsd_m")!=10 or lineage.get("chip_pixels")!=128:
        raise ValueError("Expected aligned 10m chip")
    for k in ("cloud_pct","water_pct","desert_pct","nodata_pct"):
        if not 0<=lineage["quality"][k]<=1: raise ValueError("Quality review required: "+k)
    means=np.array([meta["bands"]["mean"][b] for b in bands],dtype="float32")[:,None,None]
    std=np.array([meta["bands"]["std"][b] for b in bands],dtype="float32")[:,None,None]
    d=datetime.fromisoformat(lineage["acquired_at"].replace("Z","+00:00"))
    if d.tzinfo is None: raise ValueError("UTC acquisition timestamp required")
    from datetime import timezone
    d=d.astimezone(timezone.utc)
    t=cyc(d.isocalendar().week*2*math.pi/52)+cyc(d.hour*2*math.pi/24)
    ll=cyc(math.radians(lineage["latitude"]))+cyc(math.radians(lineage["longitude"]))
    model=ClayMAEModule.load_from_checkpoint(checkpoint,map_location=device,mask_ratio=0,shuffle=False).eval().to(device)
    tensor=lambda x:torch.tensor(x,dtype=torch.float32,device=device)
    cube={"platform":"sentinel-2-l2a","pixels":tensor(((pixels-means)/std)[None]),"time":tensor([t]),
          "latlon":tensor([ll]),"gsd":tensor(10.),"waves":tensor([meta["bands"]["wavelength"][b] for b in bands])}
    with torch.inference_mode():
        tokens,*_=model.model.encoder(cube)
        vector=unit(tokens[0,0].cpu().tolist())
    return {**lineage,"model":MODEL,"checkpoint_sha256":sha(checkpoint),"chip_sha256":sha(npz),
            "preprocessing":{"metadata_sha256":sha(metadata),"bands":bands,"pipeline":"clay-cls-no-mask-v1","input":lineage["radiometric_preprocessing"]},"vector":vector}

if __name__=="__main__":
    p=argparse.ArgumentParser()
    for key in ("npz","lineage","checkpoint","metadata"): p.add_argument(key)
    p.add_argument("--device",default="cpu",choices=["cpu","cuda"])
    a=p.parse_args()
    print(json.dumps(encode(a.npz,json.loads(Path(a.lineage).read_text()),a.checkpoint,a.metadata,a.device),allow_nan=False))

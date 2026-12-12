# DeltaX GeoSearch · v0.1
Independent prototype on feature/deltax-geosearch; main and all other repositories unchanged.
## Run
Python 3.12 recommended. From geosearch/:
- python -m unittest -v test_core (synthetic vectors ONLY in isolated unit tests).
- python core.py catalog --bbox -90.2 13.1 -87.6 14.5 --start 2024-12-01 --end 2024-12-31 (national discovery example, not cooperative coordinates).
- python core.py ingest embeddings.jsonl
- python core.py search CHIP_ID
- python core.py publish CHIP_ID
- python core.py finding FINDING_ID
- pip install "mcp>=1,<2"; python mcp_server.py (stdio MCP; local database via DELTAX_GEOSEARCH_DB).
## Clay adapter
Install official Clay from https://github.com/Clay-foundation/model and obtain official v1.5 checkpoint and matching configs/metadata.yaml. Use python clay_encode.py chip.npz lineage.json checkpoint.ckpt metadata.yaml --device cpu. NPZ must contain pixels (C,128,128) calibrated to the scale expected by the official metadata and bands in official order. Lineage JSON requires id, scene_id, acquired_at (UTC), latitude, longitude, source exactly "Copernicus CDSE Sentinel-2 L2A", gsd_m=10, chip_pixels=128, radiometric_preprocessing, and measured quality percentages cloud_pct,water_pct,desert_pct,nodata_pct. No fabricated or default quality values. Adapter is unverified with real checkpoint; pin upstream revision before production. CPU inference is a possibility, not benchmarked.
## Pending before real results
Retrieve authoritative 25-cooperative register (do not use data/demo as truth). Use circles from verified coordinates and hectares for territorial QA; distinguish 1.28km context chip (163.84 ha) from productive AOI. Build CDSE-only authenticated pixel preparation, harmonize 10/20m bands, compute SCL cloud/water/nodata and separately validate desert classification, record QA and flag >1% for manual review. No image archive; retain derived vectors and necessary provenance, use temporary chips. Current engine conservatively rejects >1% chips. Verify source asset and chip lineage independently: metadata assertion alone is not proof. No official GeoNeMo stack installed; local SQLite knowledge base and independent MCP are interim, not NVIDIA GKB. Integrate GeoNeMo via https://nvidia.github.io/GeoNeMo/use/mcp.html after access and runtime verification. Do not infer carbon, land cover, counts or credit eligibility from similarity. No live satellite or production model results yet.
## References
https://documentation.dataspace.copernicus.eu/APIs/STAC.html
https://clay-foundation.github.io/model/tutorials/wall-to-wall.html
https://nvidia.github.io/GeoNeMo/get-started/requirements.html

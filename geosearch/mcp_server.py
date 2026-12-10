"""Standalone DeltaX MCP server, not NVIDIA's server. Local stdio only."""
import os
from mcp.server.fastmcp import FastMCP
from core import Store

mcp=FastMCP("DeltaX GeoSearch")
def store(): return Store(os.environ.get("DELTAX_GEOSEARCH_DB","geosearch.sqlite3"))

@mcp.tool()
def search_similar(chip_id:str,limit:int=10)->dict:
    """Rank previously indexed Copernicus Clay chips; candidates are not detections."""
    return store().search(chip_id,limit)

@mcp.tool()
def publish_finding(chip_id:str,limit:int=10)->dict:
    """Persist an unvalidated finding and full evidence to the local knowledge base."""
    return store().publish(chip_id,limit)

@mcp.tool()
def read_finding(finding_id:str)->dict:
    """Retrieve a stored evidence record."""
    return store().finding(finding_id)

if __name__=="__main__": mcp.run(transport="stdio")

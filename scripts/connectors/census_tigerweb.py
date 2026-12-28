"""Census TIGERweb service metadata connector; never an award or eligibility feed."""
from __future__ import annotations

from typing import Any, Optional

from base import BaseAdapter, ConnectorError, http_get_json


class CensusTIGERwebAdapter(BaseAdapter):
    def __init__(self, source_id: str = "us-fed-census-acs-tiger", base_url: str = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/", jurisdiction_code: str = "US") -> None:
        self.base_url = base_url.rstrip("/") + "/"
        self.endpoint = self.base_url + "State_County/MapServer?f=pjson"
        super().__init__(source_id, self.endpoint, jurisdiction_code,
                         "Census TIGERweb geography service metadata. Geography reference only; boundaries and ZCTAs are not USPS delivery routes or eligibility determinations.")

    def fetch(self, params: Optional[dict] = None) -> Any:
        return http_get_json(self.endpoint)

    def normalize(self, raw: Any) -> list[dict]:
        if not isinstance(raw, dict) or not isinstance(raw.get("layers"), list):
            raise ConnectorError("Census TIGERweb service response must contain a layers array")
        layers = []
        for layer in raw["layers"]:
            if isinstance(layer, dict) and isinstance(layer.get("id"), int) and layer.get("name"):
                layers.append({"layer_id": layer["id"], "name": str(layer["name"]), "geometry_type": layer.get("geometryType")})
        if not layers:
            raise ConnectorError("Census TIGERweb metadata contained no named layers")
        return [self.make_record(
            opportunity_id="census-tigerweb-state-county-metadata",
            title="Census TIGERweb State and County geography service metadata",
            agency="U.S. Census Bureau",
            status="reference_metadata",
            url="https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer",
            extra={
                "record_type": "reference_metadata",
                "service_name": raw.get("mapName") or raw.get("name") or "State_County",
                "current_version": raw.get("currentVersion"),
                "layers": layers,
            },
        )]

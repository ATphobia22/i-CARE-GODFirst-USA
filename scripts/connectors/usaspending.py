"""No-auth USAspending award-history connector; award observations are not grants."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from base import BaseAdapter, ConnectorError, http_post_json


FIELDS = [
    "Award ID", "Recipient Name", "Award Amount", "Start Date", "End Date",
    "Awarding Agency", "Awarding Sub Agency", "Award Type", "Description",
    "Place of Performance State Code", "Place of Performance State Name",
]


class USASpendingAdapter(BaseAdapter):
    def __init__(self, source_id: str = "us-fed-usaspending", base_url: str = "https://api.usaspending.gov/api/v2/", jurisdiction_code: str = "US") -> None:
        self.base_url = base_url.rstrip("/") + "/"
        self.endpoint = self.base_url + "search/spending_by_award/"
        super().__init__(source_id, self.endpoint, jurisdiction_code,
                         "USAspending public API award history. Records are historical award observations, not open opportunities, application links, or evidence of future eligibility.")

    def fetch(self, params: Optional[dict] = None) -> Any:
        options = params or {}
        limit = int(options.get("limit", 100))
        page = int(options.get("page", 1))
        if limit < 1 or limit > 100 or page < 1:
            raise ConnectorError("USAspending pagination must use limit 1-100 and page >= 1")
        start = str(options.get("start_date") or (datetime.now(timezone.utc).date() - timedelta(days=365)).isoformat())
        end = str(options.get("end_date") or datetime.now(timezone.utc).date().isoformat())
        try:
            start_date = datetime.strptime(start, "%Y-%m-%d").date()
            end_date = datetime.strptime(end, "%Y-%m-%d").date()
        except ValueError as exc:
            raise ConnectorError("USAspending date filters must be YYYY-MM-DD") from exc
        if end_date < start_date:
            raise ConnectorError("USAspending end_date must not precede start_date")
        filters = dict(options.get("filters") or {})
        # USAspending requires award_type_codes from ONE group only
        # (HTTP 422 otherwise, observed 2026-12-29). This connector is
        # grant-award history, so use the grants group only: 02 block,
        # 03 formula, 04 project, 05 cooperative agreement.
        filters.setdefault("award_type_codes", ["02", "03", "04", "05"])
        filters.setdefault("time_period", [{"start_date": start, "end_date": end}])
        if not isinstance(filters["award_type_codes"], list) or not filters["award_type_codes"]:
            raise ConnectorError("USAspending award_type_codes must be a non-empty list")
        payload = {
            "filters": filters,
            "fields": FIELDS,
            "page": page,
            "limit": limit,
            "sort": "Award Amount",
            "order": "desc",
        }
        return http_post_json(self.endpoint, payload)

    def normalize(self, raw: Any) -> list[dict]:
        if not isinstance(raw, dict) or not isinstance(raw.get("results"), list):
            raise ConnectorError("USAspending response must contain a results array")
        records = []
        for row in raw["results"]:
            if not isinstance(row, dict):
                continue
            award_id = str(row.get("Award ID") or row.get("generated_internal_id") or "").strip()
            if not award_id:
                continue
            recipient = str(row.get("Recipient Name") or "").strip() or None
            agency = str(row.get("Awarding Agency") or "").strip() or None
            title = str(row.get("Description") or "").strip() or f"Federal award {award_id}"
            amount = row.get("Award Amount")
            state = str(row.get("Place of Performance State Code") or "").strip() or None
            records.append(self.make_record(
                opportunity_id=f"usaspending-{award_id}",
                title=title[:500],
                agency=agency,
                open_date=row.get("Start Date"),
                close_date=None,
                status="historical_award",
                url=f"https://www.usaspending.gov/award/{award_id}",
                extra={
                    "record_type": "award_observation",
                    "award_id": award_id,
                    "recipient": recipient,
                    "award_amount": amount,
                    "award_type": row.get("Award Type"),
                    "awarding_sub_agency": row.get("Awarding Sub Agency"),
                    "place_of_performance_state": state,
                    "place_of_performance_state_name": row.get("Place of Performance State Name"),
                    "end_date": row.get("End Date"),
                },
            ))
        return records

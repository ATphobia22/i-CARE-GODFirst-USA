#!/usr/bin/env python3
"""Build the public i-CARE provider snapshot from authoritative open datasets.

The pipeline never scrapes private intake systems, never fabricates provider
records, and never labels an organization as currently available or eligible.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import io
import json
import re
import sys
import traceback
import urllib.request
import zipfile
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Iterable

IMLS_PAGE = "https://www.imls.gov/research-evaluation/surveys/public-libraries-survey-pls"
IMLS_SOURCE = "https://www.imls.gov/research-evaluation/surveys/public-libraries-survey-pls"
HRSA_WORKBOOK = "https://data.hrsa.gov/DataDownload/DD_Files/Health_Center_Service_Delivery_and_LookAlike_Sites.xlsx"
HUD_PHA_CSV = "https://hudgis-hud.opendata.arcgis.com/api/download/v1/items/3d6ef39026b94eb59ddb7ce28eb0b692/csv?layers=0"
CENSUS_GAZETTEER_PAGE = "https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.2026.html"
CENSUS_ZCTA_COUNTY_CROSSWALK = "https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_county20_natl.txt"
HRSA_LANDING = "https://data.hrsa.gov/data/download"
MAX_DOWNLOAD = 180 * 1024 * 1024
STATE_FIPS_TO_CODE = {
    "01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC",
    "12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY",
    "22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT",
    "31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH",
    "40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT",
    "50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY","60":"AS","66":"GU","69":"MP","72":"PR","78":"VI",
}

STATE_CODES = {
    "ALABAMA":"AL","ALASKA":"AK","ARIZONA":"AZ","ARKANSAS":"AR","CALIFORNIA":"CA",
    "COLORADO":"CO","CONNECTICUT":"CT","DELAWARE":"DE","DISTRICT OF COLUMBIA":"DC",
    "FLORIDA":"FL","GEORGIA":"GA","HAWAII":"HI","IDAHO":"ID","ILLINOIS":"IL",
    "INDIANA":"IN","IOWA":"IA","KANSAS":"KS","KENTUCKY":"KY","LOUISIANA":"LA",
    "MAINE":"ME","MARYLAND":"MD","MASSACHUSETTS":"MA","MICHIGAN":"MI","MINNESOTA":"MN",
    "MISSISSIPPI":"MS","MISSOURI":"MO","MONTANA":"MT","NEBRASKA":"NE","NEVADA":"NV",
    "NEW HAMPSHIRE":"NH","NEW JERSEY":"NJ","NEW MEXICO":"NM","NEW YORK":"NY",
    "NORTH CAROLINA":"NC","NORTH DAKOTA":"ND","OHIO":"OH","OKLAHOMA":"OK","OREGON":"OR",
    "PENNSYLVANIA":"PA","RHODE ISLAND":"RI","SOUTH CAROLINA":"SC","SOUTH DAKOTA":"SD",
    "TENNESSEE":"TN","TEXAS":"TX","UTAH":"UT","VERMONT":"VT","VIRGINIA":"VA",
    "WASHINGTON":"WA","WEST VIRGINIA":"WV","WISCONSIN":"WI","WYOMING":"WY",
    "PUERTO RICO":"PR","AMERICAN SAMOA":"AS","GUAM":"GU",
    "NORTHERN MARIANA ISLANDS":"MP","U.S. VIRGIN ISLANDS":"VI","VIRGIN ISLANDS":"VI",
}
USER_AGENT = "i-CARE-GODFirst-USA-CommunityProviderIndex/1.0 (+https://github.com/ATphobia22/i-CARE-GODFirst-USA)"
ALIASES = {
    "name": ("LIBNAME", "SITE NAME", "HEALTH CENTER NAME", "HEALTH CENTER SITE NAME", "ORGANIZATION NAME", "NAME", "NAME OF CENTER", "AJC NAME", "AMERICAN JOB CENTER NAME", "CENTER NAME", "LOCATION NAME", "WDB NAME", "BOARD NAME", "LOCAL WORKFORCE DEVELOPMENT BOARD", "LOCAL WORKFORCE DEVELOPMENT BOARD NAME", "WORKFORCE DEVELOPMENT BOARD", "WORKFORCE DEVELOPMENT BOARD NAME"),
    "address": ("ADDRESS", "SITE ADDRESS", "SITE ADDRESS 1", "STREET ADDRESS", "ADDRESS LINE 1", "ADDRESS 1", "ADDRESS1", "PHYSICAL ADDRESS", "MAILING ADDRESS"),
    "city": ("CITY", "SITE CITY"),
    "state": ("STABR", "STATE", "SITE STATE ABBREVIATION", "SITE STATE", "STATE ABBREVIATION", "STATE CODE", "STATE NAME"),
    "zip": ("ZIP", "ZIP CODE", "SITE ZIP", "SITE ZIP CODE", "SITE POSTAL CODE", "POSTAL CODE", "POSTAL ZIP"),
    "county": ("CNTY", "COUNTY", "COUNTY NAME", "SITE COUNTY", "COMPLETE COUNTY NAME", "COUNTY EQUIVALENT NAME", "COUNTY DESCRIPTION"),
    "service_counties": ("COUNTIES SERVED", "SERVICE AREA COUNTIES", "COUNTY SERVICE AREA", "SERVICE AREA"),
    "phone": ("PHONE", "TELEPHONE", "SITE PHONE", "PHONE NUMBER", "SITE PHONE NUMBER", "SITE TELEPHONE NUMBER", "CONTACT PHONE", "MAIN PHONE"),
    "website": ("WEBADDR", "WEBSITE", "SITE WEBSITE", "SITE WEB ADDRESS", "WEB ADDRESS", "WEB SITE URL", "URL"),
    "lat": ("LATITUDE", "LATITIude", "SITE LATITUDE", "LAT", "GEOCODING ARTIFACT ADDRESS PRIMARY Y COORDINATE"),
    "lon": ("LONGITUD", "LONGITUDE", "SITE LONGITUDE", "LON", "LONG", "GEOCODING ARTIFACT ADDRESS PRIMARY X COORDINATE"),
    "status": ("STATSTRU", "STATUS", "SITE STATUS", "SITE STATUS DESCRIPTION", "OPERATIONAL STATUS", "CENTER CLOSURE Y/N", "CENTER STATUS", "CENTER IS OPEN"),
    "id": ("FSCSKEY", "SITE ID", "EHB SITE ID", "LOCATION ID", "HEALTH CENTER SITE ID", "BPHC ASSIGNED NUMBER", "HEALTH CENTER NUMBER", "ID", "AJC ID", "CENTER ID", "EMAIL LIST ID", "ADDRESS ID", "BOARD ID", "WDB ID"),
    "sequence": ("FSCS_SEQ", "SITE SEQUENCE", "OUTLET SEQUENCE"),
}

INDIANA_COUNTIES = {
    "Adams","Allen","Bartholomew","Benton","Blackford","Boone","Brown","Carroll","Cass","Clark","Clay","Clinton","Crawford","Daviess","Dearborn","Decatur","DeKalb","Delaware","Dubois","Elkhart","Fayette","Floyd","Fountain","Franklin","Fulton","Gibson","Grant","Greene","Hamilton","Hancock","Harrison","Hendricks","Henry","Howard","Huntington","Jackson","Jasper","Jay","Jefferson","Jennings","Johnson","Knox","Kosciusko","LaGrange","Lake","LaPorte","Lawrence","Madison","Marion","Marshall","Martin","Miami","Monroe","Montgomery","Morgan","Newton","Noble","Ohio","Orange","Owen","Parke","Perry","Pike","Porter","Posey","Pulaski","Putnam","Randolph","Ripley","Rush","St. Joseph","Scott","Shelby","Spencer","Starke","Steuben","Sullivan","Switzerland","Tippecanoe","Tipton","Union","Vanderburgh","Vermillion","Vigo","Wabash","Warren","Warrick","Washington","Wayne","Wells","White","Whitley"
}
INDIANA_COUNTY_LOOKUP = {name.casefold(): name for name in INDIANA_COUNTIES}
CAA_KEYWORDS = ("community action","brightpoint","cape","tri-cap","area five","area iv","real services","lincoln hills","hoosier uplands","southeastern indiana","ohio valley opportunities","north central community","northwest indiana community","human services","interlocal","pace community","south central community","western indiana community","community and family services")

class Links(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.links: list[tuple[str, str]] = []
        self.current_href: str | None = None
        self.current_text: list[str] = []
    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "a":
            self.current_href = dict(attrs).get("href")
            self.current_text = []
    def handle_data(self, data: str) -> None:
        if self.current_href is not None:
            self.current_text.append(data)
    def handle_endtag(self, tag: str) -> None:
        if tag == "a" and self.current_href is not None:
            self.links.append((" ".join(self.current_text).strip(), self.current_href))
            self.current_href = None
            self.current_text = []

class ACFCSBGContactDirectory(HTMLParser):
    """Read ACF's published state/territory CSBG program-contact column."""
    def __init__(self) -> None:
        super().__init__()
        self.heading = ""
        self.in_heading = False
        self.heading_parts: list[str] = []
        self.in_row = False
        self.in_cell = False
        self.cells: list[dict[str, Any]] = []
        self.cell_parts: list[str] = []
        self.cell_links: list[str] = []
        self.current_href: str | None = None
        self.rows: list[dict[str, Any]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        if tag == "h3":
            self.in_heading = True
            self.heading_parts = []
        elif tag == "tr":
            self.in_row = True
            self.cells = []
        elif tag in {"td", "th"} and self.in_row:
            self.in_cell = True
            self.cell_parts = []
            self.cell_links = []
        elif tag == "br" and self.in_cell:
            self.cell_parts.append("\n")
        elif tag == "a" and self.in_cell:
            self.current_href = attributes.get("href") or ""

    def handle_data(self, data: str) -> None:
        if self.in_heading:
            self.heading_parts.append(data)
        if self.in_cell:
            self.cell_parts.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "a" and self.in_cell and self.current_href is not None:
            self.cell_links.append(self.current_href)
            self.current_href = None
        elif tag in {"td", "th"} and self.in_cell:
            self.cells.append({"text": "".join(self.cell_parts), "links": self.cell_links[:]})
            self.in_cell = False
        elif tag == "tr" and self.in_row:
            if self.heading and self.cells:
                self.rows.append({"jurisdiction": self.heading, "cells": self.cells[:]})
            self.in_row = False
            self.in_cell = False
        elif tag == "h3" and self.in_heading:
            self.heading = " ".join("".join(self.heading_parts).split())
            self.in_heading = False


def read_acf_csbg_contacts(payload: bytes, retrieved_at: str) -> list[dict[str, Any]]:
    """Load the validated ACF contact snapshot or parse an ACF HTML table fixture."""
    if payload.lstrip().startswith(b"{"):
        try:
            artifact = json.loads(payload.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise RuntimeError("ACF CSBG contact artifact is not valid UTF-8 JSON") from error
        source_url = "https://acf.gov/ocs/data/map/csbg-map-state-and-territory-grantee-contact-information"
        if artifact.get("schema") != "icare.acf_csbg_contacts.v1" or not isinstance(artifact.get("contacts"), list):
            raise RuntimeError("ACF CSBG contact artifact schema validation failed")
        if artifact.get("source_url") != source_url:
            raise RuntimeError("ACF CSBG contact artifact source URL is not authoritative")
        contacts = artifact["contacts"]
        if len(contacts) < 50:
            raise RuntimeError(f"ACF CSBG contact artifact has too few jurisdictions: {len(contacts)}")
        seen: set[str] = set()
        validated = []
        for record in contacts:
            if not isinstance(record, dict):
                raise RuntimeError("ACF CSBG contact artifact contains a non-object record")
            code = str(record.get("state") or "")
            if code not in STATE_FIPS_TO_CODE.values() or code in seen:
                raise RuntimeError(f"ACF CSBG contact artifact has an invalid or duplicate jurisdiction: {code}")
            if record.get("source_id") != "acf-csbg-state-territory-contacts" or record.get("source_url") != source_url:
                raise RuntimeError(f"ACF CSBG contact record has inconsistent provenance: {code}")
            if record.get("category") != "community-action-state-office" or record.get("service_states") != [code]:
                raise RuntimeError(f"ACF CSBG contact record has invalid statewide routing metadata: {code}")
            if record.get("availability_status") != "UNKNOWN" or record.get("eligibility_status") != "NOT_ASSESSED":
                raise RuntimeError(f"ACF CSBG contact record overstates service status: {code}")
            seen.add(code)
            validated.append(record)
        return sorted(validated, key=lambda item: item["state"])
    parser = ACFCSBGContactDirectory()
    parser.feed(payload.decode("utf-8", errors="replace"))
    jurisdiction_codes = {name.casefold(): code for name, code in STATE_CODES.items()}
    jurisdiction_codes.update({
        "commonwealth of the northern mariana islands": "MP",
        "northern mariana islands": "MP",
        "u.s. virgin islands": "VI",
        "virgin islands": "VI",
        "united states virgin islands": "VI",
    })
    source_url = "https://acf.gov/ocs/data/map/csbg-map-state-and-territory-grantee-contact-information"
    records: dict[str, dict[str, Any]] = {}
    for row in parser.rows:
        code = jurisdiction_codes.get(row["jurisdiction"].casefold())
        if not code or len(row["cells"]) < 2:
            continue
        program = row["cells"][1]
        official = row["cells"][0]
        selected = program
        text = selected["text"]
        phone_match = re.search(r"(?:Tel(?:ephone)?|Phone)\s*:\s*([+()0-9.\-\s/]+)", text, re.IGNORECASE)
        email_match = re.search(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", text)
        if not phone_match and not email_match:
            selected = official
            text = selected["text"]
            phone_match = re.search(r"(?:Tel(?:ephone)?|Phone)\s*:\s*([+()0-9.\-\s/]+)", text, re.IGNORECASE)
            email_match = re.search(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", text)
        phone = re.sub(r"\s+", " ", phone_match.group(1)).strip(" .-/") if phone_match else None
        email = email_match.group(0).strip(".,;") if email_match else None
        links = selected["links"] + program["links"] + official["links"]
        website = next((href for href in links if href.startswith("https://") and "acf.gov/" not in href.lower()), None)
        lines = [line.strip() for line in text.replace("\xa0", " ").splitlines() if line.strip()]
        address_lines = []
        city = None
        zip_code = None
        for index, line in enumerate(lines):
            match = re.match(r"^(.+?),\s*[^,]*?\s+(\d{5})(?:-\d{4})?$", line)
            if match:
                city = match.group(1).strip(" ,")
                zip_code = match.group(2)
                address_lines.append(line)
                break
            if re.search(r"\b(?:phone|tel|telephone|fax|email|web|website)\s*:", line, re.IGNORECASE):
                continue
            if "@" in line or line.lower().startswith(("http://", "https://")):
                continue
            if len(address_lines) < 8:
                address_lines.append(line)
        if len(address_lines) >= 3:
            address_lines = address_lines[2:]
        address = ", ".join(address_lines)[:500] or None
        records[code] = {
            "id": "acf-csbg:" + code,
            "name": row["jurisdiction"] + " CSBG State Program Office",
            "category": "community-action-state-office",
            "address": address,
            "city": city,
            "state": code,
            "zip": zip_code,
            "county": None,
            "county_fips": None,
            "service_counties": [],
            "service_states": [code],
            "phone": phone,
            "email": email,
            "website": website,
            "lat": None,
            "lon": None,
            "geocode_precision": "STATEWIDE_REFERRAL",
            "source_id": "acf-csbg-state-territory-contacts",
            "source_url": source_url,
            "source_as_of": "Retrieved " + retrieved_at + "; not a service-status date",
            "services": ["csbg-state-office-referral", "community-action-network-referral"],
            "referral_instructions": "Ask this state or territory CSBG office which eligible local Community Action agency serves your county or municipality and which local program is currently accepting applications. The state office is a routing contact, not a guarantee of direct assistance.",
            "record_status": "ACF_STATE_TERRITORY_CSGB_PROGRAM_CONTACT",
            "verification_status": "SOURCE_DATASET_MATCH",
            "contact_status": "PUBLISHED_BY_ACF_NOT_INDEPENDENTLY_CONFIRMED",
            "availability_status": "UNKNOWN",
            "eligibility_status": "NOT_ASSESSED",
        }
    return [records[code] for code in sorted(records)]


def read_imls_outlets(payload: bytes, source_url: str, source_as_of: str) -> list[dict[str, Any]]:
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        names = [name for name in archive.namelist() if name.lower().endswith(".csv") and "outlet" in name.lower()]
        if not names:
            raise RuntimeError("IMLS CSV archive did not contain the FY2024 outlet file")
        raw = archive.read(names[0]).decode("utf-8-sig", errors="replace")
    sample = raw[:8192]
    dialect = csv.Sniffer().sniff(sample, delimiters=",\t;")
    reader = csv.DictReader(io.StringIO(raw), dialect=dialect)
    providers = []
    for record in reader:
        provider = make_provider("imls-pls-fy2024", source_url, "library", record, source_as_of)
        if provider and provider.get("zip"):
            providers.append(provider)
    return providers

class TableRows(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.in_row = False
        self.in_anchor = False
        self.row_text: list[str] = []
        self.row_links: list[dict[str, str]] = []
        self.anchor: dict[str, str] | None = None
        self.rows: list[dict[str, Any]] = []
    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "tr":
            self.in_row = True
            self.row_text = []
            self.row_links = []
        elif self.in_row and tag == "a":
            self.in_anchor = True
            self.anchor = {"href": dict(attrs).get("href") or "", "text": ""}
            self.row_links.append(self.anchor)
    def handle_data(self, data: str) -> None:
        if self.in_row:
            self.row_text.append(data)
            if self.in_anchor and self.anchor is not None:
                self.anchor["text"] += data
    def handle_endtag(self, tag: str) -> None:
        if tag == "a":
            self.in_anchor = False
            self.anchor = None
        elif tag == "tr" and self.in_row:
            self.rows.append({"text": " ".join(" ".join(self.row_text).split()), "links": self.row_links})
            self.in_row = False

def discover_careeronestop_downloads(ajc_page_html: bytes, wdb_page_html: bytes) -> tuple[str, str]:
    from urllib.parse import urljoin, urlsplit
    def find_xlsx(page_html: bytes, page_url: str, dataset_label: str) -> str:
        parser = Links()
        parser.feed(page_html.decode("utf-8", errors="replace"))
        candidates = []
        for label, href in parser.links:
            absolute = urljoin(page_url, href)
            parsed = urlsplit(absolute)
            if (
                parsed.scheme == "https"
                and parsed.hostname == "www.careeronestop.org"
                and parsed.path.startswith("/TridionMultimedia/")
                and parsed.path.lower().endswith(".xlsx")
            ):
                candidates.append(absolute)
        unique = sorted(set(candidates))
        if len(unique) != 1:
            raise RuntimeError(
                f"CareerOneStop {dataset_label} download page must expose exactly one official XLSX file; found {len(unique)}"
            )
        return unique[0]
    return (
        find_xlsx(
            ajc_page_html,
            "https://www.careeronestop.org/Developers/Data/comprehensive-and-affiliate-american-job-centers.aspx",
            "American Job Centers",
        ),
        find_xlsx(
            wdb_page_html,
            "https://www.careeronestop.org/Developers/Data/local-workforce-development-boards.aspx",
            "Local Workforce Development Boards",
        ),
    )

def read_careeronestop_dataset(payload: bytes, source_id: str, source_url: str, category: str, source_as_of: str) -> list[dict[str, Any]]:
    try:
        from openpyxl import load_workbook
    except ImportError as error:
        raise RuntimeError("openpyxl is required to process the official CareerOneStop XLSX") from error
    candidates: list[tuple[str, bytes]] = []
    if zipfile.is_zipfile(io.BytesIO(payload)):
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            names = archive.namelist()
            if "xl/workbook.xml" in names:
                candidates.append(("workbook.xlsx", payload))
            else:
                for name in names:
                    if name.lower().endswith((".xlsx", ".xlsm", ".csv")) and not name.startswith("__MACOSX/"):
                        candidates.append((name.lower(), archive.read(name)))
    else:
        candidates.append(("dataset.csv", payload))
    providers: dict[str, dict[str, Any]] = {}
    for filename, content in candidates:
        rows: list[dict[str, Any]] = []
        if filename.endswith((".xlsx", ".xlsm", ".xls")):
            workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
            for sheet in workbook.worksheets:
                header_row = None
                headers: list[str] = []
                for row_number, values in enumerate(sheet.iter_rows(min_row=1, max_row=min(sheet.max_row or 1, 30), values_only=True), start=1):
                    normalized = set(normalized_headers(values))
                    if len(normalized.intersection({"NAME","NAMEOFCENTER","AJCNAME","AMERICANJOBCENTERNAME","CENTERNAME","LOCATIONNAME","WDBNAME","BOARDNAME","LOCALWORKFORCEDEVELOPMENTBOARD","LOCALWORKFORCEDEVELOPMENTBOARDNAME","WORKFORCEDEVELOPMENTBOARDNAME"})) >= 1 and len(normalized.intersection({"ADDRESS","ADDRESS1","STREETADDRESS","PHYSICALADDRESS"})) >= 1 and len(normalized.intersection({"STATE","STATEABBREVIATION","STABR"})) >= 1:
                        header_row = row_number
                        headers = [str(value or "").strip() for value in values]
                        break
                if header_row is None:
                    continue
                for values in sheet.iter_rows(min_row=header_row + 1, values_only=True):
                    row = {headers[index]: value for index, value in enumerate(values) if index < len(headers) and headers[index]}
                    if row:
                        rows.append(row)
        else:
            text = content.decode("utf-8-sig", errors="replace")
            try:
                dialect = csv.Sniffer().sniff(text[:8192], delimiters=",|\\t")
            except csv.Error:
                dialect = csv.excel
            rows.extend(dict(row) for row in csv.DictReader(io.StringIO(text), dialect=dialect))
        for row in rows:
            provider = make_provider(source_id, source_url, category, row, source_as_of)
            if not provider:
                continue
            normalized_row = {key: row[original] for key, original in normalized_headers(row.keys()).items()}
            if category == "american-job-center":
                closure = pick(normalized_row, "status").strip().casefold()
                if closure in {"y", "yes", "closed", "inactive", "not open"}:
                    continue
                if not (provider["zip"] or (provider["lat"] is not None and provider["lon"] is not None)):
                    continue
            service_area = pick(normalized_row, "service_counties")
            counties = []
            if category == "workforce-board" and service_area:
                for county_name in re.split(r"[,;|/]+", service_area):
                    county_name = county_name.strip()
                    if county_name and len(county_name) <= 60 and county_name.casefold() not in {"all counties", "statewide", "state wide"}:
                        counties.append(county_name if county_name.casefold().endswith("county") else county_name + " County")
            provider["service_counties"] = sorted(set(counties))
            # CareerOneStop's local WDB spreadsheet contains office contacts but
            # no complete county/state service-area geometry. Do not infer a
            # statewide service footprint from the board's office state.
            provider["service_states"] = []
            provider["record_status"] = "INCLUDED_IN_CAREERONESTOP_DATASET"
            providers[provider["id"]] = provider
    if not providers:
        raise RuntimeError("CareerOneStop dataset contained no rows matching the expected provider schema: " + source_id)
    return sorted(providers.values(), key=lambda item: (item["state"] or "", item["zip"] or "", item["name"].lower(), item["id"]))

def read_hud_phas(payload: bytes, source_url: str, source_as_of: str) -> list[dict[str, Any]]:
    raw = payload.decode("utf-8-sig", errors="replace")
    sample = raw[:8192]
    dialect = csv.Sniffer().sniff(sample, delimiters=",|\\t")
    reader = csv.DictReader(io.StringIO(raw), dialect=dialect)
    providers = []
    for row in reader:
        code = str(row.get("PARTICIPANT_CODE") or "").strip()
        name = str(row.get("FORMAL_PARTICIPANT_NAME") or "").strip()
        zip_code = re.sub(r"[^0-9]", "", str(row.get("STD_ZIP5") or ""))[:5]
        if not code or not name or len(zip_code) != 5:
            continue
        state = str(row.get("STD_ST") or "").strip().upper()
        county = str(row.get("CURCNTY_NM") or row.get("CNTY_NM2KX") or "").strip()
        county_code = re.sub(r"[^0-9]", "", str(row.get("CURCNTY") or row.get("CNTY2KX") or ""))
        state_fips = re.sub(r"[^0-9]", "", str(row.get("STATE2KX") or ""))
        county_fips = (state_fips.zfill(2) + county_code.zfill(3)) if len(county_code) <= 3 and state_fips else None
        geocode_level = str(row.get("LVL2KX") or "").strip().upper()
        lat = coordinate(str(row.get("LAT") or ""), -90, 90) if geocode_level in {"R", "4"} else None
        lon = coordinate(str(row.get("LON") or ""), -180, 180) if geocode_level in {"R", "4"} else None
        if lat is None or lon is None:
            lat, lon = None, None
        address = str(row.get("STD_ADDR") or "").strip()
        city = str(row.get("STD_CITY") or "").strip()
        phone = str(row.get("HA_PHN_NUM") or "").strip()
        providers.append({
            "id": "hud-pha:" + code,
            "name": name[:200],
            "category": "housing-authority",
            "address": address[:200] or None,
            "city": city[:100] or None,
            "state": state or None,
            "zip": zip_code,
            "county": county[:100] or None,
            "county_fips": county_fips,
            "service_counties": [],
            "phone": phone[:40] or None,
            "website": None,
            "lat": lat,
            "lon": lon,
            "geocode_precision": "HUD_ROOFTOP_OR_ZIP4" if lat is not None and lon is not None else "ZIP_CENTROID_PENDING",
            "source_id": "hud-public-housing-authorities",
            "source_url": source_url,
            "source_as_of": source_as_of,
            "services": ["public-housing-referral", "housing-choice-voucher", "housing-assistance"],
            "record_status": "INCLUDED_IN_HUD_PUBLIC_DATASET",
            "verification_status": "SOURCE_DATASET_MATCH",
            "contact_status": "NOT_INDEPENDENTLY_CONFIRMED",
            "availability_status": "UNKNOWN",
            "eligibility_status": "NOT_ASSESSED",
        })
    if not providers:
        raise RuntimeError("HUD PHA CSV had no records matching the published schema")
    return providers

def read_hrsa_workbook(payload: bytes, source_url: str, source_as_of: str) -> list[dict[str, Any]]:
    try:
        from openpyxl import load_workbook
    except ImportError as error:
        raise RuntimeError("openpyxl is required to process the official HRSA XLSX") from error
    workbook = load_workbook(io.BytesIO(payload), read_only=True, data_only=True)
    providers: list[dict[str, Any]] = []
    header_aliases = {re.sub(r"[^A-Z0-9]", "", alias.upper()) for alias in ALIASES["name"] + ALIASES["address"] + ALIASES["state"]}
    for sheet in workbook.worksheets:
        header_row = None
        print(f"Inspecting HRSA worksheet: {sheet.title}", flush=True)
        for row_number, values in enumerate(sheet.iter_rows(min_row=1, max_row=30, values_only=True), start=1):
            normalized = {re.sub(r"[^A-Z0-9]", "", str(value or "").upper()) for value in values}
            if len(normalized & header_aliases) >= 3:
                header_row = row_number
                headers = [str(value or "") for value in values]
                break
        if header_row is None:
            preview = list(sheet.iter_rows(min_row=1, max_row=min(sheet.max_row or 1, 8), max_col=min(sheet.max_column or 1, 40), values_only=True))
            print(f"HRSA header scan did not match; worksheet preview: {preview!r}", flush=True)
            continue
        print(f"HRSA selected header row {header_row}: {headers!r}", flush=True)
        for row_index, values in enumerate(sheet.iter_rows(min_row=header_row + 1, values_only=True), start=header_row + 1):
            if row_index <= header_row + 3:
                print(f"HRSA sample data row {row_index}: {values[:20]!r}", flush=True)
            record = {headers[index]: value for index, value in enumerate(values) if index < len(headers) and headers[index]}
            provider = make_provider("hrsa-health-centers", source_url, "health-center", record, source_as_of)
            if provider and provider.get("zip"):
                providers.append(provider)
        if providers:
            break
    workbook.close()
    if not providers:
        raise RuntimeError("HRSA workbook had no rows matching the expected health-center schema")
    return providers

def read_zcta_county_crosswalk(payload: bytes) -> dict[str, dict[str, str]]:
    raw = payload.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(raw), delimiter="|")
    selected: dict[str, tuple[float, dict[str, str]]] = {}
    for row in reader:
        zip_code = re.sub(r"[^0-9]", "", str(row.get("GEOID_ZCTA5_20", "")))
        county_fips = re.sub(r"[^0-9]", "", str(row.get("GEOID_COUNTY_20", "")))
        if len(zip_code) != 5 or len(county_fips) != 5:
            continue
        state = STATE_FIPS_TO_CODE.get(county_fips[:2])
        if not state:
            continue
        try:
            overlap = float(row.get("AREALAND_PART") or 0)
        except (TypeError, ValueError):
            overlap = 0.0
        value = {"state": state, "county_fips": county_fips, "county": str(row.get("NAMELSAD_COUNTY_20") or "").strip()}
        if zip_code not in selected or overlap > selected[zip_code][0]:
            selected[zip_code] = (overlap, value)
    return {zip_code: value for zip_code, (_, value) in selected.items()}

def read_zcta_centroids(payload: bytes) -> dict[str, dict[str, float | str]]:
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        candidates = [name for name in archive.namelist() if name.lower().endswith((".txt", ".tsv", ".csv")) and ("zcta" in name.lower() or "gaz" in name.lower())]
        if not candidates:
            candidates = [name for name in archive.namelist() if name.lower().endswith((".txt", ".tsv", ".csv"))]
        if not candidates:
            raise RuntimeError("Census ZCTA Gazetteer archive contains no delimited data file")
        raw = archive.read(candidates[0]).decode("utf-8-sig", errors="replace")
    first = raw.splitlines()[0]
    delimiter = "|" if first.count("|") > first.count("\t") else "\t"
    reader = csv.DictReader(io.StringIO(raw), delimiter=delimiter)
    result: dict[str, dict[str, float | str]] = {}
    for row in reader:
        normalized = normalized_headers(row.keys())
        mapped = {key: row[value] for key, value in normalized.items()}
        zip_code = re.sub(r"[^0-9]", "", str(mapped.get("GEOID", "")))
        lat = coordinate(str(mapped.get("INTPTLAT", "")), -90, 90)
        lon = coordinate(str(mapped.get("INTPTLONG", "")), -180, 180)
        if len(zip_code) == 5 and lat is not None and lon is not None:
            result[zip_code] = {"lat": lat, "lon": lon, "precision": "CENSUS_ZCTA_CENTROID"}
    if not result:
        raise RuntimeError("Census ZCTA Gazetteer produced no valid centroids")
    return result

def summarize_state_coverage(providers: list[dict[str, Any]]) -> tuple[dict[str, dict[str, int]], list[str]]:
    states = set(STATE_FIPS_TO_CODE.values())
    coverage: dict[str, dict[str, int]] = {}
    category_keys = {"library": "libraries", "health-center": "health_centers", "housing-authority": "housing_authorities", "community-action": "community_action_sites", "community-action-state-office": "community_action_state_offices", "american-job-center": "american_job_centers", "workforce-board": "workforce_boards"}
    for provider in providers:
        state = str(provider.get("state") or "").upper()
        if state not in states:
            continue
        row = coverage.setdefault(state, {"providers": 0, "libraries": 0, "health_centers": 0, "housing_authorities": 0, "american_job_centers": 0, "workforce_boards": 0, "community_action_sites": 0, "community_action_state_offices": 0})
        row["providers"] += 1
        key = category_keys.get(provider.get("category"))
        if key:
            row[key] += 1
    return dict(sorted(coverage.items())), sorted(states - set(coverage))

def build_snapshot(imls_bytes: bytes, hrsa_bytes: bytes, hud_pha_bytes: bytes, ajc_bytes: bytes, wdb_bytes: bytes, zcta_bytes: bytes, crosswalk_bytes: bytes, indiana_caa_html: bytes, nascsp_index_html: bytes, acf_csbg_html: bytes, imls_url: str, hrsa_url: str, hud_pha_url: str, ajc_url: str, wdb_url: str, zcta_url: str, crosswalk_url: str, indiana_caa_url: str, nascsp_index_url: str, acf_csbg_url: str, generated_at: str | None = None) -> dict[str, Any]:
    stamp = generated_at or datetime.now(timezone.utc).isoformat()
    print("Parsing IMLS public-library outlet records", flush=True)
    libraries = read_imls_outlets(imls_bytes, imls_url, "FY2024")
    print(f"Parsed {len(libraries)} IMLS outlet records", flush=True)
    print("Parsing HRSA health-center records", flush=True)
    health_centers = read_hrsa_workbook(hrsa_bytes, hrsa_url, "2026-09-02")
    print(f"Parsed {len(health_centers)} HRSA site records", flush=True)
    print("Parsing HUD public housing authority records", flush=True)
    housing_authorities = read_hud_phas(hud_pha_bytes, hud_pha_url, "2026-10-25")
    print(f"Parsed {len(housing_authorities)} HUD PHA records", flush=True)
    print("Parsing CareerOneStop American Job Center and local WDB datasets", flush=True)
    american_job_centers = read_careeronestop_dataset(ajc_bytes, "dol-american-job-centers", ajc_url, "american-job-center", "2026-09")
    workforce_boards = read_careeronestop_dataset(wdb_bytes, "dol-local-workforce-boards", wdb_url, "workforce-board", "2026-09")
    print(f"Parsed {len(american_job_centers)} American Job Centers and {len(workforce_boards)} workforce boards", flush=True)
    print("Parsing Census ZIP Code Tabulation Area centroids", flush=True)
    centroids = read_zcta_centroids(zcta_bytes)
    print(f"Parsed {len(centroids)} Census ZCTA centroids", flush=True)
    print("Parsing Census ZCTA-to-county relationship file", flush=True)
    county_crosswalk = read_zcta_county_crosswalk(crosswalk_bytes)
    for zip_code, centroid in centroids.items():
        geography = county_crosswalk.get(zip_code)
        if geography:
            centroid.update(geography)
            centroid["county_assignment"] = "LARGEST_LAND_OVERLAP"
    print(f"Parsed {len(county_crosswalk)} ZCTA-to-county relationships", flush=True)
    indiana_caa_sites = read_indiana_caa_directory(indiana_caa_html, stamp[:10])
    print(f"Parsed {len(indiana_caa_sites)} INCAA local CAA intake listings", flush=True)
    nascsp_state_contacts = read_nascsp_state_contacts(nascsp_index_html, stamp[:10])
    print(f"Parsed {len(nascsp_state_contacts)} NASCSP state directory links", flush=True)
    acf_csbg_contacts = read_acf_csbg_contacts(acf_csbg_html, stamp[:10])
    acf_csbg_retrieved_at = next((str(row.get("source_as_of", "")).removeprefix("Retrieved ").split(";")[0] for row in acf_csbg_contacts if row.get("source_as_of")), stamp[:10])
    print(f"Parsed {len(acf_csbg_contacts)} official ACF state/territory CSBG contacts; source snapshot retrieved {acf_csbg_retrieved_at}", flush=True)
    providers = libraries + health_centers + housing_authorities + american_job_centers + workforce_boards + indiana_caa_sites + nascsp_state_contacts + acf_csbg_contacts
    seen: set[str] = set()
    unique = []
    for provider in providers:
        if provider["id"] in seen:
            continue
        seen.add(provider["id"])
        centroid = centroids.get(provider["zip"] or "")
        if (provider["lat"] is None or provider["lon"] is None) and centroid:
            provider["lat"], provider["lon"] = centroid["lat"], centroid["lon"]
            provider["geocode_precision"] = "ZIP_CENTROID"
        if centroid:
            provider["state"] = provider["state"] or centroid.get("state")
            provider["county"] = provider["county"] or centroid.get("county")
            provider["county_fips"] = centroid.get("county_fips")
        unique.append(provider)
    unique.sort(key=lambda item: (item["state"] or "", item["zip"] or "", item["name"].lower(), item["id"]))
    coverage_by_state, states_without_source_records = summarize_state_coverage(unique)
    return {
        "schema": "icare.community_providers.v1",
        "generated_at": stamp,
        "geography_method": "Census 2026 ZCTA internal-point centroid joined by five-digit ZIP, plus Census 2020 ZCTA-to-county relationship crosswalk; multi-county ZCTAs are assigned to the county with the largest land-area overlap. ZCTAs approximate USPS ZIP geography and are not exact postal delivery areas.",
        "provider_status_policy": "SOURCE_DATASET_MATCH confirms source inclusion only. Contact details are not independently confirmed. Availability is UNKNOWN and eligibility is NOT_ASSESSED.",
        "sources": {
            "imls_pls": {"status": "OBSERVED", "source_url": imls_url, "as_of": "FY2024", "records": len(libraries), "dataset": "Public Libraries Survey FY2024 Outlet public-use file"},
            "hrsa_health_centers": {"status": "OBSERVED", "source_url": hrsa_url, "as_of": "2026-09-02", "records": len(health_centers), "dataset": "Health Center Service Delivery and Look-Alike Sites"},
            "hud_public_housing_authorities": {"status": "OBSERVED", "source_url": hud_pha_url, "as_of": "2026-10-25", "records": len(housing_authorities), "dataset": "HUD Public Housing Authorities; quarterly refresh; only LVL2KX R/4 coordinates used"},
            "dol_american_job_centers": {"status": "OBSERVED", "source_url": ajc_url, "as_of": "2026-09", "records": len(american_job_centers), "dataset": "CareerOneStop Comprehensive and Affiliate American Job Centers"},
            "dol_local_workforce_boards": {"status": "OBSERVED", "source_url": wdb_url, "as_of": "2026-09", "records": len(workforce_boards), "dataset": "CareerOneStop Local Workforce Development Boards"},
            "census_zcta": {"status": "OBSERVED", "source_url": zcta_url, "as_of": "2026 Gazetteer", "records": len(centroids), "dataset": "ZIP Code Tabulation Areas Gazetteer File"},
            "census_zcta_county": {"status": "OBSERVED", "source_url": crosswalk_url, "as_of": "2020 Census", "records": len(county_crosswalk), "dataset": "2020 ZCTA to County Relationship File"},
            "incaa_indiana": {"status": "OBSERVED_WITH_STALENESS_WARNING", "source_url": indiana_caa_url, "as_of": stamp[:10], "records": len(indiana_caa_sites), "dataset": "Indiana Community Action Association county-level Energy Assistance intake directory", "warning": "Source page includes 2024-2025 EAP dates; use as contact locator only and confirm current intake."},
            "nascsp_state_contacts": {"status": "OBSERVED" if nascsp_state_contacts else "UNAVAILABLE_OR_NO_STATE_LINKS", "source_url": nascsp_index_url, "retrieved_at": stamp, "records": len(nascsp_state_contacts), "dataset": "NASCSP state CSBG/WAP directory links", "warning": "Directory links only; not direct local service providers."},
            "acf_csbg_state_territory_contacts": {"status": "OBSERVED" if acf_csbg_contacts else "UNAVAILABLE", "source_url": acf_csbg_url, "retrieved_at": acf_csbg_retrieved_at, "records": len(acf_csbg_contacts), "dataset": "ACF official state and territory CSBG grantee contact table", "warning": "Program contacts route residents to the responsible state or territory network. They do not establish local intake or current service availability."},
        },
        "counts": {"providers": len(unique), "libraries": len(libraries), "health_centers": len(health_centers), "housing_authorities": len(housing_authorities), "american_job_centers": len(american_job_centers), "workforce_boards": len(workforce_boards), "indiana_caa_sites": len(indiana_caa_sites), "state_csbg_contacts": len(acf_csbg_contacts),
            "nascsp_state_directory_links": len(nascsp_state_contacts), "zip_centroids": len(centroids), "zip_county_crosswalk": len(county_crosswalk), "states_covered": len(coverage_by_state), "states_without_source_records": len(states_without_source_records)},
        "coverage_by_state": coverage_by_state,
        "states_without_source_records": states_without_source_records,
        "zip_centroids": centroids,
        "providers": unique,
    }

def write_snapshot_artifacts(snapshot: dict[str, Any], output: Path, manifest_path: Path) -> dict[str, Any]:
    output.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8")
    output.write_bytes(gzip.compress(payload, compresslevel=9, mtime=0))
    zip_path = output.parent / "zip-centroids.json.gz"
    zip_payload = json.dumps({
        "schema": "icare.community_zip_centroids.v1",
        "generated_at": snapshot["generated_at"],
        "zip_centroids": snapshot["zip_centroids"],
    }, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8")
    zip_path.write_bytes(gzip.compress(zip_payload, compresslevel=9, mtime=0))
    grouped: dict[str, list[dict[str, Any]]] = {}
    for provider in snapshot["providers"]:
        state = str(provider.get("state") or "").upper()
        if re.fullmatch(r"[A-Z]{2}", state):
            grouped.setdefault(state, []).append(provider)
    shard_dir = output.parent / "providers-by-state"
    shard_dir.mkdir(parents=True, exist_ok=True)
    provider_shards: dict[str, str] = {}
    for state, records in sorted(grouped.items()):
        shard_path = shard_dir / (state + ".json.gz")
        shard = {
            "schema": "icare.community_provider_shard.v1",
            "state": state,
            "generated_at": snapshot["generated_at"],
            "providers": records,
        }
        shard_payload = json.dumps(shard, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8")
        shard_path.write_bytes(gzip.compress(shard_payload, compresslevel=9, mtime=0))
        provider_shards[state] = "data/community/providers-by-state/" + state + ".json.gz"
    for stale in shard_dir.glob("*.json.gz"):
        if stale.name.removesuffix(".json.gz") not in grouped:
            stale.unlink()
    manifest = {key: value for key, value in snapshot.items() if key not in {"providers", "zip_centroids"}}
    manifest.update({
        "artifact": "data/community/providers.json.gz",
        "zip_centroids_artifact": "data/community/zip-centroids.json.gz",
        "provider_shards": provider_shards,
        "shard_count": len(provider_shards),
        "compressed_bytes": output.stat().st_size,
        "uncompressed_bytes": len(payload),
        "zip_centroid_compressed_bytes": zip_path.stat().st_size,
    })
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return manifest

def run_download(output: Path, manifest_path: Path) -> None:
    print("Discovering IMLS public-use CSV archive", flush=True)
    imls_url = discover_link(IMLS_PAGE, lambda label, href: ".zip" in href.lower() and "csv" in label.lower())
    print("Discovering Census ZCTA Gazetteer archive", flush=True)
    census_url = discover_link(CENSUS_GAZETTEER_PAGE, lambda label, href: "zip code tabulation areas gazetteer" in label.lower() and ".zip" in href.lower())
    print("Discovering HRSA public health-center workbook", flush=True)
    hrsa_url = discover_hrsa_workbook()
    print(f"IMLS source: {imls_url}", flush=True)
    print(f"HRSA source: {hrsa_url}", flush=True)
    print(f"Census source: {census_url}", flush=True)
    print("Downloading authoritative source datasets", flush=True)
    print(f"Census ZCTA-to-county crosswalk: {CENSUS_ZCTA_COUNTY_CROSSWALK}", flush=True)
    incaa_url = "https://www.incap.org/energy-assistance/"
    nascsp_index_url = "https://nascsp.org/about/state-contacts/"
    acf_csbg_url = "https://acf.gov/ocs/data/map/csbg-map-state-and-territory-grantee-contact-information"
    ajc_download_page = "https://www.careeronestop.org/Developers/Data/comprehensive-and-affiliate-american-job-centers.aspx"
    wdb_download_page = "https://www.careeronestop.org/Developers/Data/local-workforce-development-boards.aspx"
    print(f"INCAA Indiana CAA intake directory: {incaa_url}", flush=True)
    print(f"NASCSP state CSBG contacts: {nascsp_index_url}", flush=True)
    print(f"HUD Public Housing Authority dataset: {HUD_PHA_CSV}", flush=True)
    print(f"Discovering CareerOneStop datasets: {ajc_download_page} and {wdb_download_page}", flush=True)
    ajc_url, wdb_url = discover_careeronestop_downloads(download(ajc_download_page), download(wdb_download_page))
    print(f"American Job Center dataset: {ajc_url}", flush=True)
    print(f"Local Workforce Development Board dataset: {wdb_url}", flush=True)
    acf_csbg_payload = Path("data/community/acf-csbg-state-territory-contacts.json").read_bytes()
    snapshot = build_snapshot(download(imls_url), download(hrsa_url), download(HUD_PHA_CSV), download(ajc_url), download(wdb_url), download(census_url), download(CENSUS_ZCTA_COUNTY_CROSSWALK), download(incaa_url), download_optional(nascsp_index_url, timeout=30), acf_csbg_payload, imls_url, hrsa_url, HUD_PHA_CSV, ajc_url, wdb_url, census_url, CENSUS_ZCTA_COUNTY_CROSSWALK, incaa_url, nascsp_index_url, acf_csbg_url)
    if snapshot["counts"]["libraries"] < 10000:
        raise RuntimeError(f"IMLS outlet import unexpectedly small: {snapshot['counts']['libraries']}")
    if snapshot["counts"]["health_centers"] < 1000:
        raise RuntimeError(f"HRSA health-center import unexpectedly small: {snapshot['counts']['health_centers']}")
    if snapshot["counts"]["state_csbg_contacts"] < 50:
        raise RuntimeError(f"ACF state/territory CSBG contact import unexpectedly small: {snapshot['counts']['state_csbg_contacts']}")
    manifest = write_snapshot_artifacts(snapshot, output, manifest_path)

def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=Path("site/data/community/providers.json.gz"))
    parser.add_argument("--manifest", type=Path, default=Path("site/data/community/providers-manifest.json"))
    args = parser.parse_args()
    try:
        run_download(args.output, args.manifest)
    except Exception as error:
        traceback.print_exc()
        print(f"provider snapshot build failed: {error!r}", file=sys.stderr)
        return 1
    print(json.dumps(json.loads(args.manifest.read_text(encoding="utf-8"))["counts"], sort_keys=True))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

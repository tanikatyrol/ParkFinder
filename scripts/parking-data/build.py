#!/usr/bin/env python3
"""Builds the car park and destination files the app reads, from an OpenStreetMap extract.

    python build.py extract.osm.pbf ../../public/data

Only facts recorded in OpenStreetMap are written; anything unknown is left out.
Data is (c) OpenStreetMap contributors, licensed under the ODbL.
"""

from __future__ import annotations

import json
import math
import re
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

import osmium
from osmium.filter import KeyFilter

CELL_DEGREES = 0.25
# A car park without a name is described by a recognisable place within these distances.
NEAR_METRES = 200
AREA_METRES = 3000
# Lower wins: "near Pavilion" helps more than "near an office block" that is a little closer.
LANDMARK_WEIGHT = {"mall": 0.5, "airport": 0.5, "station": 0.7, "hospital": 0.7, "campus": 0.8, "venue": 0.8,
                   "sight": 0.9, "hotel": 1.0, "building": 1.2}
# A big building's centre can be far from its edge; allow for that, up to this much.
MAX_REACH_METRES = 150
PLACE_KEYS = ("amenity", "shop", "railway", "station", "aeroway", "tourism", "leisure", "place", "building")


def cell_of(lat: float, lon: float) -> str:
    return f"{math.floor(lat / CELL_DEGREES)}_{math.floor(lon / CELL_DEGREES)}"


def metres(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6_371_000 * math.asin(math.sqrt(h))


def text(value: str | None, limit: int = 120) -> str | None:
    cleaned = " ".join((value or "").split())
    return cleaned[:limit] or None


def name_of(tags) -> str | None:
    return text(tags.get("name") or tags.get("name:en") or tags.get("name:ms"))


def whole_number(value: str | None) -> int | None:
    try:
        number = int(str(value).strip())
    except (TypeError, ValueError):
        return None
    return number if 0 < number < 100_000 else None


def is_zero(value: str) -> bool:
    return re.fullmatch(r"\s*(rm|myr|sgd|\$)?\s*0+(\.0+)?\s*(rm|myr)?\s*", value, re.IGNORECASE) is not None


def price(tags) -> tuple[str | None, str | None]:
    """(fee, charge): fee is "yes" or "no" when known; charge is the price as recorded."""
    fee = (tags.get("fee") or "").strip()
    charge = text(tags.get("charge"), 80)
    if charge and is_zero(charge):
        charge = None
    if fee.lower() in ("no", "free") or is_zero(fee):
        return "no", None
    if fee.lower() == "yes":
        return "yes", charge
    if re.search(r"\d", fee):  # some mappers put the price itself in the fee tag
        return "yes", charge or text(fee, 80)
    return ("yes" if charge else None), charge


def height(value: str | None) -> str | None:
    cleaned = text(value, 20)
    if not cleaned or not cleaned[0].isdigit():
        return None  # "default", "none" and stray codes say nothing useful
    metres_only = re.fullmatch(r"(\d+(?:\.\d+)?)\s*m?", cleaned)
    return f"{float(metres_only[1]):g} m" if metres_only else cleaned


def aliases_of(tags, name: str) -> str | None:
    """Other spellings people may search for."""
    found: list[str] = []
    for key in ("name:en", "name:ms", "alt_name", "short_name", "official_name", "old_name"):
        for part in (tags.get(key) or "").split(";"):
            alias = text(part, 60)
            if alias and alias.lower() not in name.lower() and alias.lower() not in (a.lower() for a in found):
                found.append(alias)
    return "; ".join(found[:3]) or None


def parking_record(tags, ident: str, at: tuple[float, float], edited: str | None) -> dict | None:
    if tags.get("amenity") != "parking":
        return None
    # Private and closed car parks are no use to a visitor.
    if tags.get("access") in ("private", "no") or tags.get("motorcar") == "private":
        return None
    kind = text(tags.get("parking"), 30)
    if tags.get("motorcar") == "no":
        if tags.get("motorcycle") not in ("yes", "designated"):
            return None
        kind = "motorcycle"

    house, street = text(tags.get("addr:housenumber"), 20), text(tags.get("addr:street"))
    fee, charge = price(tags)
    record = {
        "id": ident,
        "at": [round(at[0], 5), round(at[1], 5)],
        "name": name_of(tags),
        "type": kind,
        "fee": fee,
        "charge": charge,
        "hours": text(tags.get("opening_hours")),
        "capacity": whole_number(tags.get("capacity")),
        "access": text(tags.get("access"), 30),
        "height": height(tags.get("maxheight")),
        "maxstay": text(tags.get("maxstay"), 40),
        "operator": text(tags.get("operator"), 80),
        "address": f"{house} {street}" if house and street else street,
        "covered": True if tags.get("covered") == "yes" else None,
        "parkRide": True if tags.get("park_ride") not in (None, "no") else None,
        "disabled": whole_number(tags.get("capacity:disabled")),
        "edited": edited,
    }
    return {key: value for key, value in record.items() if value is not None}


def place_kind(tags) -> str | None:
    """Which destinations can be searched for. Order matters: first match wins."""
    if tags.get("place") in ("city", "town", "suburb", "quarter", "neighbourhood", "village"):
        return "area"
    if tags.get("shop") in ("mall", "department_store"):
        return "mall"
    if tags.get("railway") in ("station", "halt") or tags.get("station") in ("subway", "light_rail", "monorail"):
        return "station"
    if tags.get("amenity") == "bus_station":
        return "station"
    if tags.get("aeroway") in ("aerodrome", "terminal"):
        return "airport"
    if tags.get("amenity") == "hospital":
        return "hospital"
    if tags.get("amenity") in ("university", "college"):
        return "campus"
    if tags.get("tourism") in ("attraction", "museum", "theme_park", "zoo", "aquarium") or tags.get("leisure") in (
        "stadium",
        "park",
        "nature_reserve",
    ):
        return "sight"
    if tags.get("amenity") in ("marketplace", "cinema", "theatre", "conference_centre", "townhall", "library"):
        return "venue"
    if tags.get("tourism") == "hotel":
        return "hotel"
    if tags.get("building") in ("commercial", "office", "retail"):
        return "building"
    return None


def centre(points: list[tuple[float, float]]) -> tuple[float, float] | None:
    if not points:
        return None
    if len(points) > 1 and points[0] == points[-1]:
        points = points[:-1]
    return (sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points))


def points_of(obj) -> list[tuple[float, float]]:
    if obj.is_node():
        return [(obj.location.lat, obj.location.lon)] if obj.location.valid() else []
    if obj.is_way():
        return [(n.lat, n.lon) for n in obj.nodes if n.location.valid()]
    return [(n.lat, n.lon) for outer in obj.outer_rings() for n in outer]


def read(path: str) -> tuple[list[dict], list[dict]]:
    parking: list[dict] = []
    places: list[dict] = []
    processor = osmium.FileProcessor(path).with_areas().with_filter(KeyFilter(*PLACE_KEYS))

    for obj in processor:
        # Closed ways arrive as ways first; other relations have no shape to place on a map.
        if obj.is_relation() or (obj.is_area() and obj.from_way()):
            continue
        tags = obj.tags
        kind = None if tags.get("amenity") == "parking" else place_kind(tags)
        name = name_of(tags) if kind else None
        if tags.get("amenity") != "parking" and not name:
            continue
        points = points_of(obj)
        at = centre(points)
        if at is None:
            continue

        if obj.is_area():
            ident = f"r{obj.orig_id()}"
        else:
            ident = f"{'n' if obj.is_node() else 'w'}{obj.id}"
        if name:
            reach = min(MAX_REACH_METRES, max(metres(at, p) for p in points))
            places.append({"name": name, "kind": kind, "at": [round(at[0], 5), round(at[1], 5)], "reach": reach,
                           "aliases": aliases_of(tags, name)})
            continue
        edited = obj.timestamp.strftime("%Y-%m-%d") if obj.timestamp.year > 2000 else None
        record = parking_record(tags, ident, at, edited)
        if record:
            parking.append(record)

    return parking, places


class Grid:
    """Finds the nearest item without comparing every pair."""

    def __init__(self, items: list[dict], size: float):
        self.size = size
        self.cells: dict[tuple[int, int], list[dict]] = {}
        for item in items:
            self.cells.setdefault(self._key(item["at"]), []).append(item)

    def _key(self, at) -> tuple[int, int]:
        return (math.floor(at[0] / self.size), math.floor(at[1] / self.size))

    def around(self, at, limit: float):
        row, column = self._key(at)
        reach = math.ceil(limit / (self.size * 110_000)) + 1
        for r in range(row - reach, row + reach + 1):
            for c in range(column - reach, column + reach + 1):
                yield from self.cells.get((r, c), ())

    def nearest(self, at, limit: float) -> dict | None:
        within = ((metres(at, item["at"]), i, item) for i, item in enumerate(self.around(at, limit)))
        return min((found for found in within if found[0] <= limit), default=(0, 0, None))[2]


def landmark(grid: Grid, at) -> dict | None:
    """The most helpful place to describe a spot by."""
    best, best_score = None, math.inf
    for place in grid.around(at, NEAR_METRES + MAX_REACH_METRES):
        distance = max(0.0, metres(at, place["at"]) - place.get("reach", 0))
        score = (distance + 25) * LANDMARK_WEIGHT[place["kind"]]
        if distance <= NEAR_METRES and score < best_score:
            best, best_score = place, score
    return best


def unique_places(places: list[dict]) -> list[dict]:
    """A station or campus is often mapped several times; keep one per spot."""
    kept: dict[str, list[dict]] = {}
    for place in sorted(places, key=lambda p: (p["name"].lower(), p["at"])):
        same = kept.setdefault(f"{place['kind']}|{place['name'].lower()}", [])
        if all(metres(place["at"], other["at"]) > 600 for other in same):
            same.append(place)
    return sorted((p for group in kept.values() for p in group), key=lambda p: (p["name"].lower(), p["at"]))


def spoken(place: dict) -> str:
    """"KB01 Mid Valley" reads better as "Mid Valley station" when describing a spot."""
    if place["kind"] != "station":
        return place["name"]
    plain = re.sub(r"^[A-Z]{1,3}\d{1,2}[A-Z]?\s+", "", place["name"])
    return f"{plain} station" if plain != place["name"] and "station" not in plain.lower() else plain


def describe(parking: list[dict], places: list[dict]) -> None:
    landmarks = Grid([p for p in places if p["kind"] != "area"], 0.005)
    areas = Grid([p for p in places if p["kind"] == "area"], 0.03)
    for record in parking:
        near = landmark(landmarks, record["at"])
        if near:
            record["near"] = spoken(near)
        area = areas.nearest(record["at"], AREA_METRES)
        if area:
            record["area"] = area["name"]


def lines(items: list) -> str:
    """Valid JSON with one entry per line, so a refresh gives a readable diff."""
    body = ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in items)
    return f"[\n{body}\n]\n" if items else "[]\n"


def write(output: Path, parking: list[dict], places: list[dict], data_date: str | None) -> dict:
    places = unique_places(places)
    describe(parking, places)

    cells: dict[str, list[dict]] = {}
    for record in sorted(parking, key=lambda r: r["id"]):
        cells.setdefault(cell_of(*record["at"]), []).append(record)

    folder = output / "parking"
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    for key, records in cells.items():
        (folder / f"{key}.json").write_text(lines(records), encoding="utf-8")

    # Search entries are compact arrays: name, kind, latitude, longitude, area, other names.
    areas = Grid([p for p in places if p["kind"] == "area"], 0.03)
    entries = []
    for place in places:
        context = areas.nearest(place["at"], AREA_METRES) if place["kind"] != "area" else None
        area = context["name"] if context and context["name"].lower() != place["name"].lower() else ""
        entry = [place["name"], place["kind"], *place["at"], area, place.get("aliases") or ""]
        while entry[-1] == "":
            entry.pop()
        entries.append(entry)
    # Named car parks can be searched for too.
    for record in parking:
        if "name" in record:
            entries.append([record["name"], "carpark", *record["at"], *([record["area"]] if "area" in record else [])])
    (output / "places.json").write_text(lines(entries), encoding="utf-8")

    index = {
        "source": "OpenStreetMap contributors",
        "licence": "ODbL 1.0",
        "dataDate": data_date,
        "cellDegrees": CELL_DEGREES,
        "parkingCount": len(parking),
        "placeCount": len(entries),
        "cells": {key: len(records) for key, records in sorted(cells.items())},
    }
    (output / "index.json").write_text(json.dumps(index, indent=1) + "\n", encoding="utf-8")
    return index


def data_date(path: str) -> str | None:
    header = osmium.io.Reader(path, osmium.osm.osm_entity_bits.NOTHING).header()
    stamp = header.get("osmosis_replication_timestamp") or header.get("timestamp")
    if not stamp:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")
    return stamp[:10]


def main(source: str, destination: str) -> None:
    parking, places = read(source)
    # Refuse to replace good data with an obviously broken download.
    if "--allow-small" not in sys.argv and len(parking) < 5000:
        raise SystemExit(f"Only {len(parking)} car parks found; keeping the existing files.")
    output = Path(destination)
    output.mkdir(parents=True, exist_ok=True)
    index = write(output, parking, places, data_date(source))

    size = sum(f.stat().st_size for f in output.rglob("*.json"))
    print(f"data date      {index['dataDate']}")
    print(f"car parks      {index['parkingCount']} in {len(index['cells'])} cells")
    for field in ("name", "near", "area", "type", "fee", "charge", "hours", "capacity", "access", "height", "address"):
        have = sum(1 for r in parking if field in r)
        print(f"  with {field:9} {have:6}  {100 * have / max(1, len(parking)):5.1f}%")
    print(f"destinations   {index['placeCount']}")
    print(f"places.json    {(output / 'places.json').stat().st_size / 1e6:.2f} MB")
    print(f"total          {size / 1e6:.2f} MB")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])

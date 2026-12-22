"""Checks the data script on a tiny hand-written map: python -m unittest discover -s scripts/parking-data"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).parent


def node(ident, lat, lon, **tags):
    body = "".join(f'<tag k="{k.replace("__", ":")}" v="{v}"/>' for k, v in tags.items())
    return f'<node id="{ident}" version="1" timestamp="2025-03-14T10:00:00Z" lat="{lat}" lon="{lon}">{body}</node>'


def way(ident, refs, **tags):
    body = "".join(f'<nd ref="{r}"/>' for r in refs)
    body += "".join(f'<tag k="{k.replace("__", ":")}" v="{v}"/>' for k, v in tags.items())
    return f'<way id="{ident}" version="1" timestamp="2024-06-01T00:00:00Z">{body}</way>'


def square(start, lat, lon, size=0.0004):
    corners = [(lat, lon), (lat, lon + size), (lat + size, lon + size), (lat + size, lon)]
    return [node(start + i, a, b) for i, (a, b) in enumerate(corners)], [start, start + 1, start + 2, start + 3, start]


MAP = [
    node(1, 3.1500, 101.7100, amenity="parking", name="Test Car Park", fee="yes", charge="RM4/hour",
         opening_hours="24/7", capacity="120", parking="multi-storey", maxheight="2.1", access="customers"),
    node(2, 3.1600, 101.7200, amenity="parking", access="private"),
    node(3, 3.1601, 101.7201, amenity="parking", motorcar="no", motorcycle="yes"),
    node(4, 3.1502, 101.7102, shop="mall", name="Test Mall"),
    node(5, 3.1650, 101.7150, place="suburb", name="Test Suburb"),
    node(6, 3.1503, 101.7103, shop="mall", name="Test Mall", alt_name="TM Plaza"),
    node(7, 3.1501, 101.7101, building="office", name="Closer Office"),
    node(8, 3.1900, 101.7000, amenity="parking", fee="RM0.00"),
    node(9, 3.1910, 101.7000, amenity="parking", fee="RM13/h", maxheight="default"),
    node(12, 3.2000, 101.7000, railway="station", name="KB01 Test Halt"),
    node(13, 3.2001, 101.7001, amenity="parking", maxheight="SWSB32"),
]
nodes_a, ring_a = square(100, 3.1700, 101.7000)
nodes_b, ring_b = square(200, 3.1800, 101.7000)
XML = "\n".join(
    ['<?xml version="1.0" encoding="UTF-8"?>', '<osm version="0.6">', *MAP, *nodes_a, *nodes_b,
     way(10, ring_a, amenity="parking", parking="surface", fee="no"),
     way(11, ring_b),
     '<relation id="20" version="1" timestamp="2023-01-02T00:00:00Z"><member type="way" ref="11" role="outer"/>'
     '<tag k="type" v="multipolygon"/><tag k="amenity" v="parking"/><tag k="name" v="Courtyard"/></relation>',
     "</osm>"]
)


class BuildTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.TemporaryDirectory()
        source = Path(cls.folder.name) / "map.osm"
        source.write_text(XML, encoding="utf-8")
        cls.output = Path(cls.folder.name) / "data"
        subprocess.run([sys.executable, str(HERE / "build.py"), str(source), str(cls.output), "--allow-small"], check=True,
                       stdout=subprocess.DEVNULL)
        cls.index = json.loads((cls.output / "index.json").read_text())
        records = [r for f in (cls.output / "parking").glob("*.json") for r in json.loads(f.read_text())]
        cls.parking = {r["id"]: r for r in records}
        cls.places = json.loads((cls.output / "places.json").read_text())

    @classmethod
    def tearDownClass(cls):
        cls.folder.cleanup()

    def test_keeps_recorded_facts(self):
        record = self.parking["n1"]
        self.assertEqual(record["name"], "Test Car Park")
        self.assertEqual((record["fee"], record["charge"], record["hours"]), ("yes", "RM4/hour", "24/7"))
        self.assertEqual((record["capacity"], record["type"], record["height"]), (120, "multi-storey", "2.1 m"))
        self.assertEqual((record["access"], record["edited"]), ("customers", "2025-03-14"))

    def test_leaves_unknown_facts_out(self):
        record = self.parking["w10"]
        for field in ("name", "charge", "hours", "capacity", "access"):
            self.assertNotIn(field, record)
        self.assertEqual(record["fee"], "no")

    def test_prices_written_in_the_fee_tag_are_tidied(self):
        self.assertEqual(self.parking["n8"]["fee"], "no")
        self.assertNotIn("charge", self.parking["n8"])
        self.assertEqual((self.parking["n9"]["fee"], self.parking["n9"]["charge"]), ("yes", "RM13/h"))
        self.assertNotIn("height", self.parking["n9"])

    def test_station_codes_are_left_out_of_descriptions(self):
        self.assertEqual(self.parking["n13"]["near"], "Test Halt station")
        self.assertNotIn("height", self.parking["n13"])

    def test_shapes_become_points(self):
        self.assertAlmostEqual(self.parking["w10"]["at"][0], 3.1702, places=4)
        self.assertEqual(self.parking["r20"]["name"], "Courtyard")
        self.assertAlmostEqual(self.parking["r20"]["at"][0], 3.1802, places=4)
        self.assertEqual(len([i for i in self.parking if i in ("w11", "w20")]), 0)

    def test_private_car_parks_are_left_out_and_motorcycle_ones_labelled(self):
        self.assertNotIn("n2", self.parking)
        self.assertEqual(self.parking["n3"]["type"], "motorcycle")

    def test_describes_surroundings_and_lists_each_destination_once(self):
        self.assertEqual(self.parking["n1"]["near"], "Test Mall")
        self.assertEqual(self.parking["n1"]["area"], "Test Suburb")
        self.assertEqual(sorted(p[0] for p in self.places),
                         ["Closer Office", "Courtyard", "KB01 Test Halt", "Test Car Park", "Test Mall", "Test Suburb"])
        malls = [p for p in self.places if p[1] == "mall"]
        self.assertEqual(len(malls), 1)
        self.assertEqual(malls[0][4], "Test Suburb")
        self.assertEqual(sorted(p[1] for p in self.places),
                         ["area", "building", "carpark", "carpark", "mall", "station"])
        self.assertEqual(self.index["parkingCount"], len(self.parking))
        self.assertEqual(sum(self.index["cells"].values()), len(self.parking))


if __name__ == "__main__":
    unittest.main()

#!/usr/bin/env python3
"""Builds assets/mapora/data/world.json, the hero globe's countries, and names-ru.json, their Russian names, from the iOS app's bundled geodata.

Borders follow the app's default compositions (compositions.json), so the site and the app always agree
on disputed territories. Don't swap in raw Natural Earth data: it draws Crimea as Russia. Run after the app's geodata changes: python3 tools/build_mapora_globe.py
"""
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT.parent / "Mapora" / "Mapora" / "Resources"
GRID = 10  # points snap to 1/10 of a degree; places that vanish at that get a finer grid

# Plain names where the data has formal ones
NAMES = {
    "Lao PDR": "Laos", "Republic of Serbia": "Serbia", "Republic of Cabo Verde": "Cape Verde",
    "Kingdom of eSwatini": "Eswatini", "Brunei Darussalam": "Brunei", "United Republic of Tanzania": "Tanzania",
    "United States of America": "United States", "Federated States of Micronesia": "Micronesia",
    "The Gambia": "Gambia", "Faeroe Islands": "Faroe Islands", "Czech Republic": "Czechia",
    "Democratic Republic of the Congo": "DR Congo", "Falkland Islands / Malvinas": "Falkland Islands",
    "São Tomé and Principe": "São Tomé and Príncipe", "Caribbean Netherlands": "Bonaire",
    "W. Sahara": "Western Sahara",
}
# Russian names where the first unit's name isn't the country's, or the data has a formal or dated one
NAMES_RU = {
    "China": "Китай", "Belgium": "Бельгия", "Bosnia and Herzegovina": "Босния и Герцеговина",
    "Antigua and Barbuda": "Антигуа и Барбуда", "United Kingdom": "Великобритания", "Belarus": "Беларусь",
    "Moldova": "Молдова", "North Korea": "Северная Корея", "South Korea": "Южная Корея", "Haiti": "Гаити",
    "Equatorial Guinea": "Экваториальная Гвинея", "Trinidad and Tobago": "Тринидад и Тобаго", "Kosovo": "Косово",
    "São Tomé and Príncipe": "Сан-Томе и Принсипи", "Northern Cyprus": "Северный Кипр", "Gaza": "Сектор Газа",
    "Cayman Islands": "Острова Кайман", "Isle of Man": "Остров Мэн", "Turkmenistan": "Туркменистан",
    "Kyrgyzstan": "Кыргызстан", "United Arab Emirates": "ОАЭ", "Papua New Guinea": "Папуа — Новая Гвинея",
    "DR Congo": "ДР Конго", "Central African Republic": "ЦАР", "Portugal": "Португалия", "Spain": "Испания",
    "Italy": "Италия", "France": "Франция", "Japan": "Япония", "Tanzania": "Танзания", "Yemen": "Йемен",
    "United States": "США", "Netherlands": "Нидерланды", "Indonesia": "Индонезия", "Norway": "Норвегия",
    "New Zealand": "Новая Зеландия", "Australia": "Австралия", "India": "Индия", "Iraq": "Ирак", "Syria": "Сирия",
    "Denmark": "Дания", "Serbia": "Сербия", "Georgia": "Грузия", "Somalia": "Сомали", "Greece": "Греция",
    "Chile": "Чили", "South Africa": "ЮАР", "East Timor": "Восточный Тимор",
    "French Southern and Antarctic Lands": "Французские Южные и Антарктические территории",
}
# Drawn as land, but nobody's travel destination: bases, buffer zones, border quirks
UNNAMED = {
    "Akrotiri", "Dhekelia", "Cyprus U.N. Buffer Zone", "Siachen Glacier", "Bir Tawil", "Brazilian Island",
    "Southern Patagonian Ice Field", "Diego Garcia Naval Support Facility", "US Naval Base Guantanamo Bay",
    "Bassas da India", "Europa Island", "Jarvis Island", "Palmyra Atoll", "Heard I. and McDonald Islands",
    "Kermadec Is.", "New Zealand SubAntarctic Islands", "Macquarie Island",
    "Ashmore and Cartier Islands", "Bajo Nuevo Bank (Petrel Islands)", "Navassa Island", "Clipperton Island", "Coral Sea Islands", "Baker Island",
    "Glorioso Islands", "Howland Island", "Johnston Atoll", "Juan De Nova Island", "Kingman Reef", "Midway Islands",
    "Spratly Islands", "Scarborough Reef", "Serranilla Bank", "Tromelin Island", "Wake Atoll",
}


def load(name):
    with zipfile.ZipFile(RES / name) as z:
        member = next(n for n in z.namelist() if not n.startswith("__"))
        return json.loads(z.read(member))


def polygons(geometry):
    return [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]


def area(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:])) / 2


def snap(ring, grid):
    out = []
    for lon, lat, *_ in ring:
        p = [round(lon * grid) / grid, round(lat * grid) / grid]
        if not out or out[-1] != p:
            out.append(p)
    return out if len(out) >= 4 and area(out) else None


def simplify(geometry, grid=GRID):
    result = []
    for poly in polygons(geometry):
        outer = snap(poly[0], grid)
        if not outer:
            continue
        rings = [outer] + [r for r in (snap(h, grid) for h in poly[1:]) if r]
        # d3-geo wants clockwise outer rings and counterclockwise holes
        result.append([r[::-1] if (area(r) > 0) == (i == 0) else r for i, r in enumerate(rings)])
    return result or (simplify(geometry, grid * 5) if grid < 250 else [])


units = {f["properties"]["id"]: f for f in load("units_overview.geojson.zip")["features"]}
info = {u["id"]: u for u in load("units.json.zip")["units"]}
composed = {f["properties"]["key"]: f for f in load("composed_overview.geojson.zip")["features"]}
compositions = load("compositions.json.zip")["compositions"]


def label(uid):
    u = info[uid]
    # A piece left out of its sovereign's default shape (the Kurils) has the sovereign's long name
    return u["name"] if u["name_long"] in sovereigns else u["name_long"] or u["name"]


sovereigns = {info[c["variants"][c["default"]][0]]["admin"] for c in compositions.values()}
items, used, ru = [], set(), {}
for sov, c in compositions.items():
    members = c["variants"][c["default"]]
    used.update(members)
    shape = composed.get(f"{sov}.{c['default']}")
    coords = simplify(shape["geometry"]) if shape else [
        p for m in members if m in units for p in simplify(units[m]["geometry"])]
    items.append((sov, info[members[0]]["admin"], coords))
    ru[sov] = info[members[0]]["names"].get("ru")
for uid, f in units.items():
    if uid not in used:
        items.append((uid, label(uid), simplify(f["geometry"])))
        ru[uid] = (info[uid].get("names") or {}).get("ru")

world = [{"id": i, "n": None if n in UNNAMED else NAMES.get(n, n), "g": g} for i, n, g in items if g]
world.sort(key=lambda w: w["n"] or "")
out = ROOT / "assets" / "mapora" / "data" / "world.json"
out.write_text(json.dumps(world, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"{len(world)} places, {out.stat().st_size // 1024} KB; too small to draw: "
      + ", ".join(n for _, n, g in items if not g))

names = {w["id"]: NAMES_RU.get(w["n"]) or ru[w["id"]] for w in world if w["n"]}
missing = [w["n"] for w in world if w["n"] and not names[w["id"]]]
assert not missing, f"no Russian name: {missing}"
(ROOT / "assets" / "mapora" / "data" / "names-ru.json").write_text(
    json.dumps(names, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

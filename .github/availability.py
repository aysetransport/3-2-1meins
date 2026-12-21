"""Liest die belegten Nächte aus dem öffentlichen Kalender der alten Seite nach site/availability.json.

Aufruf: python availability.py [Zieldatei]   (stündlich auch auf GitHub, siehe .github/workflows/belegung.yml im Repo; bei jedem Fehler bleibt die vorhandene Datei unverändert)
"""
# shortcut: hängt an der alten Seite; vor deren Abschaltung direkt die iCal-Adressen aus RentalPage Studio lesen
import json
import re
import sys
import time
import urllib.request
from datetime import date, timedelta
from pathlib import Path

SLUGS = ["muengstener-bruecke", "schloss-burg", "roentgen"]


def parse(html):
    """Gibt (Stand, letzter Tag, belegte Nächte) zurück; der Kalender muss lückenlos sein."""
    days = {}
    for tag in re.findall(r"<(?:time|button)\b[^>]*\bdata-date=[^>]*>", html):
        day = re.search(r'\bdata-date="([\d-]+)"', tag).group(1)
        days[day] = re.search(r'\bdata-occupied="([01])"', tag).group(1) == "1"
    order = sorted(days)
    assert len(order) > 300, f"Kalender unvollständig: {len(order)} Tage"
    first = date.fromisoformat(order[0])
    assert order == [str(first + timedelta(n)) for n in range(len(order))], "Kalender hat Lücken"
    stand = re.search(r"siert:\s*(\d\d\.\d\d\.\d{4} \d\d:\d\d)", html).group(1)
    return stand, order[-1], [d for d in order if days[d]]


def load(slug):
    req = urllib.request.Request(f"https://3-2-1meins.eu/?page=unterkunft&slug={slug}", headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        html = r.read().decode("utf-8")
    time.sleep(1)
    return parse(html)


if __name__ == "__main__":
    data = {s: load(s) for s in SLUGS}
    out = {
        "stand": min((v[0] for v in data.values()), key=lambda s: (s[6:10], s[3:5], s[:2], s[11:])),
        "bis": min(v[1] for v in data.values()),
        "belegt": {s: v[2] for s, v in data.items()},
    }
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("site") / "availability.json"
    target.write_text(json.dumps(out), encoding="utf-8")
    print("Stand", out["stand"], "| bis", out["bis"], "|", {s: len(v) for s, v in out["belegt"].items()}, "belegte Nächte")

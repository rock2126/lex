"""Check local Markdown links and the LEX service inventory from a Git checkout."""

import json
import re
import subprocess
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote, urlsplit

root = Path(__file__).resolve().parents[1]
errors = []
files = subprocess.check_output(
    ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard", "*.md"],
    cwd=root,
).decode().split("\0")
pages = [root / name for name in files if name and (root / name).is_file()]
for page in pages:
    text = re.sub(r"^```.*?^```", "", page.read_text(), flags=re.M | re.S)
    for href in re.findall(r"\[[^\]\n]*\]\(([^)\n]+)\)", text):
        url = urlsplit(href.split(' "', 1)[0].strip("<>"))
        if url.scheme or url.netloc or not url.path or url.path.startswith("/"):
            continue
        if not (page.parent / unquote(url.path)).exists():
            errors.append(f"{page.relative_to(root)} -> {href}")

diagrams = list((root / "docs").glob("**/*.svg"))
for path in diagrams:
    svg = ET.parse(path).getroot()
    x, y, width, height = map(float, svg.attrib["viewBox"].split())
    canvas = svg.find(".//{*}rect")
    if canvas is None or canvas.get("fill") != "#f0f4f8":
        errors.append(f"{path.name} needs the LEX background")
        continue
    left, top = float(canvas.get("x", 0)), float(canvas.get("y", 0))
    if (left > x or top > y or left + float(canvas.get("width")) < x + width
            or top + float(canvas.get("height")) < y + height):
        errors.append(f"{path.name} background does not cover the viewBox")

inventory = (root / "README.md").read_text()
count = 0
for group in ("blade-service", "trade-service"):
    parent = root / group
    for module in ET.parse(parent / "pom.xml").findall("./{*}modules/{*}module"):
        service = module.text.strip()
        resources = parent / service / "src/main/resources"
        for config in ("application-dev.yml", "application.yml", "bootstrap.yml"):
            path = resources / config
            if path.exists():
                match = re.search(r"^server:\s*\n(?:  #.*\n)*  port: (\d+)", path.read_text(), re.M)
                if match:
                    break
        else:
            errors.append(f"{service} has no recognized server.port")
            continue
        count += 1
        row = f"| `{service}` | {match[1]} |"
        if inventory.count(row) != 1:
            errors.append(f"README.md expects one row starting with {row}")

schema = json.loads((root / "deploy/database/baseline/manifest.json").read_text())["schema"]
columns = defaultdict(list)
for db, table, name, kind, nullable, *_ in schema["columns"]:
    if db == "bladex":
        columns[table].append((name, kind, "是" if nullable == "YES" else "否"))

reference = (root / "docs/sql/db/database-ddl.md").read_text()
tables = re.findall(r"^### (\w+)\n(.*?)(?=^##|\Z)", reference, re.M | re.S)
if not tables:
    errors.append("No database tables found in database-ddl.md")
for table, body in tables:
    rows = re.findall(r"^\| `(\w+)` \| `([^`]+)` \| (是|否) \|", body, re.M)
    if rows != columns.get(table):
        errors.append(f"database-ddl.md differs from baseline columns for {table}")

print(f"Checked {len(pages)} Markdown files, {len(diagrams)} SVG backgrounds, {count} service ports and {len(tables)} table definitions.")
if errors:
    raise SystemExit("\n".join(errors))

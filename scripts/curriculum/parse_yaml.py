#!/usr/bin/env python3
"""Convert a curriculum YAML file to JSON for the Zod validator."""
import json
import re
import sys
from pathlib import Path

import yaml

curriculum_id = sys.argv[1] if len(sys.argv) > 1 else ""
if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", curriculum_id):
    raise SystemExit("Expected a lowercase curriculum ID")
matches = sorted(Path("curriculum").glob(f"*/grade*/{curriculum_id}.yaml"))
if not matches:
    raise SystemExit(f"Curriculum not found for ID: {curriculum_id}")
if len(matches) > 1:
    raise SystemExit(f"Curriculum ID is ambiguous: {curriculum_id}")
path = matches[0]
print(json.dumps(yaml.safe_load(path.read_text(encoding="utf-8"))))

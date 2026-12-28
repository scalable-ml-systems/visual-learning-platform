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
path = Path("curriculum/science/grade8") / f"{curriculum_id}.yaml"
if not path.is_file():
    raise SystemExit(f"Curriculum not found: {path}")
print(json.dumps(yaml.safe_load(path.read_text(encoding="utf-8"))))

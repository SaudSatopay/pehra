"""The Lambda bundle holds two folders, handlers/ and pehra/, and nothing else from
the repository: no data files, no seed or audio scripts, no tests. Every handler
must import from that alone."""

import shutil
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
HANDLERS = ("api", "decide", "harvest", "send", "speak", "verdict", "webhook")


def test_every_handler_imports_from_the_bundle_alone(tmp_path):
    ignore = shutil.ignore_patterns("__pycache__", "*.pyc")
    shutil.copytree(REPO / "engine" / "src" / "pehra", tmp_path / "pehra", ignore=ignore)
    shutil.copytree(REPO / "backend" / "handlers", tmp_path / "handlers", ignore=ignore)
    script = (
        "import sys; sys.path.insert(0, sys.argv[1]);"
        "import importlib, pehra;"
        "assert pehra.__file__.startswith(sys.argv[1]), pehra.__file__;"
        + "".join(f"importlib.import_module('handlers.{name}').handler;" for name in HANDLERS)
        + "print('ok')"
    )
    done = subprocess.run([sys.executable, "-I", "-c", script, str(tmp_path)],
                          capture_output=True, text=True, cwd=tmp_path, timeout=120)
    assert done.returncode == 0, done.stderr
    assert done.stdout.strip() == "ok"

"""Build the optional single-file preview without changing the Pages output."""
from pathlib import Path
from shutil import copyfile
import subprocess

root = Path(__file__).resolve().parents[1]
subprocess.run(["pnpm", "offline"], cwd=root, check=True)
copyfile(root / "dist-offline/index.html", root / "aurora-preview.html")
print("Preview:", root / "aurora-preview.html")

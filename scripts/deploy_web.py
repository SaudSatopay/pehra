"""Build the site against a deployed Pehra stack and publish it on Amplify Hosting.

    uv run --project backend python scripts/deploy_web.py [--stack Pehra] [--region <region>]

Reads the API address and the Amplify app from the stack's outputs, builds web/ with that
address, zips web/dist and hands it to Amplify as a manual deployment of the main branch.
"""

from __future__ import annotations

import argparse
import io
import os
import shutil
import subprocess
import time
import urllib.request
import zipfile
from collections.abc import Callable
from pathlib import Path

import boto3

REPO = Path(__file__).resolve().parents[1]
WEB = REPO / "web"
BRANCH = "main"


def stack_outputs(stack: str, region: str | None) -> dict[str, str]:
    found = boto3.client("cloudformation", region_name=region).describe_stacks(StackName=stack)
    return {o["OutputKey"]: o["OutputValue"] for o in found["Stacks"][0].get("Outputs", [])}


def build(api_url: str, run: Callable = subprocess.run) -> Path:
    env = {**os.environ, "VITE_PEHRA_API": api_url.rstrip("/")}
    pnpm = shutil.which("pnpm") or "pnpm"  # pnpm.cmd on Windows
    run([pnpm, "exec", "vite", "build"], cwd=str(WEB), env=env, check=True)
    return WEB / "dist"


def zip_site(dist: Path) -> bytes:
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(dist.rglob("*")):
            if path.is_file():
                archive.write(path, path.relative_to(dist).as_posix())
    return data.getvalue()


def _upload(url: str, data: bytes) -> None:
    request = urllib.request.Request(url, data=data, method="PUT",
                                     headers={"Content-Type": "application/zip"})
    with urllib.request.urlopen(request, timeout=120) as response:  # noqa: S310
        response.read()


def deploy(amplify, app_id: str, site: bytes, upload: Callable[[str, bytes], None] = _upload,
           sleep: Callable[[float], None] = time.sleep) -> None:
    job = amplify.create_deployment(appId=app_id, branchName=BRANCH)
    upload(job["zipUploadUrl"], site)
    amplify.start_deployment(appId=app_id, branchName=BRANCH, jobId=job["jobId"])
    while True:
        found = amplify.get_job(appId=app_id, branchName=BRANCH, jobId=job["jobId"])
        status = found["job"]["summary"]["status"]
        if status == "SUCCEED":
            return
        if status in {"FAILED", "CANCELLED"}:
            raise SystemExit(f"Amplify deployment {job['jobId']} ended {status}; "
                             "see the Amplify console.")
        sleep(5)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--stack", default="Pehra")
    parser.add_argument("--region", default=None)
    args = parser.parse_args(argv)
    outputs = stack_outputs(args.stack, args.region)
    site = zip_site(build(outputs["ApiUrl"]))
    deploy(boto3.client("amplify", region_name=args.region), outputs["SiteAppId"], site)
    print(f"Published: {outputs['SiteUrl']} ({len(site) // 1024} KB)")


if __name__ == "__main__":
    main()

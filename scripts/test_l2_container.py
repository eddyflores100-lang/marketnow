"""Real Docker integration against a synthetic, non-networked MCP fixture only."""
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

from l2_probe_evidence import probe_is_complete

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location("probe", HERE / "l2-mcp-probe.py")
probe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(probe)
BASE = "python@sha256:c0f2c86bffc717a7b42cb53ff6022ff5f51f25f355ef496fca4b06b316e78fcd"
FIXTURE = '''import errno, json, os, sys
from pathlib import Path
assert os.getuid() == 1000
status = dict(line.split(":", 1) for line in Path("/proc/self/status").read_text().splitlines() if ":" in line)
assert int(status["CapEff"].strip(), 16) == 0
assert status["NoNewPrivs"].strip() == "1"
assert status["Seccomp"].strip() == "2"
assert set(os.listdir("/sys/class/net")) == {"lo"}
try:
    Path("/fixture/blocked").write_text("synthetic")
except OSError as exc:
    assert exc.errno == errno.EROFS
else:
    raise AssertionError("root filesystem is writable")
Path("/tmp/allowed").write_text("synthetic")
for line in sys.stdin:
    req = json.loads(line)
    if "id" not in req:
        continue
    method = req["method"]
    resp = {"jsonrpc":"2.0", "id":req["id"]}
    if method == "initialize":
        resp["result"] = {"protocolVersion":"2024-11-05", "capabilities":{"tools":{}}, "serverInfo":{"name":"fixture","version":"1"}}
    elif method == "tools/list":
        resp["result"] = {"tools":[{"name":"synthetic", "inputSchema":{"type":"object","properties":{"input":{"type":"string"}},"required":["input"]}}]}
    elif method == "tools/call":
        resp["error"] = {"code":-32602,"message":"invalid input"}
    else:
        resp["error"] = {"code":-32601,"message":"unknown method"}
    print(json.dumps(resp), flush=True)
'''


def main():
    if subprocess.run(["docker", "image", "inspect", "mcp-audit-target"], capture_output=True).returncode == 0:
        raise RuntimeError("refusing to overwrite an existing audit image")
    name = f"mcp-audit-probe-{os.environ.get('GITHUB_RUN_ID', '0')}-{os.environ.get('GITHUB_RUN_ATTEMPT', '0')}"
    profile = Path("/tmp/l2_output/seccomp-l25.json")
    if profile.exists():
        raise RuntimeError("refusing to overwrite an existing seccomp profile")
    match = re.search(r"<< 'SECCOMP'\n(.*?)\nSECCOMP", (HERE / "l2-gvisor-sandbox.sh").read_text(), re.S)
    if not match:
        raise RuntimeError("production profile missing")
    profile.parent.mkdir(parents=True, exist_ok=True)
    profile.write_text(json.dumps(json.loads(match.group(1))))
    try:
        with tempfile.TemporaryDirectory(prefix="marketnow-synthetic-") as d:
            ctx = Path(d)
            (ctx / "server.py").write_text(FIXTURE)
            (ctx / "Dockerfile").write_text(f'FROM {BASE}\nWORKDIR /fixture\nCOPY server.py .\nRUN chmod 0777 /fixture\nCMD ["python", "-u", "/fixture/server.py"]\n')
            subprocess.run(["docker", "pull", BASE], check=True, timeout=120)
            subprocess.run(["docker", "build", "--network", "none", "--tag", "mcp-audit-target", str(ctx)], check=True, timeout=120)
            evidence = probe.run_probe(probe.sandbox_command("mcp-audit-target", name, "seccomp"), timeout=30)
            evidence["sandbox_runtime"] = "seccomp"
            assert probe_is_complete(evidence), "incomplete synthetic probe"
            assert evidence["summary"]["tools_tested"] == 6
            assert all(x["result"] == "rejected" for x in evidence["adversarial_tests"])
            print("Docker synthetic integration: nonroot, no capabilities, no new privileges, seccomp, no external interface, read-only root, writable tmp, six requests rejected.")
    finally:
        subprocess.run(["docker", "rm", "-f", name], capture_output=True, timeout=30)
        subprocess.run(["docker", "image", "rm", "mcp-audit-target"], capture_output=True, timeout=30)
        profile.unlink(missing_ok=True)


if __name__ == "__main__":
    main()

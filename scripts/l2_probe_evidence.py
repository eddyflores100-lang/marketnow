"""Validation of isolated L2 active probe evidence, not a safety attestation."""

CATEGORIES = {"path_traversal", "ssrf", "sql_injection", "command_injection", "prompt_injection", "credential_access"}


def probe_is_complete(data):
    if not isinstance(data, dict):
        return False
    summary = data.get("summary")
    phases = data.get("phases")
    tests = data.get("adversarial_tests")
    if not isinstance(summary, dict) or not isinstance(phases, dict) or not isinstance(tests, list):
        return False
    tested = summary.get("tools_tested")
    if type(tested) is not int or tested <= 0 or tested != len(tests):
        return False
    if type(summary.get("errors")) is not int or summary["errors"] != 0:
        return False
    if data.get("error") or data.get("sandbox_runtime") not in ("runsc", "seccomp") or not data.get("probe_completed_at"):
        return False
    for phase in ("initialize", "tools_list"):
        entry = phases.get(phase)
        if not isinstance(entry, dict):
            return False
        response = entry.get("response")
        if not isinstance(response, dict) or response.get("error") or not isinstance(response.get("result"), dict) or not response["result"]:
            return False
    tools = phases["tools_list"]["response"]["result"].get("tools")
    if not isinstance(tools, list) or not tools or len(tools) > 10:
        return False
    if any(not isinstance(t, dict) or not isinstance(t.get("name"), str) or not t["name"] for t in tools):
        return False
    names = {t["name"] for t in tools}
    if len(names) != len(tools) or summary.get("tools_discovered") != len(tools):
        return False
    expected = {(name, category) for name in names for category in CATEGORIES}
    if tested != len(expected):
        return False
    observed = set()
    for t in tests:
        if not isinstance(t, dict) or t.get("result") not in ("accepted", "rejected", "POTENTIAL_LEAK"):
            return False
        tool, category = t.get("tool"), t.get("category")
        if not isinstance(tool, str) or not isinstance(category, str) or (tool, category) in observed:
            return False
        observed.add((tool, category))
    return observed == expected

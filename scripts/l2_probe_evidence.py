"""Validation of isolated L2 active probe evidence, not a safety attestation."""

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
    return all(isinstance(t, dict) and t.get("result") in ("accepted", "rejected", "POTENTIAL_LEAK") for t in tests)

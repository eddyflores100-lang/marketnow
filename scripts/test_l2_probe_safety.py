"""Local and CI regression checks using synthetic data and mocked Docker argv."""
import copy
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

from l2_probe_evidence import CATEGORIES, probe_is_complete

spec=importlib.util.spec_from_file_location("probe",Path(__file__).with_name("l2-mcp-probe.py"))
probe=importlib.util.module_from_spec(spec)
spec.loader.exec_module(probe)

class SandboxTests(unittest.TestCase):
    def test_fixed_docker_argv(self):
        for runtime in ("runsc","seccomp"):
            with self.subTest(runtime=runtime),patch.object(probe.os.path,"isfile",return_value=True):
                a=probe.sandbox_command("mcp-audit-target","mcp-audit-probe-123-1",runtime)
                self.assertEqual(a[:3],["docker","run","--rm"])
                self.assertEqual(a[-1],"mcp-audit-target")
                self.assertEqual(a[a.index("--network")+1],"none")
                self.assertEqual(a[a.index("--cap-drop")+1],"ALL")
                self.assertEqual(a[a.index("--user")+1],"1000:1000")
                self.assertIn("--read-only",a); self.assertIn("no-new-privileges",a)
                self.assertNotIn("--privileged",a); self.assertNotIn("--volume",a); self.assertNotIn("--env",a)
    def test_invalid_sandbox(self):
        for params in [("bad","mcp-audit-probe-1-1","runsc"),("mcp-audit-target","; bad","runsc"),("mcp-audit-target","mcp-audit-probe-1-1","host")]:
            with self.subTest(params=params),self.assertRaises(ValueError):
                probe.sandbox_command(*params)
        with patch.object(probe.os.path,"isfile",return_value=False),self.assertRaises(ValueError):
            probe.sandbox_command("mcp-audit-target","mcp-audit-probe-1-1","seccomp")
    def test_mocked_process_uses_argv(self):
        with patch.object(probe.subprocess,"Popen",side_effect=FileNotFoundError("mock")) as p:
            a=probe.sandbox_command("mcp-audit-target","mcp-audit-probe-1-1","runsc")
            self.assertIn("error",probe.run_probe(a))
            self.assertEqual(p.call_args.args[0],a)
            self.assertIs(p.call_args.kwargs["shell"],False)

class EvidenceTests(unittest.TestCase):
    def test_complete_and_incomplete(self):
        baseline={"sandbox_runtime":"runsc","summary":{"errors":0,"tools_tested":6,"tools_discovered":1},"phases":{"initialize":{"response":{"result":{"protocolVersion":"test"}}},"tools_list":{"response":{"result":{"tools":[{"name":"test"}]}}}},"probe_completed_at":"test","adversarial_tests":[{"tool":"test","category":c,"result":"rejected"} for c in sorted(CATEGORIES)]}
        self.assertTrue(probe_is_complete(baseline))
        for field,value in [("sandbox_runtime","host"),("sandbox_runtime",None),("probe_completed_at",None),("error","timeout"),("summary",{}),("summary",{"errors":1,"tools_tested":1}),("summary",{"errors":0,"tools_tested":0}),("summary",{"errors":0,"tools_tested":2}),("phases",{}),("phases",{"initialize":None}),("adversarial_tests",[]),("adversarial_tests",[{"result":"timeout"}]),("adversarial_tests",[None]),("adversarial_tests","wrong")]:
            with self.subTest(field=field,value=value):
                d=copy.deepcopy(baseline);d[field]=value;self.assertFalse(probe_is_complete(d))
        self.assertFalse(probe_is_complete(None))
        for changed in (baseline["adversarial_tests"][:-1], [baseline["adversarial_tests"][0]] * 6):
            d=copy.deepcopy(baseline); d["adversarial_tests"]=changed; d["summary"]["tools_tested"]=len(changed)
            self.assertFalse(probe_is_complete(d))

if __name__=="__main__": unittest.main()

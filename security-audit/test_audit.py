import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import audit

class GateTests(unittest.TestCase):
    def test_gate_cases(self):
        scenarios=[
            ("clean",0,{"results":[],"errors":[]},True),
            ("finding",0,{"results":[{"check_id":"test","path":"x.py","start":{"line":1},"extra":{"severity":"WARNING"}}],"errors":[]},True),
            ("partial analysis",0,{"results":[],"errors":[{"message":"parse error"}]},False),
            ("exit one",1,{"results":[],"errors":[]},False),
            ("exit two",2,{"results":[],"errors":[]},False),
            ("stale evidence",0,None,False),
            ("wrong root",0,[],False),
            ("wrong results",0,{"results":"wrong","errors":[]},False),
            ("bad finding",0,{"results":[1],"errors":[]},False),
            ("bad nested finding",0,{"results":[{"start":1}],"errors":[]},False),
            ("bad error",0,{"results":[],"errors":[1]},False),
            ("timeout",None,subprocess.TimeoutExpired("semgrep",900),False),
            ("missing executable",None,FileNotFoundError("semgrep"),False),
            ("invalid json",0,"{bad",False),
        ]
        for label,code,payload,expected in scenarios:
            with self.subTest(label=label), tempfile.TemporaryDirectory() as tmp:
                path=Path(tmp)/"security-audit-results.json"
                path.write_text('{"results":[],"errors":[]}')
                def command(args,**kwargs):
                    fresh=Path(args[args.index("--output")+1])
                    if isinstance(payload,Exception): raise payload
                    if payload is not None:
                        fresh.write_text(payload if isinstance(payload,str) else json.dumps(payload))
                    return subprocess.CompletedProcess(args,code,"","")
                with patch.object(audit,"command",command):
                    state={"repository":tmp,"sha":"a"*40,"inventory":{"git_ok":True}}
                    state.update(audit.scan(state))
                    state.update(audit.triage(state))
                    self.assertEqual(audit.verify(state)["verification"]["scanner_completed"],expected)
                    if not expected and code==0 and payload is None:
                        self.assertNotEqual(json.loads(path.read_text())["errors"],[])
    def test_inventory_failure(self):
        clean={"scan":{"output_valid":True,"exit_code":0,"errors":[]},"triage":{"findings":[]},"inventory":{"git_ok":False},"sha":"a"}
        self.assertFalse(audit.verify(clean)["verification"]["scanner_completed"])
        clean["inventory"]["git_ok"]=True
        clean["sha"]=""
        self.assertFalse(audit.verify(clean)["verification"]["scanner_completed"])
if __name__=="__main__": unittest.main()

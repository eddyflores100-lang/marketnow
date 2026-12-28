import json
import os
import yaml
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
class WorkflowInputTests(unittest.TestCase):
    def test_numeric_arguments(self):
        root=Path(__file__).resolve().parents[1]
        cases=[
            (".github/workflows/deep-audit-all-skills.yml","Run deep audit","AUDIT_MAX_INPUT","AUDIT_START_INPUT",[("0","1",["--start","1"]),("800","0",["--max","800","--start","0"]),("1;echo bad","0",None),("800","x",None),("","0",None)]),
            (".github/workflows/external-discovery.yml","Run external directory discovery (queue mode)","MAX_NEW_INPUT",None,[("1995","",[]),("0","",[]),("10","",["--max","10"]),("1;echo bad","",None),("","",None)]),
            (".github/workflows/viral-loop-tracker.yml","Run viral loop tracker","DAYS_INPUT",None,[("30","",["--days=30"]),("0","",["--days=0"]),("x","",None),("1;echo bad","",None),("","",None)])
        ]
        with tempfile.TemporaryDirectory() as d:
            stub=Path(d)/"node"
            stub.write_text('#!/bin/bash\nprintf "%s\\n" "$@"\n')
            stub.chmod(0o700)
            for path,step,first,second,tests in cases:
                obj=yaml.load((root/path).read_text(),Loader=yaml.BaseLoader)
                src=next(s["run"] for job in obj["jobs"].values() for s in job["steps"] if s.get("name")==step)
                self.assertEqual(subprocess.run(["bash","-n"],input=src,text=True).returncode,0)
                for x,y,expected in tests:
                    with self.subTest(path=path,value=x,second_value=y):
                        env={"PATH":d+os.pathsep+"/usr/bin:/bin","SENTINEL_CERT_SECRET":"test",first:x}
                        if second: env[second]=y
                        result=subprocess.run(["bash","-e","-c",src],env=env,capture_output=True,text=True)
                        if expected is None: self.assertEqual(result.returncode,2)
                        else:
                            self.assertEqual(result.returncode,0)
                            self.assertEqual(result.stdout.splitlines()[1:],expected)

if __name__=="__main__": unittest.main()

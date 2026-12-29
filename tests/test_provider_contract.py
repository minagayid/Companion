"""Offline Companion provider contract regression. Does not import serve.py or launch the server."""
import ast
import pathlib
import sys
import types
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'serve.py'

def configuration(text, env, saved_fixture=""):
    tree = ast.parse(text)
    names = {"API_KEY", "PROVIDER", "API_BASE", "API_MODEL"}
    nodes = [
        node for node in tree.body
        if (isinstance(node, ast.Assign) and any(
            isinstance(target, ast.Name) and target.id in names
            for target in node.targets))
        or (isinstance(node, ast.If)
            and "COMPANION_API_BASE" in ast.unparse(node.test))
    ]
    if len(nodes) != 5:
        raise AssertionError("Review current source configuration shape before regression")
    namespace = {
        "os": types.SimpleNamespace(environ=dict(env)),
        "_stored_key": lambda: saved_fixture,
    }
    exec(compile(ast.Module(body=nodes, type_ignores=[]),
                 "<offline-fixture>", "exec"), namespace)
    provider = namespace["PROVIDER"]
    return provider, provider in namespace["API_BASE"], namespace["API_MODEL"]

class ProviderContract(unittest.TestCase):
    def run_case(self, env, saved, expected):
        self.assertEqual(configuration(SOURCE.read_text(), env, saved), expected)
    def test_default_without_key(self):
        self.run_case({}, "", ("local", False, ""))
    def test_explicit_local_with_saved_fixture(self):
        self.run_case({"COMPANION_PROVIDER":"local"}, "fixture-key", ("local", False, ""))
    def test_explicit_local_with_hosted_override(self):
        self.run_case({"COMPANION_PROVIDER":"local","COMPANION_API_BASE":"https://example.invalid/"}, "", ("local", False, ""))
    def test_uppercase_local(self):
        self.run_case({"COMPANION_PROVIDER":"LOCAL","COMPANION_API_BASE":"https://example.invalid/"}, "fixture-key", ("local", False, ""))
    def test_padded_local(self):
        self.run_case({"COMPANION_PROVIDER":" local ","COMPANION_API_BASE":"https://example.invalid/"}, "fixture-key", ("local", False, ""))
    def test_default_hosted_with_saved_fixture(self):
        self.run_case({}, "fixture-key", ("groq", True, "qwen/qwen3.8-27b"))
    def test_hosted_override(self):
        self.run_case({"COMPANION_API_BASE":"https://example.invalid/"}, "fixture-key", ("groq", True, "qwen/qwen3.8-27b"))
    def test_explicit_openrouter(self):
        self.run_case({"COMPANION_PROVIDER":"openrouter","COMPANION_API_BASE":"https://example.invalid/"}, "fixture-key", ("openrouter", True, "google/gemma-4-31b-it:free"))
    def test_custom_hosted(self):
        self.run_case({"COMPANION_PROVIDER":"custom","COMPANION_API_BASE":"https://example.invalid/","COMPANION_API_MODEL":"fixture-model"}, "fixture-key", ("custom", True, "fixture-model"))
    def test_local_with_model_override(self):
        self.run_case({"COMPANION_PROVIDER":"local","COMPANION_API_MODEL":"fixture-model","COMPANION_API_BASE":"https://example.invalid/"}, "fixture-key", ("local", False, "fixture-model"))
    def test_routing_predicates(self):
        tree = ast.parse(SOURCE.read_text())
        for name in ("chat", "stream", "hear", "do_GET"):
            node = next(x for x in ast.walk(tree) if isinstance(x, ast.FunctionDef) and x.name == name)
            self.assertIn("PROVIDER in API_BASE", ast.unparse(node))


class LauncherContract(unittest.TestCase):
    """Run the actual launcher with fake modules and inert paths; no I/O."""
    def evaluate(self, argv, env, saved=""):
        import builtins
        reads = []
        calls = []
        chosen = []
        class FakePath:
            def __init__(self, value): self.value = str(value)
            def resolve(self): return self
            @property
            def parent(self): return self
            def exists(self): return True
            def read_text(self, **kwargs):
                reads.append(self.value)
                return saved
            def __str__(self): return self.value
        fake_os = types.SimpleNamespace(environ=dict(env), chdir=lambda _: None, name='posix')
        fake_sys = types.SimpleNamespace(argv=['start.py']+argv, executable='fixture-python',
                                         stdin=types.SimpleNamespace(isatty=lambda:False),
                                         exit=lambda code: (_ for _ in ()).throw(SystemExit(code)))
        fake_models = types.SimpleNamespace(
            choose=lambda args: chosen.append(args) or 'lite',
            MODELS={'lite':'fixture-model.gguf'}, installed=lambda _: True,
            check=lambda _: (True,''), needs_gb=lambda _:2)
        def run(args, **kwargs):
            calls.append((args, dict(fake_os.environ)))
            return types.SimpleNamespace(returncode=0)
        fake_subprocess = types.SimpleNamespace(run=run, check_call=lambda _:self.fail('unexpected setup'))
        fake_threading = types.SimpleNamespace(Timer=lambda *_:types.SimpleNamespace(start=lambda:None))
        mods={'pathlib':types.SimpleNamespace(Path=FakePath), 'os':fake_os,'sys':fake_sys,
              'models':fake_models,'subprocess':fake_subprocess,'threading':fake_threading,
              'webbrowser':types.SimpleNamespace(open=lambda _:self.fail('unexpected browser'))}
        scope={'__file__':'start.py','__builtins__':dict(vars(builtins),
               __import__=lambda name,*args,**kwargs:mods[name],print=lambda *args,**kwargs:None)}
        try: exec(compile((ROOT/'start.py').read_text(),'start.py','exec'),scope)
        except SystemExit as exc: self.assertEqual(exc.code,0)
        self.assertEqual(len(calls),1)
        return calls[0],reads,chosen
    def assert_local(self, argv, env, saved=''):
        (args,reached),reads,chosen=self.evaluate(argv,env,saved)
        self.assertEqual(reached.get('COMPANION_PROVIDER'),'local')
        self.assertEqual(args,['.venv/bin/python','serve.py'])
        self.assertEqual(chosen,[['--model','lite'] if '--model' in argv else []])
        provider, hosted, _ = configuration(SOURCE.read_text(),reached,saved)
        self.assertEqual((provider,hosted),('local',False))
        return reads
    def test_explicit_flag_with_hosted_environment(self):
        self.assertEqual(self.assert_local(['--local','--model','lite'],
              {'COMPANION_PROVIDER':'groq','COMPANION_API_KEY':'fixture','COMPANION_API_BASE':'https://example.invalid/'},'fixture'),[])
    def test_explicit_flag_with_saved_hosted_key(self):
        self.assertEqual(self.assert_local(['--local'],{},'fixture'),[])
    def test_explicit_provider_local_skips_key(self):
        self.assertEqual(self.assert_local([],{'COMPANION_PROVIDER':' local ','COMPANION_API_KEY':'fixture'},'fixture'),[])
    def test_no_key_with_hosted_environment_falls_back_local(self):
        self.assertEqual(self.assert_local([],{'COMPANION_PROVIDER':'openrouter'}),['.companion-key'])
    def test_default_hosted_environment(self):
        (args,reached),reads,chosen=self.evaluate([],{'COMPANION_API_KEY':'fixture'})
        self.assertEqual((args,reached['COMPANION_PROVIDER'],reads,chosen),(['fixture-python','serve.py'],'groq',[],[]))
    def test_default_hosted_saved_key(self):
        (args,reached),reads,chosen=self.evaluate([],{},'fixture')
        self.assertEqual((args,reached['COMPANION_PROVIDER'],reads,chosen),(['fixture-python','serve.py'],'groq',['.companion-key'],[]))
    def test_no_key_default_local(self):
        self.assertEqual(self.assert_local([],{}),['.companion-key'])

if __name__ == '__main__':
    unittest.main()

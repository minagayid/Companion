"""A provider failure is named, not shown as a silent character.

The free hosted quota runs out, a key is rejected, a network drops. None of those
mean the local model is missing, and a player told that will go looking for a
runtime that was never involved. This drives the real /chat path against a stub
that answers 429 and 401, so it needs no key and no model.
"""
import importlib.util
import json
import os
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STATUS = [429]


class Failing(BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get('Content-Length', '0'))
        self.rfile.read(n)
        body = json.dumps({'error': {'message': 'rate limited'}}).encode()
        self.send_response(STATUS[0])
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def load(port):
    os.environ['COMPANION_PROVIDER'] = 'groq'
    os.environ['COMPANION_API_KEY'] = 'stub-key'
    os.environ['COMPANION_API_BASE'] = f'http://127.0.0.1:{port}'
    spec = importlib.util.spec_from_file_location('companion_serve_errors', ROOT / 'serve.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class ProviderErrorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), Failing)
        cls.port = cls.server.server_address[1]
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.serve = load(cls.port)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()

    def ask(self):
        return self.serve.chat_safe({'messages': [{'role': 'user', 'content': 'hello'}], 'mode': 'Chat', 'memory': []})

    def test_a_rate_limited_provider_is_named(self):
        STATUS[0] = 429
        out = self.ask()
        self.assertEqual(out.get('provider_error'), 'rate_limited')
        self.assertEqual(out.get('reply'), '')
        self.assertTrue(out.get('broke_mode'))

    def test_a_rejected_key_is_named(self):
        STATUS[0] = 401
        self.assertEqual(self.ask().get('provider_error'), 'key_rejected')

    def test_an_unexpected_status_is_a_provider_error(self):
        STATUS[0] = 500
        self.assertEqual(self.ask().get('provider_error'), 'provider_error')


if __name__ == '__main__':
    unittest.main()

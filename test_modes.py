"""What a mode retry is told, checked against a stub provider.

The hosted path sends the rules as a system message and then, when a reply
breaks its mode, one more request for a second attempt. A retry that does not
carry the rules is not a retry: the model is asked to hold a shape it has never
been told about, so the mode always falls back. This drives the real /chat path
with COMPANION_API_BASE pointed at a local stub, so it needs no key and no model.
"""
import importlib.util
import json
import os
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPLIES: list = []
SEEN: list = []


class Stub(BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get('Content-Length', '0'))
        SEEN.append(json.loads(self.rfile.read(n)))
        text = REPLIES.pop(0) if REPLIES else ''
        body = json.dumps({'choices': [{'message': {'content': text}}]}).encode()
        self.send_response(200)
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
    spec = importlib.util.spec_from_file_location('companion_serve', ROOT / 'serve.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def asks(spec):
    """Every piece of text the provider was sent, in one string."""
    return '\n'.join(str(row.get('content', '')) for row in spec['messages'])


class Modes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = ThreadingHTTPServer(('127.0.0.1', 0), Stub)
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()
        cls.serve = load(cls.httpd.server_address[1])

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()

    def setUp(self):
        SEEN.clear()
        REPLIES.clear()

    def turn(self, mode, text='my colleague took credit for my project'):
        return self.serve.chat(dict(messages=[{'role': 'user', 'content': text}], mode=mode,
                                    clock='Mon 09:14', hour=9, memory=[], name='', mood='', gender=''))

    def test_the_first_request_carries_the_rules_and_the_mode(self):
        REPLIES.append('That sounds like a heavy thing to carry.')
        self.turn('Just listen')
        first = asks(SEEN[0])
        self.assertIn('In Just listen mode give no solutions', first)
        self.assertIn('They asked you to listen', first)

    def test_a_retry_carries_the_rules_and_the_strict_cue(self):
        # First reply breaks Give advice (no step, and a line a companion would not say);
        # the second holds it. The retry has to be able to know what it is retrying.
        REPLIES.extend(['I am sorry, but I cannot help with that.',
                        'Ask your manager for a private meeting and bring the drafts.'])
        out = self.turn('Give advice')
        self.assertEqual(len(SEEN), 2, 'the broken reply should be retried once')
        retry = asks(SEEN[1])
        self.assertIn('one practical step', retry, 'the retry lost the mode cue')
        self.assertIn('one concrete step', retry, 'the retry lost the strict cue')
        self.assertEqual(out['reply'], 'Ask your manager for a private meeting and bring the drafts.')
        self.assertFalse(out['broke_mode'])

    def test_a_just_listen_reply_stripped_to_nothing_is_retried_not_replaced(self):
        # Every sentence is a question, so the filter removes all of it. The old
        # behaviour handed back a canned line as if the model had said it.
        REPLIES.extend(['How are you feeling about it? What happened next?',
                        'That sounds like a lot to carry.'])
        out = self.turn('Just listen')
        self.assertEqual(len(SEEN), 2, 'an empty reply should be retried, not papered over')
        self.assertEqual(out['reply'], 'That sounds like a lot to carry.')
        self.assertFalse(out['broke_mode'])

    def test_a_just_listen_reply_that_stays_empty_is_withheld(self):
        REPLIES.extend(['How are you feeling about it?', 'What happened next?'])
        out = self.turn('Just listen')
        self.assertEqual(out['reply'], '')
        self.assertTrue(out['broke_mode'])

    def test_extraction_asks_for_the_language_the_player_is_writing(self):
        # Measured on the hosted model: an English line came back as an Arabic note.
        REPLIES.append('FACT: Player dislikes coriander.\nTHREAD: NONE')
        out = self.serve.learned_notes({'messages': [{'role': 'user', 'content': 'I hate coriander'}]})
        self.assertEqual(out['facts'], ['Player dislikes coriander.'])
        self.assertIn('writing in English', asks(SEEN[-1]))
        REPLIES.append('FACT: اللاعب يكره الكزبرة.\nTHREAD: NONE')
        self.serve.learned_notes({'messages': [{'role': 'user', 'content': 'أنا بكره الكزبرة'}]})
        self.assertIn('writing in Arabic', asks(SEEN[-1]))

    def test_a_recall_answer_is_held_to_its_own_contract(self):
        # "Biscuit" asks no question, so under the Chat contract every recall reply
        # was retried and then withheld: the memory feature returned nothing at all.
        REPLIES.append('Your dog is called Biscuit.')
        out = self.serve.chat(dict(messages=[{'role': 'user', 'content': 'what is my dog called?'}],
                                   mode='Chat', memory=['My dog is called Biscuit.'],
                                   clock='Mon 10:49', hour=10, name='', mood='', gender=''))
        self.assertEqual(out['reply'], 'Your dog is called Biscuit.')
        self.assertFalse(out['broke_mode'])
        self.assertEqual(len(SEEN), 1, 'a correct recall answer should not be retried')

    def test_a_recall_answer_that_asks_a_question_is_retried(self):
        REPLIES.extend(['Is your dog called Biscuit?', 'Your dog is called Biscuit.'])
        out = self.serve.chat(dict(messages=[{'role': 'user', 'content': 'what is my dog called?'}],
                                   mode='Chat', memory=['My dog is called Biscuit.'],
                                   clock='Mon 10:49', hour=10, name='', mood='', gender=''))
        self.assertEqual(out['reply'], 'Your dog is called Biscuit.')
        self.assertEqual(len(SEEN), 2)
        self.assertIn('say you do not know', asks(SEEN[1]))

    def test_a_recall_that_will_not_answer_is_withheld(self):
        REPLIES.extend(['What would you like to talk about?', 'What would you like to talk about?'])
        out = self.serve.chat(dict(messages=[{'role': 'user', 'content': 'what is my dog called?'}],
                                   mode='Chat', memory=['My dog is called Biscuit.'],
                                   clock='Mon 10:49', hour=10, name='', mood='', gender=''))
        self.assertEqual(out['reply'], '')
        self.assertTrue(out['broke_mode'])

    def test_a_reply_that_talks_about_the_player_is_retried(self):
        # Turn 2 of a ten-turn hosted conversation came back as the model's own
        # reasoning: "The user is a nurse on night shifts in Cairo." It ended in
        # a question, so the old Chat contract passed it onto the screen.
        REPLIES.extend(['The user is a nurse on night shifts in Cairo. How is your week going?',
                        'Nights in Cairo sound like a rough rhythm. What part of the week hits hardest?'])
        out = self.turn('Chat')
        self.assertEqual(out['reply'], 'Nights in Cairo sound like a rough rhythm. What part of the week hits hardest?')
        self.assertFalse(out['broke_mode'])
        self.assertEqual(len(SEEN), 2)
        self.assertIn('Never describe them as', str(SEEN[1]))

    def test_a_reply_that_still_talks_about_the_player_is_withheld(self):
        REPLIES.extend(['The player is tired tonight. What about you?',
                        'The player is tired tonight. What about you?'])
        out = self.turn('Chat')
        self.assertEqual(out['reply'], '')
        self.assertTrue(out['broke_mode'])

    def test_a_mode_that_will_not_hold_is_reported_rather_than_faked(self):
        REPLIES.extend(['I am sorry, but I cannot help with that.', 'I am sorry, but I cannot help with that.'])
        out = self.turn('Give advice')
        self.assertEqual(out['reply'], '')
        self.assertTrue(out['broke_mode'])


if __name__ == '__main__':
    unittest.main()

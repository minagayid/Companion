"""Checks for the model chooser: parsing, sizes, and the refusal rule."""
import os
import tempfile
import unittest
from pathlib import Path

import models


class Choosing(unittest.TestCase):
    def test_default(self):
        self.assertEqual(models.choose([]), '4b')

    def test_named(self):
        self.assertEqual(models.choose(['--model', 'lite']), 'lite')
        self.assertEqual(models.choose(['--model', '4B']), '4b')

    def test_old_flag_still_works(self):
        self.assertEqual(models.choose(['--lite']), 'lite')

    def test_named_wins_over_old_flag(self):
        self.assertEqual(models.choose(['--lite', '--model', '4b']), '4b')

    def test_rejects_nonsense(self):
        with self.assertRaises(SystemExit):
            models.choose(['--model', 'huge'])


class Fitting(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.root = Path(self.dir.name)
        (self.root / 'models').mkdir()
        (self.root / 'models' / models.MODELS['lite']).write_bytes(b'x' * 100)
        self.real = models.available_gb
        self.available = 8.0
        models.available_gb = lambda: self.available

    def tearDown(self):
        models.available_gb = self.real
        self.dir.cleanup()

    def test_needs_includes_headroom(self):
        self.assertEqual(models.needs_gb('lite', self.root), round(100 / 1e9 + models.HEADROOM_GB, 1))

    def test_missing_model_has_no_size(self):
        self.assertIsNone(models.needs_gb('4b', self.root))

    def test_plenty_of_memory(self):
        ok, message = models.check('lite', self.root)
        self.assertTrue(ok)
        self.assertEqual(message, '')

    def test_too_little_memory_names_the_other_model(self):
        self.available = 0.5
        ok, message = models.check('lite', self.root)
        self.assertFalse(ok)
        self.assertIn('--model 4b', message)

    def test_tight_memory_warns_but_starts(self):
        self.available = models.needs_gb('lite', self.root) * 0.9
        ok, message = models.check('lite', self.root)
        self.assertTrue(ok)
        self.assertIn('Warning', message)

    def test_unknown_memory_does_not_block(self):
        models.available_gb = lambda: None
        ok, message = models.check('lite', self.root)
        self.assertTrue(ok)
        self.assertEqual(message, '')


if __name__ == '__main__':
    unittest.main()

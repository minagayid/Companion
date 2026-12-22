"""Unit checks for the parts that decide what the companion says and remembers.
No model, no browser: these run anywhere."""
import unittest
from serve import guess_notes, parse_notes, part_of_day, gap_phrase, clean_reply, situation, dedupe_opening


class Notes(unittest.TestCase):
    def test_names_and_places(self):
        out = guess_notes([dict(role='user', content='My dog is called Biscuit. I live in Alexandria.')])
        self.assertIn('My dog is called Biscuit.', out['facts'])
        self.assertIn('I live in Alexandria.', out['facts'])

    def test_preferences(self):
        out = guess_notes([dict(role='user', content='I really love late night walks by the sea.')])
        self.assertTrue(any('love late night walks' in f for f in out['facts']))

    def test_threads_keep_their_time(self):
        out = guess_notes([dict(role='user', content='I need to call my sister back tomorrow about the money.')])
        self.assertEqual(out['threads'][0]['what'][:14], 'call my sister')
        self.assertEqual(out['threads'][0]['when'], 'tomorrow')

    def test_assistant_words_are_ignored(self):
        out = guess_notes([dict(role='assistant', content='My name is Mira and I live in Cairo.')])
        self.assertEqual(out['facts'], [])

    def test_nothing_is_invented(self):
        out = guess_notes([dict(role='user', content='Long day.')])
        self.assertEqual((out['facts'], out['threads']), ([], []))

    def test_model_lines_are_parsed(self):
        raw = 'FACT: Their sister is called Yara.\nTHREAD: call her back | Friday\nTHREAD: decide about the flat | -'
        out = parse_notes(raw)
        self.assertEqual(out['facts'], ['Their sister is called Yara.'])
        self.assertEqual(out['threads'][0], dict(what='call her back', when='Friday'))
        self.assertEqual(out['threads'][1]['when'], '')

    def test_unreadable_answer_is_not_an_error(self):
        self.assertEqual(parse_notes('I am not sure what to write here.'), dict(facts=[], threads=[]))


class Timing(unittest.TestCase):
    def test_part_of_day(self):
        self.assertEqual(part_of_day(3), 'very late at night')
        self.assertEqual(part_of_day(9), 'morning')
        self.assertEqual(part_of_day(15), 'afternoon')
        self.assertEqual(part_of_day(19), 'evening')
        self.assertEqual(part_of_day(23), 'late evening')

    def test_gap_phrases(self):
        self.assertIn('mid-conversation', gap_phrase(1))
        self.assertIn('40 minutes', gap_phrase(40))
        self.assertIn('2 hours', gap_phrase(120))
        self.assertIn('3 days', gap_phrase(60 * 24 * 3))

    def test_situation_carries_time_and_threads(self):
        text = situation(dict(clock='Tuesday 21:14', hour=21, gap_minutes=2880,
                              threads=[dict(what='calling her sister', when='Friday')], affect='low'))
        self.assertIn('Tuesday 21:14', text)
        self.assertIn('evening', text)
        self.assertIn('2 days', text)
        self.assertIn('calling her sister', text)
        self.assertIn('sound low', text)


class Openings(unittest.TestCase):
    def test_second_greeting_is_dropped(self):
        self.assertEqual(dedupe_opening('Evening. Biscuit is a loyal dog.', 'Evening. What is still on your mind?'),
                         'Biscuit is a loyal dog.')

    def test_first_greeting_is_kept(self):
        self.assertEqual(dedupe_opening('Evening. How did it land?', 'What is left today?'),
                         'Evening. How did it land?')

    def test_different_time_of_day_is_kept(self):
        self.assertEqual(dedupe_opening('Morning. You are up early.', 'Evening. Still awake?'),
                         'Morning. You are up early.')


class Replies(unittest.TestCase):
    def test_just_listen_strips_questions_and_advice(self):
        out = clean_reply('That sounds heavy. You should try writing it down. Would you like to vent?', 'Just listen', False, False)
        self.assertEqual(out, 'That sounds heavy.')

    def test_just_listen_never_returns_nothing(self):
        self.assertTrue(clean_reply('You should try a walk. What do you think?', 'Just listen', False, False))

    def test_recall_keeps_one_sentence(self):
        out = clean_reply('Your dog is called Biscuit. You also mentioned a cat. Anything else?', 'Chat', True, False)
        self.assertEqual(out, 'Your dog is called Biscuit.')

    def test_think_blocks_are_removed(self):
        self.assertEqual(clean_reply(' thinking\nhmm\n</think>\nI am here.', 'Chat', False, False), 'I am here.')


if __name__ == '__main__':
    unittest.main()

"""Unit checks for the parts that decide what the companion says and remembers.
No model, no browser: these run anywhere."""
import unittest
from serve import (guess_notes, parse_notes, part_of_day, gap_phrase, clean_reply, situation,
                   dedupe_opening, strip_assistant_speak, contract)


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

    def test_just_listen_returns_nothing_rather_than_a_canned_line(self):
        # The filter used to hand back "I'm listening. Take your time." here, which
        # the interface showed as the model's own words. Nothing is the honest
        # answer: enforce() retries with the strict cue and, if that fails too,
        # the app says the mode was not held. test_modes.py covers that path.
        self.assertEqual(clean_reply('You should try a walk. What do you think?', 'Just listen', False, False), '')

    def test_just_listen_drops_an_invitation_to_say_more(self):
        # Both were measured on the hosted model on 29 Dec: the first is a question
        # with the punctuation filed off, the second is the same offer in a sentence.
        self.assertEqual(
            clean_reply('That is a frustrating thing to have happen. Tell me more about what led up to that.',
                        'Just listen', False, False),
            'That is a frustrating thing to have happen.')
        self.assertEqual(
            clean_reply('That must have been hard to watch. I am here to listen if you want to talk.',
                        'Just listen', False, False),
            'That must have been hard to watch.')

    def test_just_listen_keeps_a_reflection_that_mentions_listening(self):
        # The filter must not eat the mode's own vocabulary when it is a reflection.
        self.assertEqual(clean_reply('You are unsure how to approach him.', 'Just listen', False, False),
                         'You are unsure how to approach him.')

    def test_recall_keeps_one_sentence(self):
        out = clean_reply('Your dog is called Biscuit. You also mentioned a cat. Anything else?', 'Chat', True, False)
        self.assertEqual(out, 'Your dog is called Biscuit.')

    def test_think_blocks_are_removed(self):
        self.assertEqual(clean_reply(' thinking\nhmm\n</think>\nI am here.', 'Chat', False, False), 'I am here.')


class OrdinarySpeech(unittest.TestCase):
    """The notebook against how people actually type, not how a test writes.
    Before this corpus the reader caught 3 of the 14 real cases and raised one
    false thread; it now catches all 14 and raises none on the neutral lines."""

    CASES = [
        ('my mum called again, she wants me to come over sunday', 'thread'),
        ("i've been at the gym every morning this week", 'fact'),
        ("work's been brutal, my manager keeps moving the deadline", 'fact'),
        ("my girlfriend's name is Nour", 'fact'),
        ('i hate my commute, two hours each way', 'fact'),
        ('i need to finish the visa paperwork before the 30th', 'thread'),
        ('the interview is on tuesday at 10', 'thread'),
        ("we're moving to alexandria in september", 'fact'),
        ('my brother is getting married in march', 'fact'),
        ('i quit coffee last month', 'fact'),
        ('أختي اسمها يارا', 'fact'),
        ('أنا ساكن في الجيزة', 'fact'),
        ('لازم أرد على أختي بكرة', 'thread'),
        ('بحب القهوة الصبح', 'fact'),
        ('Long day.', 'none'),
        ('I think I am avoiding it because she will ask about the money.', 'none'),
        ('what do you think about that', 'none'),
        ('haha that is funny', 'none'),
        ('I should probably go to bed', 'none'),
    ]

    def test_every_case(self):
        for text, want in self.CASES:
            out = guess_notes([dict(role='user', content=text)])
            got = 'thread' if out['threads'] else 'fact' if out['facts'] else 'none'
            self.assertEqual(got, want, f'{text!r} -> {out}')

    def test_notes_keep_their_own_words(self):
        out = guess_notes([dict(role='user', content="my girlfriend's name is Nour")])
        self.assertEqual(out['facts'], ["My girlfriend's name is Nour."])

    def test_time_is_lifted_out_of_the_thread(self):
        out = guess_notes([dict(role='user', content='the interview is on tuesday at 10')])
        self.assertEqual(out['threads'], [dict(what='the interview', when='tuesday at 10')])

    def test_short_thread_keeps_its_time(self):
        out = guess_notes([dict(role='user', content='my mum called again, she wants me to come over sunday')])
        self.assertEqual(out['threads'], [dict(what='come over sunday', when='sunday')])

    def test_a_passing_thought_is_not_a_thread(self):
        out = guess_notes([dict(role='user', content='I should probably go to bed')])
        self.assertEqual(out['threads'], [])

    def test_a_verb_is_not_a_name(self):
        out = guess_notes([dict(role='user', content='my sister is calling me again')])
        self.assertEqual(out['facts'], [])


class Modes(unittest.TestCase):
    """Each mode makes a promise; these check the promise is testable."""

    def test_assistant_speak_is_removed(self):
        said = "That sounds heavy. Let me know if there's anything else I can do."
        self.assertEqual(strip_assistant_speak(said), 'That sounds heavy.')

    def test_the_other_help_desk_tail(self):
        said = "That sounds heavy. Let me know if I can help you in any way."
        self.assertEqual(strip_assistant_speak(said), 'That sounds heavy.')

    def test_a_reply_that_is_only_assistant_speak_comes_back_empty(self):
        said = "I'm sorry, but I can't help with that. Let me know if there is anything else."
        self.assertEqual(strip_assistant_speak(said), '')

    def test_just_listen_rejects_questions_and_advice(self):
        self.assertFalse(contract('Just listen', 'That sounds heavy, what happened?')[0])
        self.assertFalse(contract('Just listen', 'You should try writing it down.')[0])
        self.assertTrue(contract('Just listen', 'That sounds heavy. I am here.')[0])

    def test_give_advice_needs_a_step(self):
        self.assertFalse(contract('Give advice', 'That sounds really hard.')[0])
        self.assertTrue(contract('Give advice', 'Try writing down what you did before Monday.')[0])

    def test_chat_has_to_ask_something(self):
        self.assertFalse(contract('Chat', 'I understand your frustration.')[0])
        self.assertTrue(contract('Chat', 'I understand. What did he say?')[0])

    def test_empty_is_never_a_pass(self):
        for mode in ('Just listen', 'Give advice', 'Chat'):
            self.assertFalse(contract(mode, '   ')[0])


class Provenance(unittest.TestCase):
    """Each kept fact says where it came from, and the two kinds stay distinct."""

    def test_read_and_model_facts_are_labelled_separately(self):
        import serve
        facts, meta = serve.note_facts(['My dog is called Biscuit.'],
                                       ['My dog is called Biscuit.', 'I live in Alexandria.'],
                                       '2026-12-29')
        self.assertEqual(facts, ['My dog is called Biscuit.', 'I live in Alexandria.'])
        self.assertEqual([m['source'] for m in meta], ['read', 'model'])
        self.assertTrue(all(m['when'] == '2026-12-29' for m in meta))

    def test_a_duplicate_the_model_repeats_is_not_counted_twice(self):
        import serve
        facts, meta = serve.note_facts(['I live in Alexandria.'],
                                       ['I live in Alexandria.'], '2026-12-29')
        self.assertEqual(facts, ['I live in Alexandria.'])
        self.assertEqual(len(meta), 1)

    def test_a_model_note_that_repeats_a_read_note_is_dropped(self):
        # Measured on the hosted model: the reader wrote "I've been avoiding the
        # dentist for two years..." and the model wrote "Player has avoided the
        # dentist for two years." The player saw the same fact twice.
        import serve
        facts, meta = serve.note_facts(
            ["I've been avoiding the dentist for two years and I still hav."],
            ['Player has avoided the dentist for two years.'], '2026-12-29')
        self.assertEqual(len(facts), 1)
        self.assertEqual(meta[0]['source'], 'read')

    def test_a_model_restatement_of_a_read_note_is_dropped(self):
        # Measured on the hosted model: the reader kept the player's line and the
        # model added "Player dislikes coriander, describing its taste as soapy."
        import serve
        facts, meta = serve.note_facts(['I hate coriander, it tastes like soap.'],
                                       ['Player dislikes coriander, describing its taste as soapy.'],
                                       '2026-12-29')
        self.assertEqual(facts, ['I hate coriander, it tastes like soap.'])
        self.assertEqual([m['source'] for m in meta], ['read'])

    def test_two_different_notes_are_both_kept(self):
        import serve
        facts, meta = serve.note_facts(['My dog is called Biscuit.'],
                                       ['Player works as a nurse in Cairo.'], '2026-12-29')
        self.assertEqual(len(facts), 2)
        self.assertEqual([m['source'] for m in meta], ['read', 'model'])

    def test_none_is_not_a_note(self):
        # The model answered "THREAD: NONE | -" and the app offered a thread called NONE.
        import serve
        self.assertEqual(serve.parse_notes('FACT: none\nTHREAD: NONE | -'), dict(facts=[], threads=[]))
        self.assertEqual(serve.parse_notes('FACT: My dog is called Biscuit.\nTHREAD: NONE'),
                         dict(facts=['My dog is called Biscuit.'], threads=[]))

    def test_at_most_three_notes_keep_their_labels(self):
        import serve
        guessed = [f'Fact number {i} about me.' for i in range(5)]
        facts, meta = serve.note_facts(guessed, [], '2026-12-29')
        self.assertEqual(len(facts), 3)
        self.assertEqual(len(meta), 3)


if __name__ == '__main__':
    unittest.main()



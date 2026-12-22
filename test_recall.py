import unittest
from serve import is_recall

class Recall(unittest.TestCase):
    facts=['My dog is named Biscuit.', 'I live in Alexandria.']
    def test_notes(self):
        for text in ['What is the name of my dog?', 'Where do I live?', 'Do you remember my hometown?', 'فاكر أنا ساكن فين؟']:
            self.assertTrue(is_recall(text,self.facts))
    def test_no_notes(self):
        self.assertFalse(is_recall('What is the name of my dog?',[]))
    def test_conversation(self):
        for text in ['What should I do?', 'How can I help my dog?', 'Where can I buy food?', 'I need to vent.']:
            self.assertFalse(is_recall(text,self.facts))

if __name__=='__main__': unittest.main()

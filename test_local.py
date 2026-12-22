"""Live integration checks after installing models. Run with the project venv."""
import io
import unittest
import serve

class Live(unittest.TestCase):
    def test_listen(self):
        for text in ['My colleague took credit for my project. Just listen.',
                     'أنا تعبان من الشغل ومحتاج حد يسمعني بس.']:
            reply=serve.chat(dict(name='Sam',gender='Male',mood='Warm',mode='Just listen',
                         messages=[dict(role='user',content=text)]))['reply']
            self.assertTrue(reply)
            self.assertNotRegex(reply,r'[?؟]')
            print(reply)

    def test_local_audio(self):
        self.assertEqual(len(serve.voices),3)
        for voice in serve.voices:
            ar=voice.startswith('ar')
            wav=serve.speak(dict(text='صباح الخير' if ar else 'My favorite color is green. I love visiting the ocean.',
                          voice=voice,mood='Warm',tone='Soft'))
            self.assertTrue(wav.startswith(b'RIFF'))
            if not ar:
                text=' '.join(x.text for x in serve.ears().transcribe(io.BytesIO(wav),language='en')[0])
                self.assertIn('green',text.lower())
                print(text)

if __name__=='__main__': unittest.main()

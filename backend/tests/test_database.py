import os
import tempfile
import unittest
from unittest.mock import patch

from app import database


class DatabaseTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        database_url = "sqlite:///" + os.path.join(self.temp_dir.name, "test.db")
        self.env_patch = patch.dict(os.environ, {"DATABASE_URL": database_url})
        self.env_patch.start()
        database.initialize()

    def tearDown(self):
        self.env_patch.stop()
        self.temp_dir.cleanup()

    def test_session_report_and_transcription_round_trip(self):
        session = database.create_session("Sessão de teste", "SISTA IV")
        session_id = session["id"]

        report = {"title": "Relatório atualizado", "event": "SISTA IV", "topic": "Teste"}
        self.assertTrue(database.update_report(session_id, report))

        transcript = {
            "text": "Esta é uma fala de teste.",
            "model": "whisper-large-v3-turbo",
            "language": "pt",
            "duration": 4.2,
            "segments": [{"start": 0.0, "end": 4.2, "text": "Esta é uma fala de teste."}],
        }
        saved = database.save_transcription(session_id, "teste.wav", transcript)
        self.assertIsNotNone(saved)

        loaded = database.get_session(session_id)
        self.assertEqual(loaded["report"]["topic"], "Teste")
        self.assertEqual(loaded["transcriptions"][0]["text"], transcript["text"])
        self.assertEqual(loaded["transcriptions"][0]["segments"][0]["start"], 0.0)

    def test_missing_session_returns_none(self):
        self.assertIsNone(database.get_session("missing"))
        self.assertIsNone(database.save_transcription("missing", "x.wav", {"text": "x"}))


if __name__ == "__main__":
    unittest.main()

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
        analysis = {"resumo": "A sessão discutiu uma proposta.", "temas": ["proposta"]}
        analysis_saved = database.save_transcription_analysis(saved["id"], analysis)
        self.assertEqual(analysis_saved["analysis"]["resumo"], analysis["resumo"])
        reloaded = database.get_session(session_id)
        self.assertEqual(reloaded["transcriptions"][0]["analysis"]["analysis"]["resumo"], analysis["resumo"])

    def test_notes_are_persisted_separately_from_original_text(self):
        session = database.create_session("Sessão com notas", "SISTA IV")
        note = database.create_note(
            session["id"], "relato",
            "A comissão suspendeu a discussão para consultar o regulamento.",
        )
        self.assertIsNotNone(note)
        self.assertEqual(note["content"], "A comissão suspendeu a discussão para consultar o regulamento.")
        analysis = {
            "tipo": "relato",
            "resumo": "O registro descreve uma pausa para consulta ao regulamento.",
            "relevancia": "media",
            "disclaimer": "Análise editorial automática; não confirma a veracidade do relato.",
        }
        saved = database.save_note_analysis(note["id"], analysis)
        self.assertEqual(saved["content"], note["content"])
        self.assertEqual(saved["ai_analysis"]["resumo"], analysis["resumo"])
        self.assertEqual(saved["analysis_status"], "analyzed")
        loaded = database.list_notes(session["id"])
        self.assertEqual(len(loaded), 1)

    def test_consolidated_text_and_clear_ai_analyses_preserve_originals(self):
        session = database.create_session("Sessão consolidada", "SISTA IV")
        session_id = session["id"]
        transcript = database.save_transcription(session_id, "audio.wav", {"text": "Fala original."})
        note = database.create_note(session_id, "observacao", "Observação original.")
        database.save_transcription_analysis(transcript["id"], {"resumo": "Análise do áudio."})
        database.save_note_analysis(note["id"], {"resumo": "Análise da observação."})
        self.assertTrue(database.save_consolidated_text(session_id, "Texto editorial consolidado."))
        self.assertEqual(database.get_session(session_id)["report"]["consolidated_text"], "Texto editorial consolidado.")

        self.assertTrue(database.delete_session_ai_analyses(session_id))
        loaded = database.get_session(session_id)
        self.assertEqual(loaded["transcriptions"][0]["text"], "Fala original.")
        self.assertIsNone(loaded["transcriptions"][0]["analysis"])
        loaded_notes = database.list_notes(session_id)
        self.assertEqual(loaded_notes[0]["content"], "Observação original.")
        self.assertEqual(loaded_notes[0]["ai_analysis"], {})
        self.assertNotIn("consolidated_text", loaded["report"])

    def test_edit_and_delete_note_clear_analysis_and_stale_consolidated_text(self):
        session = database.create_session("Sessão com edição", "SISTA IV")
        session_id = session["id"]
        note = database.create_note(session_id, "relato", "Texto original da anotação.")
        database.save_note_analysis(note["id"], {"resumo": "Análise antiga."})
        database.save_consolidated_text(session_id, "Rascunho que contém a anotação antiga.")

        updated = database.update_note(session_id, note["id"], "observacao", "Texto corrigido da anotação.")
        self.assertEqual(updated["content"], "Texto corrigido da anotação.")
        self.assertEqual(updated["category"], "observacao")
        self.assertEqual(updated["ai_analysis"], {})
        self.assertEqual(updated["analysis_status"], "pending")
        self.assertNotIn("consolidated_text", database.get_session(session_id)["report"])

        database.save_note_analysis(note["id"], {"resumo": "Nova análise."})
        database.save_consolidated_text(session_id, "Novo rascunho.")
        self.assertTrue(database.delete_note(session_id, note["id"]))
        self.assertEqual(database.list_notes(session_id), [])
        self.assertNotIn("consolidated_text", database.get_session(session_id)["report"])
        self.assertFalse(database.delete_note(session_id, note["id"]))

    def test_deleting_audio_removes_transcription_analysis_and_invalidates_consolidated_text(self):
        session = database.create_session("Sessão com áudio", "SISTA IV")
        session_id = session["id"]
        transcript = database.save_transcription(
            session_id, "gravacao.wav", {"text": "Fala associada ao áudio."}
        )
        database.save_transcription_analysis(transcript["id"], {"resumo": "Análise vinculada."})
        database.save_consolidated_text(session_id, "Texto que inclui o áudio.")
        audio = database.save_audio_file(
            session_id, transcript["id"], "gravacao.wav", b"fake-audio-bytes", "audio/wav"
        )
        self.assertIsNotNone(audio)
        self.assertTrue(database.delete_audio_file(session_id, audio["id"]))
        loaded = database.get_session(session_id)
        self.assertEqual(loaded["transcriptions"], [])
        self.assertEqual(loaded["audio_files"], [])
        self.assertNotIn("consolidated_text", loaded["report"])
        self.assertFalse(database.delete_audio_file(session_id, audio["id"]))

    def test_missing_session_returns_none(self):
        self.assertIsNone(database.get_session("missing"))
        self.assertIsNone(database.save_transcription("missing", "x.wav", {"text": "x"}))
        self.assertIsNone(database.list_notes("missing"))
        self.assertIsNone(database.create_note("missing", "observacao", "Texto de teste"))


if __name__ == "__main__":
    unittest.main()

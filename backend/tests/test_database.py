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

    def test_transcription_processing_metadata_is_persisted(self):
        session = database.create_session("Sessão com áudio otimizado", "SISTA IV")
        saved = database.save_transcription(session["id"], "debate.flac", {
            "text": "Fala preservada.",
            "model": "whisper-large-v3-turbo",
            "language": "pt",
            "duration": 960,
            "segments": [{"start": 0, "end": 2, "text": "Fala preservada."}],
            "processing": {
                "converted_to_flac_mono_16khz": True,
                "chunk_count": 2,
                "overlap_seconds": 2,
                "timestamps_rebased_to_original_audio": True,
            },
        })
        loaded = database.get_session(session["id"])
        self.assertEqual(loaded["transcriptions"][0]["processing"]["chunk_count"], 2)
        self.assertTrue(loaded["transcriptions"][0]["processing"]["timestamps_rebased_to_original_audio"])

    def test_report_revision_can_be_restored_without_losing_current_version(self):
        session = database.create_session("Sessão com histórico", "SISTA IV")
        session_id = session["id"]
        first = {"title": "Primeira versão", "event": "SISTA IV", "topic": "Tema inicial"}
        second = {"title": "Segunda versão", "event": "SISTA IV", "topic": "Tema revisado"}
        self.assertTrue(database.update_report(session_id, first))
        self.assertTrue(database.update_report(session_id, second))
        revisions = database.list_editorial_revisions(session_id)
        self.assertEqual(len(revisions), 2)
        self.assertEqual(revisions[0]["kind"], "report")
        restored = database.restore_editorial_revision(session_id, revisions[0]["id"])
        self.assertTrue(restored["restored"])
        self.assertEqual(database.get_session(session_id)["report"]["topic"], "Tema inicial")
        self.assertGreaterEqual(len(database.list_editorial_revisions(session_id)), 3)

    def test_consolidated_text_revision_can_be_restored(self):
        session = database.create_session("Sessão com rascunhos", "SISTA IV")
        session_id = session["id"]
        database.save_consolidated_text(session_id, "Rascunho inicial.")
        database.save_consolidated_text(session_id, "Rascunho revisado.")
        revisions = database.list_editorial_revisions(session_id)
        revision = next(item for item in revisions if item["kind"] == "consolidated")
        database.restore_editorial_revision(session_id, revision["id"])
        self.assertEqual(
            database.get_session(session_id)["report"]["consolidated_text"],
            "Rascunho inicial.",
        )

    def test_speaker_roster_and_segment_assignments_are_persistent(self):
        session = database.create_session("Sessão com falantes", "SISTA IV")
        transcript = database.save_transcription(session["id"], "debate.wav", {
            "text": "A fala original permanece intacta.",
            "segments": [
                {"start": 0, "end": 2, "text": "A fala original permanece intacta."},
            ],
        })
        claim = database.create_claim(session["id"], {
            "transcription_id": transcript["id"],
            "segment_index": 0,
            "normalized_claim": "A fala original apresenta uma afirmação verificável.",
        })
        speaker = database.create_speaker(session["id"], "Debatedora 1", "A favor")
        database.save_consolidated_text(session["id"], "Rascunho anterior à identificação.")
        saved = database.assign_transcription_speakers(
            session["id"], transcript["id"], {0: speaker["id"]}
        )
        self.assertEqual(saved["segments"][0]["text"], "A fala original permanece intacta.")
        self.assertEqual(saved["segments"][0]["speaker_name"], "Debatedora 1")
        loaded = database.get_session(session["id"])
        self.assertEqual(loaded["transcriptions"][0]["segments"][0]["speaker_id"], speaker["id"])
        self.assertEqual(database.list_speakers(session["id"])[0]["role"], "A favor")
        self.assertEqual(database.list_claims(session["id"])[0]["speaker"], "Debatedora 1")
        self.assertNotIn("consolidated_text", loaded["report"])
        self.assertTrue(database.delete_speaker(session["id"], speaker["id"]))
        cleared = database.get_session(session["id"])["transcriptions"][0]["segments"][0]
        self.assertNotIn("speaker_id", cleared)
        self.assertEqual(cleared["text"], "A fala original permanece intacta.")
        self.assertEqual(database.list_claims(session["id"])[0]["speaker"], "")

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
        claim = database.create_claim(session_id, {
            "transcription_id": transcript["id"],
            "exact_quote": "Fala associada ao áudio.",
            "normalized_claim": "Fala associada ao áudio.",
        })
        evidence = database.create_evidence(session_id, {
            "claim_id": claim["id"],
            "title": "Fonte vinculada ao áudio",
            "url": "https://example.org/audio-source",
            "excerpt": "Trecho da fonte.",
        })
        database.save_consolidated_text(session_id, "Texto que inclui o áudio.")
        audio = database.save_audio_file(
            session_id, transcript["id"], "gravacao.wav", b"fake-audio-bytes", "audio/wav"
        )
        self.assertIsNotNone(audio)
        self.assertTrue(database.delete_audio_file(session_id, audio["id"]))
        loaded = database.get_session(session_id)
        self.assertEqual(loaded["transcriptions"], [])
        self.assertEqual(loaded["audio_files"], [])
        self.assertEqual(database.list_claims(session_id), [])
        self.assertEqual(database.list_evidence(session_id), [])
        self.assertNotIn("consolidated_text", loaded["report"])
        self.assertFalse(database.delete_audio_file(session_id, audio["id"]))

    def test_missing_session_returns_none(self):
        self.assertIsNone(database.get_session("missing"))
        self.assertIsNone(database.save_transcription("missing", "x.wav", {"text": "x"}))
        self.assertIsNone(database.list_notes("missing"))
        self.assertIsNone(database.create_note("missing", "observacao", "Texto de teste"))


    def test_claims_and_evidence_are_persisted_and_linked(self):
        session = database.create_session("Sessão de apuração", "SISTA IV")
        session_id = session["id"]
        transcript = database.save_transcription(
            session_id, "fala.wav", {"text": "A cidade possui três hospitais."}
        )
        claim = database.create_claim(session_id, {
            "transcription_id": transcript["id"],
            "segment_index": 2,
            "exact_quote": "A cidade possui três hospitais.",
            "normalized_claim": "A cidade possui três hospitais.",
            "speaker": "Delegação A",
            "status": "Não verificada",
        })
        self.assertIsNotNone(claim)
        evidence = database.create_evidence(session_id, {
            "claim_id": claim["id"],
            "title": "Cadastro oficial de unidades de saúde",
            "institution": "Secretaria de Saúde",
            "url": "https://example.org/saude",
            "excerpt": "Relação de unidades cadastradas.",
            "relation": "Contexto",
        })
        self.assertIsNotNone(evidence)
        self.assertEqual(database.list_claims(session_id)[0]["status"], "Não verificada")
        self.assertEqual(database.list_evidence(session_id)[0]["claim_id"], claim["id"])

        updated = database.update_claim(session_id, claim["id"], {
            "transcription_id": transcript["id"],
            "segment_index": 2,
            "exact_quote": "A cidade possui três hospitais.",
            "normalized_claim": "A cidade possui três hospitais.",
            "speaker": "Delegação A",
            "status": "Confirmada",
            "confidence": "Média",
            "rationale": "A fonte oficial consultada sustenta a informação.",
        })
        self.assertEqual(updated["status"], "Confirmada")
        self.assertTrue(database.delete_claim(session_id, claim["id"]))
        self.assertIsNone(database.list_evidence(session_id)[0]["claim_id"])
        self.assertTrue(database.delete_evidence(session_id, evidence["id"]))
        self.assertEqual(database.list_evidence(session_id), [])

    def test_claims_and_evidence_are_scoped_to_session(self):
        first = database.create_session("Primeira", "SISTA IV")
        second = database.create_session("Segunda", "SISTA IV")
        claim = database.create_claim(first["id"], {"normalized_claim": "Afirmação de teste"})
        self.assertIsNotNone(claim)
        self.assertIsNone(database.update_claim(second["id"], claim["id"], {
            "normalized_claim": "Tentativa de alteração"
        }))
        self.assertFalse(database.delete_claim(second["id"], claim["id"]))
        self.assertIsNone(database.list_claims("sessao-inexistente"))
        self.assertIsNone(database.list_evidence("sessao-inexistente"))

    def test_note_claims_are_removed_when_note_changes_and_research_state_persists(self):
        session = database.create_session("Apuração de anotação", "SISTA IV")
        session_id = session["id"]
        note = database.create_note(session_id, "relato", "Um delegado retirou uma bandeira durante a sessão.")
        claim = database.create_claim(session_id, {
            "source_note_id": note["id"],
            "exact_quote": "Um delegado retirou uma bandeira durante a sessão.",
            "normalized_claim": "Um delegado retirou uma bandeira durante a sessão.",
            "status": "Não verificada",
        })
        evidence = database.create_evidence(session_id, {
            "claim_id": claim["id"],
            "title": "Registro de imprensa",
            "url": "https://example.org/registro",
            "excerpt": "Trecho de teste.",
            "relation": "Contexto",
        })
        self.assertTrue(database.update_claim_research(
            claim["id"], "Concluída", "delegado bandeira sessão",
            "2026-12-09T00:00:00+00:00", "Fonte insuficiente.",
            "Não verificada", "Baixa",
        ))
        saved = database.list_claims(session_id)[0]
        self.assertEqual(saved["research_status"], "Concluída")
        self.assertEqual(saved["research_query"], "delegado bandeira sessão")
        self.assertEqual(saved["source_note_id"], note["id"])

        updated = database.update_note(
            session_id, note["id"], "relato",
            "Correção: um delegado recolheu a bandeira após a sessão.",
        )
        self.assertIn("Correção", updated["content"])
        self.assertEqual(database.list_claims(session_id), [])
        self.assertIsNone(database.list_evidence(session_id)[0]["claim_id"])
        self.assertEqual(database.list_evidence(session_id)[0]["id"], evidence["id"])

if __name__ == "__main__":
    unittest.main()
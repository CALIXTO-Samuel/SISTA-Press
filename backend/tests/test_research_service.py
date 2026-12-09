import json
import os
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app import database, research_service


class ResearchServiceTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        database_url = "sqlite:///" + os.path.join(self.temp_dir.name, "research.db")
        self.env_patch = patch.dict(os.environ, {
            "DATABASE_URL": database_url,
            "GROQ_API_KEY": "test-key",
        })
        self.env_patch.start()
        database.initialize()

    def tearDown(self):
        self.env_patch.stop()
        self.temp_dir.cleanup()

    def test_note_claim_extractor_receives_original_note_and_category(self):
        note = {"content": "Um delegado retirou uma bandeira.", "category": "relato"}
        expected = [{"normalized_claim": "Um delegado retirou uma bandeira."}]
        with patch.object(research_service, "_extract_note_claims_from_text", return_value=expected) as extract:
            result = research_service._extract_note_claims_from_note(note)
        self.assertEqual(result, expected)
        extract.assert_called_once_with(note["content"], "relato")

    def test_search_snippets_alone_cannot_confirm_claim(self):
        payload = {
            "status": "Confirmada",
            "confianca": "Alta",
            "justificativa": "Dois snippets parecem apoiar a afirmação.",
            "relacoes": [
                {"indice": 0, "relacao": "A favor", "trecho_relevante": ""},
                {"indice": 1, "relacao": "A favor", "trecho_relevante": ""},
            ],
        }
        response = SimpleNamespace(choices=[
            SimpleNamespace(message=SimpleNamespace(content=json.dumps(payload, ensure_ascii=False)))
        ])
        fake_client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(create=lambda **kwargs: response)
            )
        )
        sources = [
            {"url": "https://one.example/source", "page_fetched": False},
            {"url": "https://two.example/source", "page_fetched": False},
        ]
        with patch.object(research_service, "_groq_client", return_value=(fake_client, "test-model")):
            result = research_service._assess_claim({"normalized_claim": "Afirmação verificável."}, sources)
        self.assertEqual(result["status"], "Não verificada")
        self.assertEqual(result["confidence"], "Baixa")

    def test_transcript_claim_is_created_researched_and_linked_to_sources(self):
        session = database.create_session("Sessão de apuração", "SISTA IV")
        session_id = session["id"]
        transcript = database.save_transcription(session_id, "fala.wav", {
            "text": "A cidade possui três hospitais.",
            "segments": [{"start": 0, "end": 2, "text": "A cidade possui três hospitais."}],
        })
        database.save_transcription_analysis(transcript["id"], {
            "alegacoes": [{
                "segmento_indice": 0,
                "citacao_exata": "A cidade possui três hospitais.",
                "alegacao_normalizada": "A cidade possui três hospitais.",
                "verificavel": True,
                "motivo": "Afirmação factual.",
            }]
        })
        sources = [
            {
                "title": "Cadastro municipal",
                "url": "https://saude.example/hospitais",
                "snippet": "Três unidades hospitalares.",
                "page_text": "O município possui três hospitais cadastrados.",
                "page_fetched": True,
                "domain": "saude.example",
            },
            {
                "title": "Relatório estadual",
                "url": "https://estado.example/relatorio",
                "snippet": "Relação de hospitais.",
                "page_text": "A cidade possui três hospitais.",
                "page_fetched": True,
                "domain": "estado.example",
            },
        ]
        assessment = {
            "status": "Confirmada",
            "confidence": "Alta",
            "rationale": "Duas fontes independentes consultadas sustentam a informação.",
            "relations": [
                {"indice": 0, "relacao": "A favor", "trecho_relevante": "O município possui três hospitais cadastrados."},
                {"indice": 1, "relacao": "A favor", "trecho_relevante": "A cidade possui três hospitais."},
            ],
        }
        with patch.object(research_service, "_search_web", return_value=sources), patch.object(
            research_service, "_assess_claim", return_value=assessment
        ):
            result = research_service.investigate_session(session_id)

        claims = database.list_claims(session_id)
        evidence = database.list_evidence(session_id)
        self.assertEqual(result["new_claims"], 1)
        self.assertEqual(result["researched_claims"], 1)
        self.assertEqual(claims[0]["status"], "Confirmada")
        self.assertEqual(claims[0]["research_status"], "Concluída")
        self.assertEqual(len(evidence), 2)
        self.assertTrue(all(item["claim_id"] == claims[0]["id"] for item in evidence))


if __name__ == "__main__":
    unittest.main()

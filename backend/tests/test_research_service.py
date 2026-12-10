import json
import os
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app import database, groq_service, research_service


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

    def test_trusted_source_allowlist_rejects_social_forums_blogs_and_wikipedia(self):
        rejected = [
            "https://www.instagram.com/reel/example",
            "https://www.reddit.com/r/example",
            "https://personalblog.example/post",
            "https://pt.wikipedia.org/wiki/Exemplo",
        ]
        accepted = [
            "https://www.ibge.gov.br/",
            "https://www.un.org/",
            "https://www.scielo.br/",
            "https://www.reuters.com/world/",
            "https://www.university.edu.br/research",
        ]
        for url in rejected:
            self.assertFalse(research_service._is_trusted_source_url(url), url)
        for url in accepted:
            self.assertTrue(research_service._is_trusted_source_url(url), url)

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


    def test_investigation_generates_analysis_and_claims_from_audio_automatically(self):
        session = database.create_session("Sessão automática", "SISTA IV")
        session_id = session["id"]
        transcript = database.save_transcription(session_id, "fala.wav", {
            "text": "A cidade possui três hospitais.",
            "segments": [{"start": 0, "end": 2, "text": "A cidade possui três hospitais."}],
        })
        generated_analysis = {
            "argumentos": [{
                "argumento": "A fala usa o número de hospitais como justificativa.",
                "segmento_indices": [0],
                "observacao": "Estrutura argumentativa identificada.",
            }],
            "alegacoes": [{
                "segmento_indice": 0,
                "citacao_exata": "A cidade possui três hospitais.",
                "alegacao_normalizada": "A cidade possui três hospitais.",
                "verificavel": True,
                "motivo": "Dado objetivo que pode ser comparado com registros oficiais.",
            }],
        }
        sources = [{
            "title": "Cadastro municipal",
            "url": "https://saude.example/hospitais",
            "snippet": "Relação de hospitais.",
            "page_text": "O município possui três hospitais cadastrados.",
            "page_fetched": True,
            "domain": "saude.example",
        }]
        assessment = {
            "status": "Não verificada",
            "confidence": "Baixa",
            "rationale": "Foi localizada uma fonte, quantidade insuficiente para confirmação.",
            "relations": [{"indice": 0, "relacao": "A favor", "trecho_relevante": "O município possui três hospitais cadastrados."}],
        }
        with patch.object(research_service, "analyze_transcription", return_value=generated_analysis), \
             patch.object(research_service, "_search_web", return_value=sources), \
             patch.object(research_service, "_assess_claim", return_value=assessment):
            result = research_service.investigate_session(session_id)

        loaded = database.get_session(session_id)
        claims = database.list_claims(session_id)
        self.assertEqual(result["analyzed_transcriptions"], 1)
        self.assertEqual(result["new_claims"], 1)
        self.assertEqual(len(claims), 1)
        self.assertEqual(claims[0]["normalized_claim"], "A cidade possui três hospitais.")
        self.assertEqual(loaded["transcriptions"][0]["analysis"]["analysis"]["argumentos"][0]["argumento"],
                         generated_analysis["argumentos"][0]["argumento"])
        self.assertEqual(claims[0]["status"], "Não verificada")

    def test_audio_analysis_normalizes_arguments_and_rejects_invalid_claim_quotes(self):
        response_payload = {
            "resumo": "Resumo de teste.",
            "argumentos": [
                {"argumento": "Argumento válido.", "segmento_indices": [0, 99, "1"], "observacao": "Nota."},
                "texto solto que não é um objeto",
            ],
            "alegacoes": [
                {"segmento_indice": 0, "citacao_exata": "Trecho inventado.", "alegacao_normalizada": "Afirmação objetiva verificável.", "verificavel": True},
                {"segmento_indice": 99, "citacao_exata": "A fala original.", "alegacao_normalizada": "Outra afirmação objetiva verificável.", "verificavel": True},
            ],
        }
        response = SimpleNamespace(choices=[
            SimpleNamespace(message=SimpleNamespace(content=json.dumps(response_payload, ensure_ascii=False)))
        ])
        fake_client = SimpleNamespace(chat=SimpleNamespace(
            completions=SimpleNamespace(create=lambda **kwargs: response)
        ))
        with patch.object(groq_service, "Groq", return_value=fake_client):
            result = groq_service.analyze_transcription(
                "A fala original.", [{"start": 0, "end": 1, "text": "A fala original."}]
            )
        self.assertEqual(len(result["argumentos"]), 1)
        self.assertEqual(result["argumentos"][0]["segmento_indices"], [0])
        self.assertEqual(result["alegacoes"][0]["citacao_exata"], "")
        self.assertIsNone(result["alegacoes"][1]["segmento_indice"])


if __name__ == "__main__":
    unittest.main()

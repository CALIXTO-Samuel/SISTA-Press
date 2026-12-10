from __future__ import annotations

import unittest

from app.edition_context import EDITION_CONTEXT, add_edition_context, edition_prompt_context


class EditionContextTests(unittest.TestCase):
    def test_official_event_metadata_is_complete(self):
        self.assertEqual(EDITION_CONTEXT["theme"], "DEPENDÊNCIA")
        self.assertEqual(EDITION_CONTEXT["dates"], ["2027-05-21", "2027-05-22", "2027-05-23"])
        self.assertEqual(EDITION_CONTEXT["location"], "Centro Educacional São Tomás de Aquino")
        self.assertEqual(EDITION_CONTEXT["reference"], "Amartya Sen")

    def test_promo_scenario_dimensions_are_available_to_analysis(self):
        prompt = edition_prompt_context()
        for term in ("recursos", "energia", "tecnologia", "alianças", "poder de negociação"):
            self.assertIn(term, prompt.casefold())
        self.assertIn("cadeias de suprimento", prompt)
        self.assertIn("acordos foram efetivamente firmados", prompt)

    def test_prompt_context_contains_editorial_safeguards(self):
        prompt = edition_prompt_context()
        self.assertIn("DEPENDÊNCIA", prompt)
        self.assertIn("21, 22 e 23 de maio de 2027", prompt)
        self.assertIn("Não force uma relação com o tema", prompt)
        self.assertIn("plural, independente e baseada em evidências", prompt)
        self.assertIn("não confunda a simulação com acontecimentos reais", prompt)

    def test_context_is_merged_into_system_message_without_changing_user_content(self):
        original = [
            {"role": "system", "content": "Analise o material."},
            {"role": "user", "content": "A fala original deve permanecer intacta."},
        ]
        result = add_edition_context(original)
        self.assertEqual(len(result), 2)
        self.assertIn("DEPENDÊNCIA", result[0]["content"])
        self.assertIn("recursos", result[0]["content"].casefold())
        self.assertIn("Analise o material.", result[0]["content"])
        self.assertEqual(result[1], original[1])
        self.assertEqual(original[0]["content"], "Analise o material.")

    def test_context_is_inserted_when_no_system_message_exists(self):
        result = add_edition_context([{"role": "user", "content": "Texto original."}])
        self.assertEqual(result[0]["role"], "system")
        self.assertIn("alianças", result[0]["content"].casefold())
        self.assertEqual(result[1]["content"], "Texto original.")


if __name__ == "__main__":
    unittest.main()

from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from app.groq_service import _audio_max_upload_bytes, _merge_boundary_text, _strip_overlap_prefix


class AudioPreparationTests(unittest.TestCase):
    def test_free_tier_default_uses_conservative_24mb_cap(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(_audio_max_upload_bytes(), 24_000_000)

    def test_configured_upload_cap_is_bounded_to_documented_api_maximum(self):
        with patch.dict(os.environ, {"SISTA_GROQ_AUDIO_MAX_BYTES": "99000000"}):
            self.assertEqual(_audio_max_upload_bytes(), 99_000_000)
        with patch.dict(os.environ, {"SISTA_GROQ_AUDIO_MAX_BYTES": "500000000"}):
            self.assertEqual(_audio_max_upload_bytes(), 100_000_000)

    def test_invalid_upload_cap_falls_back_safely(self):
        with patch.dict(os.environ, {"SISTA_GROQ_AUDIO_MAX_BYTES": "invalid"}):
            self.assertEqual(_audio_max_upload_bytes(), 24_000_000)

    def test_overlap_words_are_removed_without_losing_following_content(self):
        merged = _merge_boundary_text(
            "A comissão apresentou os dados mais recentes do relatório",
            "mais recentes do relatório durante a sessão pública de hoje",
        )
        self.assertEqual(
            merged,
            "A comissão apresentou os dados mais recentes do relatório durante a sessão pública de hoje",
        )

    def test_overlapping_segment_prefix_is_removed(self):
        self.assertEqual(
            _strip_overlap_prefix("A informação foi publicada no relatório", "no relatório em março"),
            "em março",
        )

    def test_non_overlapping_text_is_preserved(self):
        left = "A primeira fala apresentou o orçamento anual"
        right = "A segunda fala discutiu a execução financeira"
        self.assertEqual(_merge_boundary_text(left, right), left + " " + right)


if __name__ == "__main__":
    unittest.main()

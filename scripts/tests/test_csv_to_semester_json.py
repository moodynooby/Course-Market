import importlib.util
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


MODULE_PATH = Path(__file__).resolve().parents[1] / "csv_to_semester_json.py"
SPEC = importlib.util.spec_from_file_location("csv_to_semester_json", MODULE_PATH)
IMPORTER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(IMPORTER)


class SplitInstructorNamesTests(unittest.TestCase):
    def test_removes_placeholders_case_insensitively(self):
        names = IMPORTER.split_instructor_names(
            "Harnain Arora, To be Announced, NOT ADDED, tba"
        )

        self.assertEqual(names, ["Harnain Arora"])

    def test_keeps_real_instructor_names(self):
        names = IMPORTER.split_instructor_names("Parijat Pandya, Jalaj Singh")

        self.assertEqual(names, ["Parijat Pandya", "Jalaj Singh"])


class BuildSectionsMetadataTests(unittest.TestCase):
    def test_preserves_catalog_metadata_and_normalizes_empty_values(self):
        sections = IMPORTER.build_sections(
            [
                {
                    "Course Code": "CSE101",
                    "Course Name": "Introduction to Computing",
                    "Credits": "3",
                    "Faculty": "Ada Lovelace",
                    "Schedule": "TBA",
                    "Course Description": "Course description",
                    "Prerequisite Course": "CSE100 Foundations\n  AND MAT101 Calculus",
                    "Antirequisite Course": "None",
                    "GER Categories": "",
                }
            ],
            "Winter2027",
        )

        self.assertEqual(len(sections), 1)
        self.assertEqual(
            sections[0]["prerequisites"],
            "CSE100 Foundations\n  AND MAT101 Calculus",
        )
        self.assertIsNone(sections[0]["antirequisites"])
        self.assertIsNone(sections[0]["gerCategories"])


class ResolveInputsTests(unittest.TestCase):
    def _resolve(self, names):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in names:
                (root / name).touch()
            with patch.object(IMPORTER, "PROJECT_ROOT", root):
                return IMPORTER.resolve_inputs(None)

    def test_no_files_returns_empty(self):
        self.assertEqual(self._resolve([]), [])

    def test_single_file_discovered(self):
        result = self._resolve(["Course_Directory_Winter_2027.csv"])
        self.assertEqual([p.name for p in result], ["Course_Directory_Winter_2027.csv"])

    def test_xlsx_preferred_over_same_stem_csv(self):
        result = self._resolve(
            ["Course_Directory_Winter_2027.csv", "Course_Directory_Winter_2027.xlsx"]
        )
        self.assertEqual([p.name for p in result], ["Course_Directory_Winter_2027.xlsx"])

    def test_multiple_distinct_sources_rejected(self):
        with self.assertRaises(ValueError):
            self._resolve(
                ["Course_Directory_Winter_2027.xlsx", "Course_Directory_Summer_2027.csv"]
            )


if __name__ == "__main__":
    unittest.main()

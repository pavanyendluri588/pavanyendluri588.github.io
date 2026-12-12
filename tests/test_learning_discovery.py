import tempfile
import unittest
from pathlib import Path

from scripts import build_learning_manifest as discovery


class LearningDiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.original_learning_dir = discovery.LEARNING_DIR
        discovery.LEARNING_DIR = Path(self.temporary_directory.name) / "Learning"
        discovery.LEARNING_DIR.mkdir()

    def tearDown(self):
        discovery.LEARNING_DIR = self.original_learning_dir
        self.temporary_directory.cleanup()

    def write_note(self, path, content):
        note = discovery.LEARNING_DIR / path
        note.parent.mkdir(parents=True, exist_ok=True)
        note.write_text(content, encoding="utf-8")

    def test_discovers_nested_unicode_content_and_empty_directories(self):
        self.write_note("index.md", "# Library\n\n[Physics](Physics/Quantum%20Notes/index.md)\n")
        self.write_note(
            "Physics/Quantum Notes/index.md",
            "---\ntitle: Quantum Foundations\ntags:\n  - Physics\n  - Quantum\n"
            "difficulty: intermediate\nestimated_time: 20\n---\n\n# Quantum Foundations\n\nMatter and waves.\n",
        )
        (discovery.LEARNING_DIR / "Physics" / "Empty Folder").mkdir(parents=True)

        manifest, search_index, broken_links = discovery.build_index()

        document = next(item for item in manifest["documents"] if "Quantum Notes" in item["path"])
        self.assertEqual(document["title"], "Quantum Foundations")
        self.assertEqual(document["tags"], ["Physics", "Quantum"])
        self.assertEqual(document["difficulty"], "intermediate")
        self.assertEqual(document["estimatedTime"], 20)
        self.assertTrue(any(item["path"] == "Physics/Empty Folder" for item in manifest["directories"]))
        self.assertEqual(len(search_index["documents"]), 2)
        self.assertEqual(broken_links, [])

    def test_builds_wikilink_backlinks_and_reports_broken_targets(self):
        self.write_note("AI/index.md", "# AI\n\n[[Agentic-AI/Agents|Agent systems]]\n")
        self.write_note("AI/Agentic-AI/Agents.md", "# Agents\n\n[Missing](missing-note.md)\n")

        manifest, _, broken_links = discovery.build_index()

        agents = next(item for item in manifest["documents"] if item["path"].endswith("Agents.md"))
        self.assertTrue(any(link["path"] == "AI/index.md" and link["type"] == "wiki"
                            for link in agents["backlinks"]))
        self.assertEqual(broken_links[0]["target"], "missing-note.md")
        self.assertEqual(manifest["diagnostics"]["brokenLinks"], broken_links)

    def test_artifacts_are_assets_not_pages_and_existing_assets_validate(self):
        self.write_note("Physics/Optics.md", "# Optics\n\n![Spectrum](../artifacts/spectrum.png)\n")
        self.write_note("artifacts/reference.md", "# Not a learning page\n")
        attachment = discovery.LEARNING_DIR / "artifacts" / "spectrum.png"
        attachment.parent.mkdir(parents=True, exist_ok=True)
        attachment.write_bytes(b"not-a-real-image")

        manifest, _, broken_links = discovery.build_index()

        self.assertEqual([item["path"] for item in manifest["documents"]], ["Physics/Optics.md"])
        self.assertEqual(broken_links, [])

    def test_stable_ids_aliases_and_research_metadata(self):
        self.write_note("AI/index.md", "# AI\n\n[[id:agent-core|Agent core]]\n")
        self.write_note(
            "AI/Agent-Core.md",
            "---\nid: agent-core\naliases:\n  - Agent systems\ntags:\n  - AI\n"
            "status: planned\nconcept_type: protocol\nsources:\n  - https://example.org/spec\n---\n\n# Agent core\n",
        )

        manifest, search_index, broken_links = discovery.build_index()

        document = next(item for item in manifest["documents"] if item["path"] == "AI/Agent-Core.md")
        self.assertEqual(document["knowledgeId"], "agent-core")
        self.assertEqual(document["aliases"], ["Agent systems"])
        self.assertEqual(document["conceptType"], "protocol")
        self.assertEqual(document["status"], "planned")
        self.assertEqual(document["sources"], ["https://example.org/spec"])
        self.assertTrue(any(link["path"] == "AI/Agent-Core.md" for link in
                            next(item for item in manifest["documents"] if item["path"] == "AI/index.md")["links"]))
        search_document = next(item for item in search_index["documents"] if item["path"] == "AI/Agent-Core.md")
        self.assertEqual(search_document["knowledgeId"], "agent-core")
        self.assertEqual(broken_links, [])

    def test_extracts_markdown_quiz_questions_and_explanations(self):
        self.write_note(
            "Physics/Mechanics.md",
            "# Mechanics\n\n:::quiz\nQ: What is the SI unit of force?\n"
            "Options: Joule | Newton | Watt\nAnswer: Newton\n"
            "Explanation: Force is measured in newtons.\n:::\n",
        )

        manifest, search_index, _ = discovery.build_index()

        document = next(item for item in manifest["documents"] if item["path"] == "Physics/Mechanics.md")
        self.assertEqual(document["quizzes"][0]["question"], "What is the SI unit of force?")
        self.assertEqual(document["quizzes"][0]["options"], ["Joule", "Newton", "Watt"])
        self.assertEqual(document["quizzes"][0]["answer"], "Newton")
        search_document = next(item for item in search_index["documents"] if item["path"] == "Physics/Mechanics.md")
        self.assertEqual(search_document["quizzes"], document["quizzes"])


if __name__ == "__main__":
    unittest.main()
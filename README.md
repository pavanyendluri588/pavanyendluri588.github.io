# AETHER LEARNING

The independent learning application is published at `/Learning/` by the existing GitHub Pages workflow. The portfolio homepage remains unchanged.

## Add knowledge

- Add a `.md` file anywhere under `Learning/`, or create a folder and put an `index.md` in it.
- Put images, PDFs, and other attachments under `Learning/artifacts/`; link to them from Markdown with a relative link. The artifacts folder is excluded from page discovery.
- Optional YAML frontmatter supports `id`, `title`, `aliases`, `description`, `tags`, `difficulty`, `status`, `concept_type`, `estimated_time`, `prerequisites`, `related`, and `sources`.
- Link notes with ordinary relative Markdown links or `[[wikilinks]]`. Existing local links are checked during deployment.
- Add an active-recall item with a `:::flashcard` block containing `Q:` and `A:` lines. Review grades schedule spaced repetitions.

You never edit a page registry or search index. GitHub Actions scans the Markdown tree and generates ignored indexes in the deployment artifact. Markdown remains the source of truth; generated indexes are not maintained manually.

Application source lives in `learning-app/`, outside the knowledge folder. The workflow assembles its HTML and assets beside the Markdown files only in the Pages artifact, so the repository's `Learning/` folder stays for Markdown and attachments.

Do not open the source `Learning/` folder directly as a local website or `file://` URL: it intentionally has no app entry point. Visit `https://pavanyendluri588.github.io/Learning/` after the Pages workflow deploys, or use the local preview URL while the static preview is running.

The browser loads a note only when opened and loads the search index only when search is first used. Bookmarks, reading history, completion, goals, and review schedules are stored in browser-local storage and do not sync between devices. The Library health view can export or import this data.

## Local checks

```powershell
python scripts/build_learning_manifest.py --source-dir Learning --output-dir _site/Learning --strict-links
python -m unittest tests.test_learning_discovery
node --check learning-app/assets/js/aether.js
```

## Obsidian Vault

`Learning/` is also registered locally as an Obsidian vault. Its native plugin foundation is in `Learning/.obsidian/plugins/aether-learning/`; unlike the Pages app, it runs inside Obsidian and uses the Vault and Metadata Cache APIs. It builds an in-memory index from Markdown and refreshes it as notes change. It does not write to or reorganize notes. The plugin's required `manifest.json` describes the Obsidian plugin itself; it is not a content registry or note index.

The local Obsidian settings enable Aether Learning. Since Obsidian was already open while the plugin files were installed, reload Obsidian to load it, then use the command palette entries **Open Learning OS dashboard**, **Search learning notes**, and **Refresh learning index**. The GitHub Pages workflow excludes `.obsidian/` from the public site artifact.
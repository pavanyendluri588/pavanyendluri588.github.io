import argparse
import ast
import json
import re
import subprocess
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit

LEARNING_DIR = Path("Learning")
IGNORED_DIRECTORIES = {
    ".git",
    "assets",
    "artifacts",
    "generated",
    "node_modules",
    "vendor",
    "__pycache__",
}
MARKDOWN_LINK = re.compile(r"(?<!!)\[([^\]]+)\]\((<[^>]+>|[^)]+)\)")
WIKILINK = re.compile(r"\[\[([^\]]+)\]\]")
HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$", re.MULTILINE)
FLASHCARD = re.compile(
    r"^:::flashcard\s*\n(?:Q|Question):\s*(.*?)\s*\n(?:A|Answer):\s*([\s\S]*?)\n:::\s*$",
    re.MULTILINE,
)
QUIZ_BLOCK = re.compile(
    r"^:::quiz\s*\nQ:\s*(.*?)\s*\nOptions:\s*(.*?)\s*\nAnswer:\s*(.*?)\s*\nExplanation:\s*([\s\S]*?)\n:::\s*$",
    re.MULTILINE,
)


def load_frontmatter(text: str) -> tuple[dict, str]:
    if not text.startswith("---\n"):
        return {}, text
    metadata_text, separator, remainder = text[4:].partition("\n---")
    if not separator:
        return {}, text
    body = remainder.partition("\n")[2]
    metadata = {}
    active_key = None
    block_key = None
    block_lines = []

    def scalar(value: str):
        value = value.strip()
        if not value:
            return ""
        if value[0] in "'\"[{":
            try:
                return ast.literal_eval(value)
            except (SyntaxError, ValueError):
                if value.startswith("[") and value.endswith("]"):
                    return [scalar(part) for part in value[1:-1].split(",") if part.strip()]
        if value.casefold() in {"true", "false"}:
            return value.casefold() == "true"
        if value.casefold() in {"null", "none", "~"}:
            return None
        try:
            return int(value)
        except ValueError:
            return value

    for line in metadata_text.splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if line[:1].isspace() and active_key:
            item = line.strip()
            if item.startswith("- "):
                if not isinstance(metadata[active_key], list):
                    metadata[active_key] = []
                metadata[active_key].append(scalar(item[2:]))
            elif block_key == active_key:
                block_lines.append(item)
            continue
        match = re.match(r"^([A-Za-z0-9_-]+):(?:\s*(.*))?$", line)
        if not match:
            continue
        active_key, value = match.groups()
        block_key = active_key if value in {"|", ">"} else None
        if block_key:
            metadata[active_key] = ""
            block_lines = []
        elif value:
            metadata[active_key] = scalar(value)
        else:
            metadata[active_key] = None
    if block_key:
        separator = " " if metadata_text.splitlines()[-1].endswith(">") else "\n"
        metadata[block_key] = separator.join(block_lines)
    return metadata, body


def slugify(value: str) -> str:
    slug = re.sub(r"[^\w\- ]", "", value.casefold(), flags=re.UNICODE)
    return re.sub(r"[\s\-]+", "-", slug).strip("-")


def plain_text(markdown: str) -> str:
    markdown = re.sub(r"```.*?```|~~~.*?~~~", " ", markdown, flags=re.DOTALL)
    markdown = re.sub(r"`([^`]+)`", r"\1", markdown)
    markdown = re.sub(r"!?\[([^\]]+)\]\([^)]+\)", r"\1", markdown)
    markdown = re.sub(r"\[\[([^]|#]+)(?:#[^]|]+)?(?:\|([^]]+))?\]\]", r"\2 \1", markdown)
    markdown = re.sub(r"<[^>]+>", " ", markdown)
    markdown = re.sub(r"^\s{0,3}(?:#{1,6}|>|[-*+]\s|\d+\.\s)", "", markdown, flags=re.MULTILINE)
    markdown = re.sub(r"[*_~]", "", markdown)
    return re.sub(r"\s+", " ", markdown).strip()


def normalize_targets(value) -> list[str]:
    if isinstance(value, str):
        return [value]
    if isinstance(value, list):
        return [str(item) for item in value]
    return []


def discover_markdown() -> list[Path]:
    return sorted(
        path for path in LEARNING_DIR.rglob("*.md")
        if not any(part.startswith(".") or part in IGNORED_DIRECTORIES
                   for part in path.relative_to(LEARNING_DIR).parts[:-1])
    )


def discover_directories() -> list[str]:
    directories = set()
    for path in LEARNING_DIR.rglob("*"):
        if not path.is_dir():
            continue
        relative = path.relative_to(LEARNING_DIR)
        if any(part.startswith(".") or part in IGNORED_DIRECTORIES for part in relative.parts):
            continue
        directories.add(relative.as_posix())
    return sorted(directories, key=str.casefold)


def parse_document(path: Path) -> dict:
    source = path.read_text(encoding="utf-8-sig")
    metadata, body = load_frontmatter(source)
    relative_path = path.relative_to(LEARNING_DIR).as_posix()
    headings = [
        {"level": len(match.group(1)), "text": match.group(2), "slug": slugify(match.group(2))}
        for match in HEADING.finditer(body)
    ]
    first_heading = next((heading["text"] for heading in headings if heading["level"] == 1), "")
    fallback = PurePosixPath(relative_path).stem.replace("-", " ")
    if fallback.casefold() == "index":
        fallback = PurePosixPath(relative_path).parent.name.replace("-", " ") or "Learning Library"
    title = str(metadata.get("title") or first_heading or fallback)
    if relative_path == "index.md" and "title" not in metadata:
        title = first_heading or "Learning Library"
    description = str(metadata.get("description") or "")
    if not description:
        paragraphs = [line.strip() for line in body.splitlines() if line.strip() and not line.startswith("#")]
        description = plain_text(paragraphs[0])[:320] if paragraphs else ""
    flashcards = [
        {"id": f"{relative_path}#{slugify(question)}", "question": question.strip(),
         "answer": plain_text(answer)}
        for question, answer in FLASHCARD.findall(body)
    ]
    quizzes = [
        {"id": f"{relative_path}#quiz-{slugify(question)}", "question": question.strip(),
         "options": [option.strip() for option in options.split("|") if option.strip()],
         "answer": answer.strip(), "explanation": plain_text(explanation)}
        for question, options, answer, explanation in QUIZ_BLOCK.findall(body)
    ]
    word_count = len(plain_text(body).split())

    links = []
    for label, raw_target in MARKDOWN_LINK.findall(body):
        target = raw_target.strip().strip("<>").split()[0]
        parts = urlsplit(target)
        if parts.scheme or parts.netloc or not parts.path:
            continue
        links.append({"target": unquote(parts.path), "fragment": unquote(parts.fragment),
                      "label": plain_text(label), "type": "markdown"})
    wiki_links = []
    for raw_target in WIKILINK.findall(body):
        target, separator, label = raw_target.partition("|")
        destination, fragment_separator, fragment = target.partition("#")
        wiki_links.append({"target": destination.strip(), "fragment": fragment.strip() if fragment_separator else "",
                           "label": label.strip() if separator else destination.strip(), "type": "wiki"})
    return {
        "path": relative_path,
        "title": title,
        "description": description,
        "knowledgeId": str(metadata.get("id") or ""),
        "aliases": normalize_targets(metadata.get("aliases")),
        "headings": headings,
        "tags": normalize_targets(metadata.get("tags")),
        "difficulty": str(metadata.get("difficulty") or ""),
        "status": str(metadata.get("status") or "ready"),
        "conceptType": str(metadata.get("concept_type") or ""),
        "sources": normalize_targets(metadata.get("sources")),
        "estimatedTime": metadata.get("estimated_time"),
        "wordCount": word_count,
        "flashcards": flashcards,
        "quizzes": quizzes,
        "prerequisites": normalize_targets(metadata.get("prerequisites")),
        "related": normalize_targets(metadata.get("related")),
        "links": links + wiki_links,
        "searchText": plain_text(body),
        "body": body,
    }


def resolve_target(source_path: str, raw_target: str, documents: dict, by_title: dict) -> str | None:
    target = raw_target.strip()
    if not target:
        return None
    normalized = PurePosixPath(target.replace("\\", "/"))
    if target.startswith("/"):
        candidate = PurePosixPath(unquote(target.lstrip("/")))
    else:
        candidate = PurePosixPath(source_path).parent / unquote(str(normalized))
    candidate = PurePosixPath(re.sub(r"/{2,}", "/", str(candidate)))
    stack = []
    for part in candidate.parts:
        if part == "..":
            if stack:
                stack.pop()
        elif part not in {"", "."}:
            stack.append(part)
    candidate = PurePosixPath(*stack)
    candidate_text = candidate.as_posix()
    if candidate_text in documents:
        return candidate_text
    if candidate.suffix == "":
        for alternative in (f"{candidate_text}.md", f"{candidate_text}/index.md"):
            if alternative in documents:
                return alternative
    return by_title.get(target.casefold())


def asset_exists(source_path: str, raw_target: str) -> bool:
    target = unquote(urlsplit(raw_target).path)
    source_directory = PurePosixPath(source_path).parent
    relative = PurePosixPath(target.lstrip("/")) if target.startswith("/") else source_directory / target
    candidate = (LEARNING_DIR / Path(*relative.parts)).resolve()
    root = LEARNING_DIR.resolve()
    return candidate.is_relative_to(root) and candidate.is_file()


def repository_history() -> tuple[list[dict], dict[str, str]]:
    result = subprocess.run(
        ["git", "log", "-100", "--format=__AETHER__%x09%h%x09%cI%x09%s", "--name-only", "--", LEARNING_DIR.as_posix()],
        capture_output=True, text=True, check=False,
    )
    history = []
    modified = {}
    current_date = ""
    prefix = f"{LEARNING_DIR.as_posix().rstrip('/')}/"
    if result.returncode != 0:
        return history, modified
    for line in result.stdout.splitlines():
        if line.startswith("__AETHER__\t"):
            fields = line.split("\t", 3)
            if len(fields) == 4:
                _, commit, current_date, summary = fields
                history.append({"commit": commit, "date": current_date, "summary": summary})
        elif line.strip():
            file_path = line.replace("\\", "/")
            if file_path.startswith(prefix):
                modified.setdefault(file_path[len(prefix):], current_date)
    return history[:30], modified


def build_index() -> tuple[dict, dict, list[str]]:
    parsed = [parse_document(path) for path in discover_markdown()]
    documents = {document["path"]: document for document in parsed}
    history, modified_dates = repository_history()
    for document in parsed:
        fallback_date = datetime.fromtimestamp(
            (LEARNING_DIR / document["path"]).stat().st_mtime, timezone.utc).isoformat()
        document["modifiedAt"] = modified_dates.get(document["path"], fallback_date)
    by_title = {}
    for document in parsed:
        by_title[document["title"].casefold()] = document["path"]
        by_title[PurePosixPath(document["path"]).stem.replace("-", " ").casefold()] = document["path"]
        for alias in document["aliases"]:
            by_title[alias.casefold()] = document["path"]
        if document["knowledgeId"]:
            by_title[document["knowledgeId"].casefold()] = document["path"]
            by_title[f"id:{document['knowledgeId']}".casefold()] = document["path"]

    incoming = defaultdict(list)
    broken_links = []
    search_documents = []
    for document in parsed:
        resolved_links = []
        for link in document["links"]:
            target_path = resolve_target(document["path"], link["target"], documents, by_title)
            if not target_path:
                if link["type"] == "markdown" and asset_exists(document["path"], link["target"]):
                    continue
                broken_links.append({"source": document["path"], "target": link["target"], "label": link["label"]})
                continue
            relationship = {**link, "path": target_path}
            resolved_links.append(relationship)
            incoming[target_path].append({"path": document["path"], "type": link["type"], "label": link["label"]})

        for relationship_type in ("related", "prerequisites"):
            resolved = []
            for target in document[relationship_type]:
                target_path = resolve_target(document["path"], target, documents, by_title)
                if target_path:
                    resolved.append({"path": target_path, "type": relationship_type})
                    incoming[target_path].append({"path": document["path"], "type": relationship_type,
                                                  "label": document["title"]})
                else:
                    broken_links.append({"source": document["path"], "target": target,
                                         "label": relationship_type})
            document[relationship_type] = resolved
        document["links"] = resolved_links
        document["backlinks"] = incoming[document["path"]]
        search_documents.append({
            "path": document["path"],
            "title": document["title"],
            "text": document.pop("searchText"),
            "headings": [heading["text"] for heading in document["headings"]],
            "tags": document["tags"],
            "difficulty": document["difficulty"],
            "status": document["status"],
            "conceptType": document["conceptType"],
            "knowledgeId": document["knowledgeId"],
            "aliases": document["aliases"],
            "sources": document["sources"],
            "modifiedAt": document["modifiedAt"],
            "flashcards": document["flashcards"],
            "quizzes": document["quizzes"],
        })
        document.pop("body")

    for document in parsed:
        document["backlinks"] = incoming[document["path"]]
    orphan_paths = [
        path for path, document in documents.items()
        if path != "index.md" and not incoming[path]
    ]

    directories = {
        path: {"path": path, "title": PurePosixPath(path).name.replace("-", " "),
               "index": None, "documents": 0}
        for path in discover_directories()
    }
    for path in documents:
        parent = PurePosixPath(path).parent
        while parent.as_posix() != ".":
            directory = parent.as_posix()
            directories.setdefault(directory, {"path": directory, "title": parent.name.replace("-", " "),
                                               "index": None, "documents": 0})
            directories[directory]["documents"] += 1
            parent = parent.parent
        if PurePosixPath(path).name.casefold() == "index.md":
            directory = PurePosixPath(path).parent.as_posix()
            if directory != "." and directory in directories:
                directories[directory]["index"] = path

    duplicate_titles = defaultdict(list)
    duplicate_ids = defaultdict(list)
    for document in parsed:
        duplicate_titles[document["title"].casefold()].append(document["path"])
        if document["knowledgeId"]:
            duplicate_ids[document["knowledgeId"].casefold()].append(document["path"])
    duplicates = [{"title": title, "paths": paths} for title, paths in duplicate_titles.items() if len(paths) > 1]
    duplicate_knowledge_ids = [{"id": knowledge_id, "paths": paths}
                               for knowledge_id, paths in duplicate_ids.items() if len(paths) > 1]
    missing_metadata = [document["path"] for document in parsed if not document["tags"]]
    stale_cutoff = datetime.now(timezone.utc) - timedelta(days=548)
    stale_documents = []
    for document in parsed:
        try:
            modified_at = datetime.fromisoformat(document["modifiedAt"].replace("Z", "+00:00"))
            if modified_at < stale_cutoff:
                stale_documents.append(document["path"])
        except ValueError:
            continue
    weakly_connected = []
    for document in parsed:
        outgoing = len(document["links"]) + len(document["related"]) + len(document["prerequisites"])
        if outgoing + len(incoming[document["path"]]) < 2:
            weakly_connected.append(document["path"])
    diagnostics = {
        "brokenLinks": broken_links,
        "orphanDocuments": orphan_paths,
        "duplicateTitles": duplicates,
        "duplicateKnowledgeIds": duplicate_knowledge_ids,
        "missingMetadata": missing_metadata,
        "staleDocuments": stale_documents,
        "weaklyConnected": weakly_connected,
        "documentCount": len(parsed),
        "directoryCount": len(directories),
    }
    manifest = {
        "documents": list(documents.values()),
        "directories": sorted(directories.values(), key=lambda item: item["path"].casefold()),
        "diagnostics": diagnostics,
        "history": history,
    }
    return manifest, {"documents": search_documents}, broken_links


def main() -> int:
    global LEARNING_DIR
    parser = argparse.ArgumentParser(description="Discover and validate Learning Markdown content.")
    parser.add_argument("--strict-links", action="store_true", help="Fail when internal links are broken.")
    parser.add_argument("--source-dir", type=Path, default=LEARNING_DIR,
                        help="Markdown source tree (defaults to Learning).")
    parser.add_argument("--output-dir", type=Path,
                        help="Generated index destination (defaults to the source directory).")
    args = parser.parse_args()
    LEARNING_DIR = args.source_dir
    output_directory = args.output_dir or LEARNING_DIR
    LEARNING_DIR.mkdir(parents=True, exist_ok=True)
    output_directory.mkdir(parents=True, exist_ok=True)
    manifest, search_index, broken_links = build_index()
    (output_directory / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (output_directory / "search-index.json").write_text(
        json.dumps(search_index, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Indexed {manifest['diagnostics']['documentCount']} Markdown documents across "
          f"{manifest['diagnostics']['directoryCount']} directories.")
    print(f"Found {len(broken_links)} broken internal links and "
          f"{len(manifest['diagnostics']['orphanDocuments'])} orphan documents.")
    if args.strict_links and broken_links:
        for link in broken_links:
            print(f"{link['source']}: unresolved {link['target']!r}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

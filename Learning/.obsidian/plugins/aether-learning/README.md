# Aether Learning for Obsidian

This is a local-first Obsidian plugin foundation for the Learning vault. It reads Markdown files and Obsidian's metadata cache directly; it does not create or maintain a note manifest and never rewrites notes.

## Commands

- Open Learning OS dashboard
- Search learning notes
- Refresh learning index

The index is in memory and rebuilt from the vault on startup and after file, metadata, rename, or delete events. The GitHub Pages workflow excludes `.obsidian/` from its public artifact.

To activate the local plugin, open Obsidian Settings → Community plugins and enable **Aether Learning**, then run **Open Learning OS dashboard** from the command palette. Reload Obsidian first if the plugin list was already open while the plugin files were added.

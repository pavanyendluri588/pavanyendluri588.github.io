const { Plugin, ItemView, FuzzySuggestModal, getAllTags } = require('obsidian');

const VIEW_TYPE = 'aether-learning-dashboard';

function asList(value) {
  if (Array.isArray(value)) return value.map(String);
  return value == null || value === '' ? [] : [String(value)];
}

class NoteSearchModal extends FuzzySuggestModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.setPlaceholder('Search notes, tags, aliases, and paths...');
  }

  getItems() {
    return [...this.plugin.notes.values()];
  }

  getItemText(note) {
    return `${note.title} ${note.path} ${note.tags.join(' ')} ${note.aliases.join(' ')} ${note.searchText}`;
  }

  onChooseItem(note) {
    this.app.workspace.getLeaf('tab').openFile(note.file);
  }
}

class LearningDashboardView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType() {
    return VIEW_TYPE;
  }

  getDisplayText() {
    return 'Learning OS';
  }

  getIcon() {
    return 'graduation-cap';
  }

  async onOpen() {
    this.render();
  }

  async onClose() {}

  addMetric(parent, label, value, detail) {
    const metric = parent.createDiv({ cls: 'aether-metric' });
    metric.createDiv({ cls: 'aether-metric-label', text: label });
    metric.createDiv({ cls: 'aether-metric-value', text: String(value) });
    if (detail) metric.createDiv({ cls: 'aether-metric-detail', text: detail });
  }

  openNote(note) {
    if (note?.file) this.app.workspace.getLeaf('tab').openFile(note.file);
  }

  render() {
    const root = this.contentEl;
    root.empty();
    root.addClass('aether-learning-view');

    const header = root.createDiv({ cls: 'aether-header' });
    header.createDiv({ cls: 'aether-eyebrow', text: 'PERSONAL LEARNING SYSTEM' });
    header.createEl('h1', { text: 'Your knowledge, in motion.' });
    header.createEl('p', { text: 'A live view of the Markdown in this vault. Notes remain the source of truth.' });

    const notes = [...this.plugin.notes.values()];
    const subjects = new Map();
    for (const note of notes) {
      if (note.path.toLocaleLowerCase() === 'index.md') continue;
      const subject = note.path.split('/')[0] || 'Unfiled';
      if (!subjects.has(subject)) subjects.set(subject, []);
      subjects.get(subject).push(note);
    }
    const links = notes.reduce((count, note) => count + note.links.length, 0);
    const missingTags = notes.filter(note => note.tags.length === 0).length;
    const metrics = root.createDiv({ cls: 'aether-metrics' });
    this.addMetric(metrics, 'NOTES', notes.length, 'Markdown files');
    this.addMetric(metrics, 'SUBJECTS', subjects.size, 'Discovered from folders');
    this.addMetric(metrics, 'LINKS', links, 'Resolved wikilinks');
    this.addMetric(metrics, 'UNTAGGED', missingTags, 'Metadata is optional');

    const columns = root.createDiv({ cls: 'aether-columns' });
    const subjectSection = columns.createDiv({ cls: 'aether-section' });
    subjectSection.createEl('h2', { text: 'Subjects' });
    const subjectList = subjectSection.createDiv({ cls: 'aether-subject-list' });
    for (const [subject, subjectNotes] of [...subjects].sort(([a], [b]) => a.localeCompare(b))) {
      const index = subjectNotes.find(note => note.path.toLocaleLowerCase() === `${subject.toLocaleLowerCase()}/index.md`);
      const target = index || subjectNotes[0];
      const row = subjectList.createDiv({ cls: 'aether-subject-row', attr: { tabindex: '0', role: 'button' } });
      const copy = row.createDiv();
      copy.createDiv({ cls: 'aether-subject-name', text: subject });
      copy.createDiv({ cls: 'aether-subject-meta', text: `${subjectNotes.length} notes` });
      row.createDiv({ cls: 'aether-subject-count', text: String(subjectNotes.length) });
      row.addEventListener('click', () => this.openNote(target));
      row.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); this.openNote(target); }
      });
    }

    const right = columns.createDiv();
    const active = notes.filter(note => note.status === 'reading');
    const activeSection = right.createDiv({ cls: 'aether-section' });
    activeSection.createEl('h2', { text: 'In progress' });
    if (active.length) {
      for (const note of active.slice(0, 6)) this.addNoteRow(activeSection, note, note.status);
    } else {
      activeSection.createDiv({ cls: 'aether-empty', text: 'Mark a note status as reading in its Properties to track active topics.' });
    }

    const recentlyChanged = [...notes].sort((a, b) => b.mtime - a.mtime).slice(0, 6);
    const recentSection = right.createDiv({ cls: 'aether-section' });
    recentSection.createEl('h2', { text: 'Recently changed' });
    for (const note of recentlyChanged) this.addNoteRow(recentSection, note, new Date(note.mtime).toLocaleDateString());

    const gaps = notes.filter(note => note.brokenLinks.length > 0);
    const healthSection = root.createDiv({ cls: 'aether-health' });
    healthSection.createEl('h2', { text: 'Knowledge quality' });
    healthSection.createDiv({ text: `${gaps.length} notes contain unresolved internal links · ${missingTags} notes have no tags` });
    const refresh = healthSection.createEl('button', { text: 'Refresh vault index' });
    refresh.addEventListener('click', async () => {
      await this.plugin.refreshIndex();
      this.render();
    });
  }

  addNoteRow(parent, note, detail) {
    const row = parent.createDiv({ cls: 'aether-note-row', attr: { tabindex: '0', role: 'button' } });
    const title = row.createDiv({ cls: 'aether-note-title', text: note.title });
    title.setAttribute('title', note.path);
    row.createDiv({ cls: 'aether-note-detail', text: detail || note.path });
    row.addEventListener('click', () => this.openNote(note));
    row.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); this.openNote(note); }
    });
  }
}

module.exports = class AetherLearningPlugin extends Plugin {
  async onload() {
    this.notes = new Map();
    this.indexTimer = null;
    this.registerView(VIEW_TYPE, leaf => new LearningDashboardView(leaf, this));
    this.addRibbonIcon('graduation-cap', 'Open Learning OS', () => this.openDashboard());
    this.addCommand({ id: 'open-learning-dashboard', name: 'Open Learning OS dashboard', callback: () => this.openDashboard() });
    this.addCommand({ id: 'search-learning-notes', name: 'Search learning notes', callback: () => new NoteSearchModal(this.app, this).open() });
    this.addCommand({ id: 'refresh-learning-index', name: 'Refresh learning index', callback: () => this.refreshIndex() });

    this.registerEvent(this.app.vault.on('create', file => this.queueRefresh()));
    this.registerEvent(this.app.vault.on('modify', file => this.queueRefresh()));
    this.registerEvent(this.app.vault.on('delete', file => this.queueRefresh()));
    this.registerEvent(this.app.vault.on('rename', (file, oldPath) => this.queueRefresh()));
    this.registerEvent(this.app.metadataCache.on('changed', file => this.queueRefresh()));
    this.register(() => window.clearTimeout(this.indexTimer));

    await this.refreshIndex();
  }

  onunload() {
    this.app.workspace.detachLeavesOfType(VIEW_TYPE);
  }

  queueRefresh() {
    window.clearTimeout(this.indexTimer);
    this.indexTimer = window.setTimeout(() => this.refreshIndex(), 300);
  }

  async refreshIndex() {
    const files = this.app.vault.getMarkdownFiles();
    const next = new Map();
    const paths = new Set(files.map(file => file.path));

    for (const file of files) {
      const cache = this.app.metadataCache.getFileCache(file);
      const content = await this.app.vault.cachedRead(file);
      const heading = content.match(/^#[ \t]+(.+)$/m)?.[1]?.trim();
      const frontmatter = cache?.frontmatter || {};
      const links = (cache?.links || []).map(link => ({
        target: link.link,
        resolved: this.app.metadataCache.getFirstLinkpathDest(link.link, file.path)?.path || '',
      }));
      next.set(file.path, {
        file,
        path: file.path,
        title: String(frontmatter.title || heading || file.basename),
        description: String(frontmatter.description || ''),
        tags: getAllTags(cache) || [],
        aliases: asList(frontmatter.aliases),
        status: String(frontmatter.status || ''),
        conceptType: String(frontmatter.concept_type || ''),
        mtime: file.stat.mtime,
        links,
        brokenLinks: links.filter(link => !link.resolved).map(link => link.target),
        searchText: content,
      });
    }

    const incoming = new Map([...paths].map(path => [path, 0]));
    for (const note of next.values()) {
      for (const link of note.links) if (link.resolved) incoming.set(link.resolved, (incoming.get(link.resolved) || 0) + 1);
    }
    for (const note of next.values()) note.incoming = incoming.get(note.path) || 0;
    this.notes = next;
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof LearningDashboardView) leaf.view.render();
    }
  }

  async openDashboard() {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE);
    const leaf = existing[0] || this.app.workspace.getLeaf('tab');
    await leaf.setViewState({ type: VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
  }
};

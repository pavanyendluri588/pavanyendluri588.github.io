const learningBase = new URL('./', window.location.href);
const article = document.querySelector('#article');
const tree = document.querySelector('#tree');
const toc = document.querySelector('#toc');
const tocPanel = document.querySelector('.toc-panel');
const searchInput = document.querySelector('#search-input');
const searchResults = document.querySelector('#search-results');
const documentsByPath = new Map();
const markdownCache = new Map();
let manifest = null;
let documents = [];
let directories = [];
let userData = loadUserData();
let searchIndexPromise;
let activePath = 'index.md';
let activeFragment = '';
let activeView = 'dashboard';
let renderToken = 0;
let graphInstance;
let graphMode = 'global';

function loadUserData() {
  try { return JSON.parse(localStorage.getItem('aether-learning-data') || '{}'); }
  catch { return {}; }
}
function saveUserData() {
  try { localStorage.setItem('aether-learning-data', JSON.stringify(userData)); }
  catch { toast('Browser storage is unavailable. This change may not persist.'); }
}
function initializeUserData() {
  userData.recent ||= [];
  userData.bookmarks ||= [];
  userData.completed ||= {};
  userData.reviews ||= {};
  userData.reviewHistory ||= [];
  userData.quizHistory ||= [];
  userData.activity ||= [];
  userData.inbox ||= [];
  userData.notes ||= {};
  userData.visits ||= [];
  userData.minutes ||= {};
  userData.goalMinutes ||= 20;
}
function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function titleCase(value) {
  return value.replace(/\.md$/i, '').replace(/[-_]/g, ' ').replace(/\b[a-z]/g, letter => letter.toUpperCase());
}
function routeFor(path, fragment = '') {
  const route = `#/${path.split('/').map(encodeURIComponent).join('/')}`;
  return fragment ? `${route}#${encodeURIComponent(fragment)}` : route;
}
function parseRoute() {
  if (!location.hash.startsWith('#/')) return { path: 'index.md', fragment: '' };
  const [encodedPath, encodedFragment = ''] = location.hash.slice(2).split('#', 2);
  const path = encodedPath.split('/').map(decodeURIComponent).join('/');
  return { path: documentsByPath.has(path) ? path : 'index.md', fragment: decodeURIComponent(encodedFragment) };
}
function recordVisit(path) {
  userData.recent = [{ path, at: new Date().toISOString() }, ...userData.recent.filter(item => item.path !== path)].slice(0, 30);
  const today = dayKey();
  if (!userData.visits.includes(today)) userData.visits.push(today);
  userData.visits = userData.visits.slice(-400);
  logActivity('read', path);
  saveUserData();
}
function logActivity(kind, path, detail = '') {
  const document = documentsByPath.get(path);
  userData.activity.unshift({ kind, path, title: document?.title || path, detail, at: new Date().toISOString() });
  userData.activity = userData.activity.slice(0, 300);
}
function streakLength() {
  const days = new Set(userData.visits);
  const cursor = new Date();
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (days.has(dayKey(cursor))) { count += 1; cursor.setDate(cursor.getDate() - 1); }
  return count;
}
function directoryIndex(path) { return documentsByPath.has(`${path}/index.md`) ? `${path}/index.md` : null; }
function firstDocument(path) { return documents.find(item => item.path.startsWith(`${path}/`))?.path || null; }

function createNavigationTree() {
  const root = { folders: new Map(), files: [] };
  for (const directory of directories) {
    let node = root;
    for (const part of directory.path.split('/')) {
      if (!node.folders.has(part)) node.folders.set(part, { folders: new Map(), files: [] });
      node = node.folders.get(part);
    }
  }
  for (const item of documents) {
    let node = root;
    for (const part of item.path.split('/').slice(0, -1)) node = node.folders.get(part);
    node.files.push(item);
  }
  function render(node, prefix = '') {
    const fragment = document.createDocumentFragment();
    for (const [name, folderNode] of [...node.folders].sort(([a], [b]) => a.localeCompare(b))) {
      const path = prefix ? `${prefix}/${name}` : name;
      const folder = el('details', 'tree-folder');
      folder.open = activePath.startsWith(`${path}/`);
      folder.append(el('summary', '', titleCase(name)));
      const items = el('div', 'tree-items');
      const indexPath = directoryIndex(path);
      if (indexPath) items.append(treeLink(documentsByPath.get(indexPath), true));
      for (const item of folderNode.files.filter(file => file.path !== indexPath).sort((a, b) => a.title.localeCompare(b.title))) {
        items.append(treeLink(item));
      }
      if (!indexPath && !folderNode.files.length && !folderNode.folders.size) items.append(el('span', 'tree-empty', 'No notes yet'));
      items.append(render(folderNode, path));
      folder.append(items);
      fragment.append(folder);
    }
    return fragment;
  }
  tree.replaceChildren();
  const home = documentsByPath.get('index.md');
  if (home) {
    const link = treeLink(home, true);
    link.classList.add('root-link');
    tree.append(link);
  }
  tree.append(render(root));
}
function treeLink(item, isIndex = false) {
  const link = el('a', 'tree-link');
  link.href = routeFor(item.path);
  link.dataset.path = item.path;
  link.textContent = item.path === 'index.md' && isIndex ? 'Library home' : item.title;
  if (item.path === activePath) link.classList.add('active');
  return link;
}
function updateTreeSelection() {
  tree.querySelectorAll('.tree-link').forEach(link => link.classList.toggle('active', link.dataset.path === activePath));
  tree.querySelectorAll('.tree-folder').forEach(folder => { if (folder.querySelector('.tree-link.active')) folder.open = true; });
}
function setView(view) {
  activeView = view;
  document.querySelectorAll('.app-nav-link, .activity-rail button[data-view]').forEach(button => button.classList.toggle('active', button.dataset.view === view));
  tocPanel.classList.toggle('graph-inspector', view === 'graph');
  tocPanel.hidden = view !== 'reader' && view !== 'graph';
  if (view === 'dashboard') renderDashboard();
  if (view === 'graph') renderGraph();
  if (view === 'quiz') renderQuiz();
  if (view === 'review') renderReview();
  if (view === 'insights') renderInsights();
  if (view === 'inbox') renderInbox();
  if (view === 'journal') renderJournal();
}
function addStat(parent, label, value, suffix = '') {
  const block = el('div', 'stat-block');
  block.append(el('div', 'stat-label', label));
  const number = el('div', 'stat-value', String(value));
  if (suffix) number.append(el('small', '', suffix));
  block.append(number); parent.append(block);
}
function sectionHeading(parent, title, caption = '') {
  const row = el('div', 'section-headline');
  row.append(el('h2', '', title));
  if (caption) row.append(el('span', '', caption));
  parent.append(row);
}
function addEntryList(parent, items, emptyText, withDate = false) {
  const list = el('div', 'entry-list');
  if (!items.length) list.append(el('div', 'empty-copy', emptyText));
  for (const item of items) {
    const link = el('a', 'entry-row'); link.href = routeFor(item.path);
    link.append(el('span', '', item.title));
    const secondary = withDate && item.at ? new Date(item.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : item.path.split('/').slice(0, -1).join(' / ') || 'LIBRARY';
    link.append(el('small', '', secondary)); list.append(link);
  }
  parent.append(list);
}
function topLevelDirectories() {
  return directories.filter(directory => !directory.path.includes('/')).sort((a, b) => a.title.localeCompare(b.title));
}
function renderDashboard() {
  activeView = 'dashboard'; tocPanel.hidden = true; article.className = 'article dashboard-host'; article.replaceChildren();
  document.title = 'AETHER LEARNING';
  const dashboard = el('section', 'dashboard');
  const head = el('header', 'dash-head');
  const title = el('div');
  title.append(el('div', 'dash-kicker', 'AETHER LEARNING / PERSONAL KNOWLEDGE SYSTEM'));
  title.append(el('h1', '', 'Your ideas, in orbit.'));
  title.append(el('p', '', `${documents.length} Markdown notes discovered across ${directories.length} directories. Your files shape this space; your learning activity stays in this browser.`));
  const clock = el('div', 'dash-clock');
  clock.append(el('strong', '', new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })));
  clock.append(el('span', '', `${streakLength()} DAY LEARNING STREAK`));
  head.append(title, clock); dashboard.append(head);
  const stats = el('div', 'stat-grid');
  const completed = Object.keys(userData.completed).filter(path => documentsByPath.has(path)).length;
  addStat(stats, 'Knowledge files', documents.length, 'NOTES');
  addStat(stats, 'Subjects', topLevelDirectories().length, 'AREAS');
  addStat(stats, 'Topics completed', completed, `/${documents.length}`);
  addStat(stats, 'Reviews due', dueCards().length, 'CARDS');
  dashboard.append(stats);
  const columns = el('div', 'dash-grid'); const left = el('div'); const right = el('div');
  const subjects = el('section', 'dash-section'); sectionHeading(subjects, 'Explore subjects', 'DISCOVERED DIRECTORIES');
  const subjectList = el('div', 'subject-list');
  for (const directory of topLevelDirectories()) {
    const path = directoryIndex(directory.path) || firstDocument(directory.path);
    if (!path) continue;
    const subjectDocs = documents.filter(item => item.path.startsWith(`${directory.path}/`));
    const count = subjectDocs.length;
    const row = el('a', 'subject-row'); row.href = routeFor(path);
    const symbol = el('span', 'subject-symbol', directory.title.slice(0, 2).toUpperCase());
    const details = el('span'); details.append(el('span', 'subject-name', directory.title));
    const intro = documentsByPath.get(directoryIndex(directory.path));
    details.append(el('span', 'subject-description', intro?.description || `${count} discoverable notes`));
    const finished = subjectDocs.filter(item => userData.completed[item.path]).length;
    const progress = el('span', 'subject-progress');
    const progressTrack = el('span', 'subject-progress-track'); const progressFill = el('span');
    progressFill.style.width = `${count ? finished / count * 100 : 0}%`; progressTrack.append(progressFill);
    progress.append(progressTrack, el('span', 'subject-progress-label', `${finished}/${count}`)); details.append(progress);
    row.append(symbol, details, el('span', 'subject-count', `${count} NOTES`)); subjectList.append(row);
  }
  if (!subjectList.children.length) subjectList.append(el('div', 'empty-copy', 'Add a folder and Markdown note under Learning to begin.'));
  subjects.append(subjectList); left.append(subjects);
  const recent = userData.recent.filter(item => documentsByPath.has(item.path)).slice(0, 5)
    .map(item => ({ ...item, title: documentsByPath.get(item.path).title }));
  const recentSection = el('section', 'dash-section'); sectionHeading(recentSection, 'Continue learning', 'RECENTLY OPENED');
  addEntryList(recentSection, recent, 'Recently opened notes will appear here.', true); left.append(recentSection);
  const changed = [...documents].filter(item => item.path !== 'index.md')
    .sort((a, b) => Date.parse(b.modifiedAt || 0) - Date.parse(a.modifiedAt || 0)).slice(0, 5)
    .map(item => ({ ...item, at: item.modifiedAt }));
  const changedSection = el('section', 'dash-section'); sectionHeading(changedSection, 'Knowledge expansion', 'RECENTLY CHANGED');
  addEntryList(changedSection, changed, 'New and revised notes will appear here after deployment.', true); left.append(changedSection);
  const goal = el('section', 'dash-section'); sectionHeading(goal, 'Daily focus', 'LOCAL ACTIVITY');
  const panel = el('div', 'goal-panel'); const minutes = userData.minutes[dayKey()] || 0; const target = userData.goalMinutes;
  const line = el('div', 'goal-line'); line.append(el('span', '', 'Focused reading today'), el('strong', '', `${minutes} / ${target} MIN`));
  const track = el('div', 'goal-track'); const fill = el('span'); fill.style.width = `${Math.min(100, minutes / target * 100)}%`; track.append(fill);
  const foot = el('div', 'goal-foot'); foot.append(el('span', '', 'Adjust in 5-minute steps'));
  const adjust = el('div', 'goal-adjust');
  for (const [label, delta, aria] of [['−', -5, 'Reduce daily goal'], ['+', 5, 'Increase daily goal']]) {
    const button = el('button', '', label); button.type = 'button'; button.setAttribute('aria-label', aria);
    button.addEventListener('click', () => { userData.goalMinutes = Math.max(5, Math.min(240, target + delta)); saveUserData(); renderDashboard(); }); adjust.append(button);
  }
  foot.append(adjust); panel.append(line, track, foot); goal.append(panel); right.append(goal);
  const bookmarks = userData.bookmarks.filter(path => documentsByPath.has(path)).slice(0, 5).map(path => ({ path, title: documentsByPath.get(path).title }));
  const pinned = el('section', 'dash-section'); sectionHeading(pinned, 'Pinned knowledge', 'BOOKMARKS'); addEntryList(pinned, bookmarks, 'Bookmark a note to keep it close.'); right.append(pinned);
  const queue = documents.filter(item => ['planned', 'reading'].includes(item.status));
  if (queue.length) { const queueSection = el('section', 'dash-section'); sectionHeading(queueSection, 'Reading queue', 'PLANNED IN MARKDOWN'); addEntryList(queueSection, queue.slice(0, 5), ''); right.append(queueSection); }
  const next = documents.find(item => item.path !== 'index.md' && !userData.completed[item.path]
    && (item.prerequisites || []).every(requirement => userData.completed[requirement.path]));
  if (next) { const nextSection = el('section', 'dash-section'); sectionHeading(nextSection, 'Next in your library', 'NOT YET COMPLETED'); addEntryList(nextSection, [next], 'All notes complete.'); right.append(nextSection); }
  columns.append(left, right); dashboard.append(columns);
  const momentum = el('section', 'dash-section momentum-section');
  sectionHeading(momentum, 'Learning momentum', 'FOCUSED MINUTES · LAST 12 WEEKS');
  const heatmap = el('div', 'activity-heatmap'); heatmap.setAttribute('role', 'img'); heatmap.setAttribute('aria-label', 'Learning activity over the last twelve weeks');
  const end = new Date(); end.setHours(0, 0, 0, 0); end.setDate(end.getDate() - ((end.getDay() + 6) % 7) + 6);
  const start = new Date(end); start.setDate(start.getDate() - 83);
  const weeks = [];
  for (let week = 0; week < 12; week += 1) {
    const column = el('div', 'heatmap-week');
    for (let day = 0; day < 7; day += 1) {
      const date = new Date(start); date.setDate(start.getDate() + week * 7 + day);
      const key = dayKey(date); const value = userData.minutes[key] || 0;
      const level = value === 0 ? 0 : value < 5 ? 1 : value < 15 ? 2 : value < 30 ? 3 : 4;
      const cell = el('span', `heat-cell level-${level}`); cell.title = `${key}: ${value} focused minutes`; column.append(cell);
    }
    weeks.push(column);
  }
  heatmap.append(...weeks); momentum.append(heatmap);
  const activeTopics = userData.recent.filter(item => Date.now() - Date.parse(item.at) < 7 * 86400000).length;
  momentum.append(el('div', 'momentum-caption', `${activeTopics} active topics this week · ${userData.minutes[dayKey()] || 0} focused minutes today`));
  dashboard.append(momentum); article.append(dashboard);
  document.querySelector('#due-count').textContent = dueCards().length || '';
  document.querySelector('#note-count').textContent = `${documents.length} NOTES`; toc.replaceChildren();
}
function breadcrumbs(path, title) {
  const nav = el('nav', 'breadcrumbs'); nav.setAttribute('aria-label', 'Breadcrumb');
  const home = el('a', '', 'AETHER'); home.href = routeFor('index.md'); nav.append(home);
  let prefix = '';
  const segments = path.endsWith('/index.md') ? path.split('/').slice(0, -2) : path.split('/').slice(0, -1);
  for (const part of segments) {
    prefix = prefix ? `${prefix}/${part}` : part; nav.append(el('span', 'crumb-sep', '/'));
    const index = directoryIndex(prefix);
    if (index) { const link = el('a', '', documentsByPath.get(index).title); link.href = routeFor(index); nav.append(link); }
    else nav.append(el('span', '', titleCase(part)));
  }
  nav.append(el('span', 'crumb-sep', '/'), el('span', '', title)); return nav;
}
function slugFor(value) { return value.toLocaleLowerCase().trim().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/[\s-]+/g, '-'); }
function buildToc() {
  tocPanel.classList.remove('graph-inspector');
  tocPanel.classList.remove('research-panel');
  tocPanel.querySelector('.toc-title').textContent = 'ON THIS PAGE';
  const fragment = document.createDocumentFragment(); const slugs = new Map();
  const headings = [...article.querySelectorAll('.markdown-body h2, .markdown-body h3')];
  for (const heading of headings) {
    const base = slugFor(heading.textContent); const count = slugs.get(base) || 0; slugs.set(base, count + 1);
    heading.id = count ? `${base}-${count + 1}` : base;
    const link = el('a', heading.tagName === 'H3' ? 'level-3' : '', heading.textContent); link.href = `#${heading.id}`;
    link.addEventListener('click', event => { event.preventDefault(); heading.scrollIntoView({ behavior: 'smooth' }); history.replaceState(null, '', routeFor(activePath, heading.id)); });
    const row = el('div', 'toc-row'); row.append(link);
    const actions = el('span', 'heading-actions');
    for (const [label, title, action] of [
      ['↗', 'Copy heading link', async () => { await navigator.clipboard.writeText(new URL(routeFor(activePath, heading.id), location.href).href); toast('Heading link copied.'); }],
      ['⌘', 'View in local graph', () => { graphMode = 'local'; setView('graph'); }],
      ['↧', 'View backlinks', () => [...article.querySelectorAll('.relationship-block')].find(block => block.querySelector('.relationship-title')?.textContent === 'Linked from')?.scrollIntoView({ behavior: 'smooth' })],
    ]) {
      const button = el('button', '', label); button.type = 'button'; button.title = title; button.setAttribute('aria-label', title);
      button.addEventListener('click', event => { event.preventDefault(); action(); }); actions.append(button);
    }
    row.append(actions); fragment.append(row);
  }
  toc.replaceChildren(fragment); tocPanel.hidden = !headings.length;
}
function readerTools(item) {
  const tools = el('div', 'reader-tools');
  const saved = userData.bookmarks.includes(item.path);
  const save = el('button', `reader-tool${saved ? ' active' : ''}`, saved ? '★ Saved' : '☆ Save'); save.type = 'button';
  save.setAttribute('aria-pressed', String(saved));
  save.addEventListener('click', () => { userData.bookmarks = saved ? userData.bookmarks.filter(path => path !== item.path) : [...new Set([...userData.bookmarks, item.path])]; logActivity(saved ? 'bookmark-removed' : 'bookmarked', item.path); saveUserData(); openDocument(item.path, activeFragment); });
  const done = el('button', `reader-tool${userData.completed[item.path] ? ' active' : ''}`, userData.completed[item.path] ? '✓ Completed' : '○ Complete'); done.type = 'button';
  done.addEventListener('click', () => { if (userData.completed[item.path]) { delete userData.completed[item.path]; logActivity('completion-removed', item.path); } else { userData.completed[item.path] = new Date().toISOString(); logActivity('completed', item.path); } saveUserData(); openDocument(item.path, activeFragment); });
  const focus = el('button', 'reader-tool', 'Focus'); focus.type = 'button'; focus.addEventListener('click', () => article.classList.toggle('reading-focus'));
  const large = el('button', 'reader-tool', 'A+'); large.type = 'button'; large.setAttribute('aria-label', 'Toggle larger reading text'); large.addEventListener('click', () => article.classList.toggle('reading-large'));
  const research = el('button', 'reader-tool', 'Research'); research.type = 'button'; research.addEventListener('click', () => {
    if (tocPanel.classList.contains('research-panel')) buildToc(); else showResearchPanel(item);
  });
  const map = el('button', 'reader-tool', 'Map'); map.type = 'button'; map.addEventListener('click', () => { graphMode = 'local'; setView('graph'); });
  const teach = el('button', 'reader-tool', 'Teach'); teach.type = 'button'; teach.addEventListener('click', () => {
    const card = article.querySelector('.learning-flashcard');
    if (card) { card.open = true; card.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else { userData.inbox.unshift({ id: crypto.randomUUID(), title: `Recall: ${item.title}`, body: 'Q: \nA: ', at: new Date().toISOString() }); saveUserData(); setView('inbox'); }
  });
  const revise = el('button', 'reader-tool', 'Revise'); revise.type = 'button'; revise.addEventListener('click', () => setView('review'));
  const readingDocuments = documents.filter(doc => doc.path !== 'index.md');
  const index = readingDocuments.findIndex(doc => doc.path === item.path);
  const prev = el('a', 'reader-tool', '← Previous'); prev.href = routeFor(readingDocuments[(index - 1 + readingDocuments.length) % readingDocuments.length].path);
  const next = el('a', 'reader-tool', 'Next →'); next.href = routeFor(readingDocuments[(index + 1) % readingDocuments.length].path);
  const print = el('button', 'reader-tool spacer', 'Print'); print.type = 'button'; print.addEventListener('click', () => window.print());
  tools.append(save, done, focus, large, research, map, teach, revise, prev, next, print); return tools;
}
function showResearchPanel(item) {
  tocPanel.hidden = false; tocPanel.classList.remove('graph-inspector'); tocPanel.classList.add('research-panel');
  tocPanel.querySelector('.toc-title').textContent = 'RESEARCH NOTES'; toc.replaceChildren();
  const label = el('label', 'research-label', `PRIVATE NOTES · ${item.title}`);
  const input = el('textarea', 'research-input'); input.value = userData.notes[item.path] || ''; input.placeholder = 'Questions, connections, or your own explanation...'; label.append(input);
  const save = el('button', 'reader-tool active', 'Save notes'); save.type = 'button';
  save.addEventListener('click', () => { userData.notes[item.path] = input.value; logActivity('annotated', item.path); saveUserData(); toast('Research notes saved in this browser.'); });
  const contents = el('button', 'reader-tool', 'Back to contents'); contents.type = 'button'; contents.addEventListener('click', buildToc);
  toc.append(label, save, contents);
}
function relationshipBlock(title, links) {
  if (!links?.length) return null;
  const section = el('section', 'relationship-block'); section.append(el('h2', 'relationship-title', title));
  const list = el('div', 'relationship-links');
  for (const relationship of links) {
    const doc = documentsByPath.get(relationship.path); if (!doc) continue;
    const link = el('a', '', doc.title); link.href = routeFor(doc.path); list.append(link);
  }
  if (!list.children.length) return null; section.append(list); return section;
}
function citationsBlock(sources) {
  if (!sources?.length) return null;
  const section = el('section', 'relationship-block'); section.append(el('h2', 'relationship-title', 'Sources and citations'));
  const list = el('div', 'relationship-links');
  for (const source of sources) {
    let url;
    try { url = new URL(source); } catch { continue; }
    if (!['http:', 'https:'].includes(url.protocol)) continue;
    const link = el('a', '', url.hostname); link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer'; list.append(link);
  }
  if (!list.children.length) return null; section.append(list); return section;
}
function stripFrontmatter(source) { return source.replace(/^---\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, ''); }
function wikilinksToMarkdown(source, item) {
  const escapeHtml = value => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  source = source.replace(/^:::flashcard\s*\n(?:Q|Question):\s*(.*?)\s*\n(?:A|Answer):\s*([\s\S]*?)\n:::\s*$/gm,
    (_block, question, answer) => `<details class="learning-flashcard"><summary>${escapeHtml(question.trim())}</summary><p>${escapeHtml(answer.trim())}</p></details>`);
  return source.replace(/\[\[([^\]]+)\]\]/g, (original, value) => {
    const [targetValue, label] = value.split('|', 2); const [target, fragment] = targetValue.split('#', 2);
    const relation = item.links.find(link => link.type === 'wiki' && link.target === target.trim());
    return relation ? `[${(label || target).trim()}](${routeFor(relation.path, fragment || relation.fragment)})` : original;
  });
}
async function fetchMarkdown(item) {
  if (markdownCache.has(item.path)) return markdownCache.get(item.path);
  const url = new URL(item.path.split('/').map(encodeURIComponent).join('/'), learningBase);
  const response = await fetch(url); if (!response.ok) throw new Error(`Could not load ${item.path} (${response.status})`);
  const markdown = await response.text(); markdownCache.set(item.path, markdown); return markdown;
}
async function enhanceMarkdown(item) {
  article.querySelectorAll('.markdown-body a[href]').forEach(link => {
    const href = link.getAttribute('href') || '';
    if (/^(https?:|mailto:|tel:)/i.test(href)) { if (/^https?:/i.test(href)) { link.target = '_blank'; link.rel = 'noopener noreferrer'; } return; }
    if (href.startsWith('#/')) return;
    try {
      const target = new URL(href, new URL(item.path.split('/').map(encodeURIComponent).join('/'), learningBase));
      if (target.origin === learningBase.origin && target.pathname.startsWith(learningBase.pathname)) {
        const path = decodeURIComponent(target.pathname.slice(learningBase.pathname.length));
        if (documentsByPath.has(path)) link.href = routeFor(path, decodeURIComponent(target.hash.slice(1)));
        else link.href = target.href;
      }
    } catch { link.removeAttribute('href'); }
  });
  article.querySelectorAll('.markdown-body img[src]').forEach(image => {
    try { image.src = new URL(image.getAttribute('src'), new URL(item.path.split('/').map(encodeURIComponent).join('/'), learningBase)).href; }
    catch { image.removeAttribute('src'); }
    image.loading = 'lazy'; image.addEventListener('click', () => image.classList.toggle('image-zoomed'));
  });
  article.querySelectorAll('pre code').forEach(code => {
    if (code.classList.contains('language-mermaid')) { code.parentElement.replaceWith(el('div', 'mermaid', code.textContent)); return; }
    if (window.hljs) window.hljs.highlightElement(code);
    const copy = el('button', 'copy-code', 'Copy'); copy.type = 'button';
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(code.textContent); copy.textContent = 'Copied'; } catch { copy.textContent = 'Select code'; } });
    code.parentElement.append(copy);
  });
  article.querySelectorAll('.markdown-body blockquote').forEach(quote => {
    const paragraph = quote.querySelector('p'); const match = paragraph?.textContent.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i);
    if (match) { quote.classList.add('callout', `callout-${match[1].toLowerCase()}`); paragraph.textContent = paragraph.textContent.replace(match[0], ''); }
  });
  if (window.mermaid) { window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: document.documentElement.dataset.theme === 'light' ? 'default' : 'dark' }); await window.mermaid.run({ nodes: article.querySelectorAll('.mermaid') }); }
  if (window.MathJax?.typesetPromise) await window.MathJax.typesetPromise([article]);
}
async function openDocument(path, fragment = '') {
  if (path === 'index.md') { activePath = path; activeFragment = ''; updateTreeSelection(); setView('dashboard'); return; }
  const item = documentsByPath.get(path); if (!item) return;
  const token = ++renderToken; activePath = path; activeFragment = fragment; activeView = 'reader';
  document.querySelectorAll('.app-nav-link, .activity-rail button[data-view]').forEach(button => button.classList.remove('active'));
  document.title = `${item.title} | AETHER LEARNING`; article.className = 'article'; tocPanel.hidden = false;
  updateTreeSelection(); recordVisit(path); article.replaceChildren(el('div', 'loading-state', 'Opening knowledge file...'));
  try {
    let markdown = stripFrontmatter(await fetchMarkdown(item)); markdown = wikilinksToMarkdown(markdown, item);
    if (token !== renderToken) return;
    const body = el('div', 'markdown-body'); body.innerHTML = DOMPurify.sanitize(marked.parse(markdown, { gfm: true, breaks: false }));
    const title = body.querySelector('h1')?.textContent || item.title;
    body.querySelector('p')?.classList.add('article-description');
    const readTime = Math.max(1, Math.ceil((item.wordCount || body.innerText.split(/\s+/).length) / 220));
    const completion = el('div', 'article-completion'); completion.append(el('span', 'reading-time', `${readTime} MIN READ`));
    const finish = el('button', '', userData.completed[path] ? 'Lesson completed' : 'Mark lesson complete'); finish.type = 'button';
    finish.addEventListener('click', () => { if (userData.completed[path]) delete userData.completed[path]; else userData.completed[path] = new Date().toISOString(); saveUserData(); openDocument(path, activeFragment); });
    completion.append(finish);
    article.replaceChildren(breadcrumbs(path, title), readerTools(item), body, completion);
    for (const block of [relationshipBlock('Prerequisites', item.prerequisites), relationshipBlock('Related notes', item.related), relationshipBlock('Linked from', item.backlinks), citationsBlock(item.sources)]) if (block) article.append(block);
    if (item.knowledgeId || item.conceptType || item.status !== 'ready') {
      const metadata = el('div', 'document-facts');
      if (item.knowledgeId) metadata.append(el('span', '', `ID ${item.knowledgeId}`));
      if (item.conceptType) metadata.append(el('span', '', item.conceptType));
      if (item.status !== 'ready') metadata.append(el('span', '', item.status));
      article.append(metadata);
    }
    if (item.tags?.length) { const tags = el('section', 'relationship-block'); tags.append(el('h2', 'relationship-title', 'Tags')); const list = el('div', 'relationship-links'); item.tags.forEach(tag => list.append(el('span', '', `#${tag}`))); tags.append(list); article.append(tags); }
    buildToc(); await enhanceMarkdown(item);
    if (token !== renderToken) return;
    if (fragment) article.querySelector(`#${CSS.escape(fragment)}`)?.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) { if (token === renderToken) article.replaceChildren(el('p', 'error-state', `Unable to open this note. ${error.message}`)); }
}

async function getSearchIndex() {
  if (!searchIndexPromise) searchIndexPromise = fetch(new URL('search-index.json', learningBase)).then(response => {
    if (!response.ok) throw new Error('Generated search index unavailable'); return response.json();
  }).then(index => index.documents);
  return searchIndexPromise;
}
function snippetFor(text, query) {
  const index = text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase()); const start = Math.max(0, (index < 0 ? 0 : index) - 48);
  const end = Math.min(text.length, index < 0 ? 115 : index + query.length + 72);
  return `${start ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}
function appendMatch(parent, text, query) {
  const index = text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
  if (index < 0) { parent.textContent = text; return; }
  parent.append(document.createTextNode(text.slice(0, index)), el('mark', 'highlight', text.slice(index, index + query.length)), document.createTextNode(text.slice(index + query.length)));
}
function scoreMatch(entry, query) {
  const term = query.toLocaleLowerCase(); const title = entry.title.toLocaleLowerCase(); const path = entry.path.toLocaleLowerCase();
  const extended = `${entry.knowledgeId || ''} ${(entry.aliases || []).join(' ')} ${entry.conceptType || ''} ${(entry.sources || []).join(' ')}`.toLocaleLowerCase();
  if (title === term) return 120; if (title.startsWith(term)) return 105; if (title.includes(term)) return 85;
  if ((entry.headings || []).some(heading => heading.toLocaleLowerCase().includes(term))) return 75;
  if (extended.includes(term)) return 70;
  if (path.includes(term)) return 65; if ((entry.tags || []).some(tag => tag.toLocaleLowerCase().includes(term))) return 60;
  if ((entry.text || '').toLocaleLowerCase().includes(term)) return 35;
  let index = -1; let gaps = 0;
  for (const character of term) { const found = `${title} ${path}`.indexOf(character, index + 1); if (found < 0) return 0; if (index >= 0) gaps += found - index - 1; index = found; }
  return term.length > 2 ? Math.max(0, 25 - gaps) : 0;
}
function searchFilterControls() {
  const filters = el('div', 'search-filters'); const folder = el('select', 'search-filter'); folder.setAttribute('aria-label', 'Filter by subject');
  folder.add(new Option('All subjects', '')); topLevelDirectories().forEach(item => folder.add(new Option(item.title, item.path)));
  const difficulty = el('select', 'search-filter'); difficulty.setAttribute('aria-label', 'Filter by difficulty');
  for (const [label, value] of [['Any level', ''], ['Beginner', 'beginner'], ['Intermediate', 'intermediate'], ['Advanced', 'advanced']]) difficulty.add(new Option(label, value));
  const tags = el('select', 'search-filter'); tags.setAttribute('aria-label', 'Filter by tag'); tags.add(new Option('Any tag', ''));
  const allTags = [...new Set(documents.flatMap(item => item.tags || []))].sort((a, b) => a.localeCompare(b));
  allTags.forEach(tag => tags.add(new Option(`#${tag}`, tag)));
  const status = el('select', 'search-filter'); status.setAttribute('aria-label', 'Filter by reading status');
  for (const [label, value] of [['Any status', ''], ['Planned', 'planned'], ['Reading', 'reading'], ['Ready', 'ready']]) status.add(new Option(label, value));
  filters.append(folder, difficulty, tags, status); return filters;
}
function paintSearch(term, entries, filters) {
  const folder = filters.querySelector('[aria-label="Filter by subject"]').value;
  const difficulty = filters.querySelector('[aria-label="Filter by difficulty"]').value;
  const selectedTag = filters.querySelector('[aria-label="Filter by tag"]').value;
  const selectedStatus = filters.querySelector('[aria-label="Filter by reading status"]').value;
  const results = entries.map(entry => ({ entry, score: scoreMatch(entry, term) })).filter(result => result.score > 0)
    .filter(result => !folder || result.entry.path.startsWith(`${folder}/`))
    .filter(result => !difficulty || result.entry.difficulty?.toLowerCase() === difficulty)
    .filter(result => !selectedTag || result.entry.tags?.includes(selectedTag))
    .filter(result => !selectedStatus || result.entry.status === selectedStatus)
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title)).slice(0, 15);
  const list = el('div', 'search-hit-list');
  if (!results.length) list.append(el('div', 'result-empty', 'No matches. Try another phrase or subject.'));
  for (const { entry } of results) {
    const button = el('button', 'search-result'); button.type = 'button'; button.setAttribute('role', 'option');
    const title = el('span', 'result-title'); appendMatch(title, entry.title, term);
    const path = el('span', 'result-path', entry.path);
    const matchingHeading = (entry.headings || []).find(heading => heading.toLocaleLowerCase().includes(term));
    const snippet = el('span', 'result-snippet'); appendMatch(snippet, matchingHeading || snippetFor(entry.text || '', term), term);
    button.append(title, path, snippet);
    button.addEventListener('click', () => {
      const targetHeading = (entry.headings || []).find(heading => heading.toLocaleLowerCase().includes(term));
      window.location.hash = routeFor(entry.path, targetHeading ? slugFor(targetHeading) : '');
      userData.searchHistory = [term, ...(userData.searchHistory || []).filter(value => value !== term)].slice(0, 8); saveUserData();
      searchInput.value = ''; searchResults.hidden = true;
    });
    list.append(button);
  }
  searchResults.replaceChildren(filters, list); searchResults.hidden = false;
}
function paletteCommands() {
  return [
    { query: 'open graph', label: 'Open knowledge graph', action: () => setView('graph') },
    { query: 'review due cards', label: 'Start a review session', action: () => setView('review') },
    { query: 'start quiz', label: 'Start a Markdown quiz', action: () => setView('quiz') },
    { query: 'create note', label: 'Capture a new note', action: () => setView('inbox') },
    { query: 'journal', label: 'Open learning journal', action: () => setView('journal') },
    { query: 'recent', label: 'Return to command center', action: () => setView('dashboard') },
    { query: 'next lesson', label: 'Open next prerequisite-ready lesson', action: () => {
      const next = documents.find(item => item.path !== 'index.md' && !userData.completed[item.path]
        && (item.prerequisites || []).every(requirement => userData.completed[requirement.path]));
      if (next) location.hash = routeFor(next.path);
    } },
    { query: 'open health', label: 'Open library health', action: () => setView('insights') },
  ];
}
function showPaletteCommands(query = '') {
  const section = el('div', 'search-section-label', query ? 'COMMAND' : 'QUICK ACTIONS');
  const list = el('div', 'search-hit-list');
  const matches = paletteCommands().filter(command => !query || command.query === query.toLocaleLowerCase());
  for (const command of matches) {
    const button = el('button', 'search-result'); button.type = 'button'; button.setAttribute('role', 'option');
    button.append(el('span', 'result-title', command.label), el('span', 'result-path', command.query.toUpperCase()));
    button.addEventListener('click', () => { searchInput.value = ''; searchResults.hidden = true; command.action(); });
    list.append(button);
  }
  searchResults.replaceChildren(section, list); searchResults.hidden = false;
}
let searchToken = 0;
async function showSearch(query) {
  const term = query.trim();
  if (!term) {
    searchResults.replaceChildren();
    const history = userData.searchHistory || [];
    if (history.length && document.activeElement === searchInput) {
      searchResults.append(el('div', 'search-section-label', 'RECENT SEARCHES'));
      const list = el('div', 'search-hit-list');
      for (const value of history) { const button = el('button', 'search-result', value); button.type = 'button'; button.addEventListener('click', () => { searchInput.value = value; showSearch(value); }); list.append(button); }
      searchResults.append(list); searchResults.hidden = false;
      const commands = el('div', 'search-section-label', 'QUICK ACTIONS');
      searchResults.append(commands);
      for (const command of paletteCommands().slice(0, 6)) {
        const button = el('button', 'search-result'); button.type = 'button'; button.append(el('span', 'result-title', command.label), el('span', 'result-path', command.query.toUpperCase()));
        button.addEventListener('click', () => { searchInput.value = ''; searchResults.hidden = true; command.action(); }); searchResults.append(button);
      }
    } else if (document.activeElement === searchInput) showPaletteCommands();
    else searchResults.hidden = true;
    return;
  }
  const exactCommand = paletteCommands().find(command => command.query === term.toLocaleLowerCase());
  if (exactCommand) { showPaletteCommands(exactCommand.query); return; }
  const searchTerm = term.replace(/^(?:open|search)\s+/i, '').trim();
  const token = ++searchToken; searchResults.replaceChildren(el('div', 'result-empty', 'Searching knowledge index...')); searchResults.hidden = false;
  try {
    const entries = await getSearchIndex(); if (token !== searchToken || searchInput.value.trim() !== term) return;
    const filters = searchFilterControls(); filters.addEventListener('change', () => paintSearch(searchTerm, entries, filters)); paintSearch(searchTerm, entries, filters);
  } catch (error) { searchResults.replaceChildren(el('div', 'result-empty', `${error.message}. The Pages build generates the index automatically.`)); }
}
function dueCards() {
  const cards = documents.flatMap(doc => (doc.flashcards || []).map(card => ({ ...card, path: doc.path, title: doc.title })));
  return cards.filter(card => (userData.reviews[card.id]?.due || 0) <= Date.now());
}
function renderQuiz() {
  tocPanel.hidden = true;
  article.className = 'article quiz-host';
  const view = el('section', 'review-view');
  view.append(el('div', 'dash-kicker', 'AETHER LEARNING / KNOWLEDGE CHECK'), el('h1', '', 'Quiz session'));
  view.append(el('p', 'view-intro', 'Questions and explanations are authored in Markdown. Scores are saved in this browser.'));
  const quizzes = documents.flatMap(doc => (doc.quizzes || []).map(quiz => ({ ...quiz, path: doc.path, title: doc.title })));
  if (!quizzes.length) {
    view.append(el('div', 'empty-copy', 'No quizzes found. Add a :::quiz block with Q:, Options:, Answer:, and Explanation: lines to a Markdown note.'));
    article.replaceChildren(view);
    return;
  }
  let index = 0;
  let score = 0;
  let selected = '';
  let answered = false;
  const progress = el('div', 'quiz-progress');
  const question = el('h2', 'quiz-question');
  const options = el('div', 'quiz-options');
  const feedback = el('div', 'quiz-feedback');
  feedback.hidden = true;
  const submit = el('button', 'reader-tool active', 'Check answer');
  submit.type = 'button';
  const finish = () => {
    userData.quizHistory.unshift({ score, total: quizzes.length, at: new Date().toISOString() });
    userData.quizHistory = userData.quizHistory.slice(0, 100);
    logActivity('quiz', quizzes[0].path, `${score}/${quizzes.length}`);
    saveUserData();
    view.replaceChildren(el('div', 'dash-kicker', 'AETHER LEARNING / SESSION COMPLETE'), el('h1', '', `${score} / ${quizzes.length}`),
      el('p', 'view-intro', 'Quiz complete. Your result is saved locally. Revisit any topic from the results below.'));
    quizzes.forEach(item => { const link = el('a', 'entry-row', item.title); link.href = routeFor(item.path); view.append(link); });
    const retry = el('button', 'reader-tool active', 'Try again');
    retry.type = 'button';
    retry.addEventListener('click', renderQuiz);
    view.append(retry);
  };
  const showQuestion = () => {
    const item = quizzes[index];
    selected = '';
    answered = false;
    feedback.hidden = true;
    feedback.textContent = '';
    progress.textContent = `${index + 1} / ${quizzes.length} · ${item.title}`;
    question.textContent = item.question;
    options.replaceChildren();
    const choices = item.options.map((choice, choiceIndex) => {
      const button = el('button', 'quiz-option', choice);
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', 'false');
      button.addEventListener('click', () => {
        selected = choice;
        choices.forEach(option => option.setAttribute('aria-checked', String(option === button)));
      });
      button.addEventListener('keydown', event => {
        if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
        event.preventDefault();
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        choices[(choiceIndex + direction + choices.length) % choices.length].focus();
      });
      options.append(button);
      return button;
    });
    submit.textContent = 'Check answer';
  };
  submit.addEventListener('click', () => {
    if (!answered) {
      if (!selected) { toast('Choose an answer first.'); return; }
      const item = quizzes[index];
      answered = true;
      const correct = selected.trim().toLocaleLowerCase() === item.answer.trim().toLocaleLowerCase();
      if (correct) score += 1;
      options.querySelectorAll('.quiz-option').forEach(button => {
        button.disabled = true;
        if (button.textContent.trim().toLocaleLowerCase() === item.answer.trim().toLocaleLowerCase()) button.classList.add('correct');
        else if (button.textContent === selected) button.classList.add('incorrect');
      });
      feedback.classList.toggle('incorrect', !correct);
      feedback.hidden = false;
      feedback.textContent = `${correct ? 'Correct.' : 'Not quite.'} ${item.explanation}`;
      submit.textContent = index === quizzes.length - 1 ? 'Finish quiz' : 'Next question';
    } else {
      index += 1;
      if (index >= quizzes.length) finish();
      else showQuestion();
    }
  });
  view.append(progress, question, options, feedback, submit);
  article.replaceChildren(view);
  showQuestion();
}
function renderReview() {
  tocPanel.hidden = true; article.className = 'article review-host'; const view = el('section', 'review-view');
  view.append(el('div', 'dash-kicker', 'AETHER LEARNING / ACTIVE RECALL'), el('h1', '', 'Review session'));
  view.append(el('p', 'view-intro', 'Recall cards are authored in Markdown. Review grades schedule the next repetition.'));
  const cards = dueCards();
  if (!cards.length) view.append(el('div', 'empty-copy', 'Nothing is due. Add a :::flashcard block with Q: and A: lines to a Markdown note.'));
  else {
    let index = 0; let revealed = false;
    const panel = el('section', 'review-card'); const counter = el('div', 'review-counter'); const question = el('div', 'review-question');
    const answer = el('div', 'review-answer'); const actions = el('div', 'review-actions');
    const show = el('button', '', 'Reveal answer'); show.type = 'button';
    const display = () => {
      const card = cards[index]; counter.textContent = `${index + 1} / ${cards.length} · ${card.title}`; question.textContent = card.question;
      answer.textContent = revealed ? card.answer : ''; answer.hidden = !revealed; actions.replaceChildren();
      if (!revealed) actions.append(show);
      else {
        actions.append(el('span', 'review-prompt', 'How well did you recall it?'));
        for (const [grade, label] of [[1, 'Again'], [3, 'Hard'], [4, 'Good'], [5, 'Easy']]) {
          const button = el('button', '', label); button.type = 'button'; button.addEventListener('click', () => gradeCard(card, grade)); actions.append(button);
        }
      }
    };
    const gradeCard = (card, grade) => {
      const previous = userData.reviews[card.id] || { repetitions: 0, interval: 0, ease: 2.5 };
      let ease = previous.ease; let repetitions = previous.repetitions; let interval;
      if (grade < 3) { repetitions = 0; interval = 1; }
      else { interval = repetitions === 0 ? 1 : repetitions === 1 ? 6 : Math.round(previous.interval * ease); repetitions += 1; ease = Math.max(1.3, ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))); }
      userData.reviews[card.id] = { repetitions, interval, ease, due: Date.now() + interval * 86400000 };
      userData.reviewHistory.unshift({ id: card.id, path: card.path, grade, at: new Date().toISOString() }); userData.reviewHistory = userData.reviewHistory.slice(0, 100); logActivity('reviewed', card.path, `${grade}/5`); saveUserData();
      index += 1; if (index >= cards.length) { renderReview(); return; } revealed = false; display();
    };
    show.addEventListener('click', () => { revealed = true; display(); }); panel.append(counter, question, answer, actions); view.append(panel); display();
  }
  article.replaceChildren(view);
}
function downloadCapture(entry) {
  const markdown = `---\ntitle: "${entry.title.replace(/"/g, '\\"')}"\ntags:\n  - Inbox\nstatus: planned\n---\n\n# ${entry.title}\n\n${entry.body}\n`;
  const filename = `${entry.title.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'inbox-note'}.md`;
  const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
  const link = el('a'); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}
function renderInbox() {
  tocPanel.hidden = true; article.className = 'article inbox-host';
  const view = el('section', 'health-view');
  view.append(el('div', 'dash-kicker', 'AETHER LEARNING / QUICK CAPTURE'), el('h1', '', 'Capture inbox'));
  view.append(el('p', 'view-intro', 'Capture a thought here, then export it as Markdown and place it in Learning when you are ready to organize it. Browser captures do not sync to GitHub.'));
  const form = el('form', 'capture-form');
  const titleLabel = el('label', 'capture-label', 'Note title');
  const titleInput = el('input', 'capture-input'); titleInput.required = true; titleInput.maxLength = 140; titleInput.placeholder = 'A question, insight, or topic'; titleLabel.append(titleInput);
  const bodyLabel = el('label', 'capture-label', 'First thoughts');
  const bodyInput = el('textarea', 'capture-textarea'); bodyInput.required = true; bodyInput.placeholder = 'Write a few lines while the thought is fresh...'; bodyLabel.append(bodyInput);
  const actions = el('div', 'capture-actions'); const save = el('button', 'reader-tool active', 'Save to browser inbox'); save.type = 'submit'; actions.append(save);
  form.append(titleLabel, bodyLabel, actions);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const entry = { id: crypto.randomUUID(), title: titleInput.value.trim(), body: bodyInput.value.trim(), at: new Date().toISOString() };
    userData.inbox.unshift(entry); userData.inbox = userData.inbox.slice(0, 100); logActivity('captured', 'Inbox', entry.title); saveUserData(); renderInbox(); toast('Captured in this browser.');
  });
  view.append(form);
  const entries = el('div', 'capture-list');
  for (const entry of userData.inbox) {
    const row = el('div', 'capture-entry'); const details = el('div'); details.append(el('strong', '', entry.title));
    details.append(el('small', '', new Date(entry.at).toLocaleString()));
    const exportButton = el('button', 'reader-tool', 'Export .md'); exportButton.type = 'button'; exportButton.addEventListener('click', () => downloadCapture(entry));
    row.append(details, exportButton); entries.append(row);
  }
  if (!userData.inbox.length) entries.append(el('div', 'empty-copy', 'Your quick captures will stay here until exported or removed.'));
  view.append(entries); article.replaceChildren(view);
}
function renderJournal() {
  tocPanel.hidden = true; article.className = 'article journal-host';
  const view = el('section', 'health-view');
  view.append(el('div', 'dash-kicker', 'AETHER LEARNING / ACTIVITY LOG'), el('h1', '', 'Learning journal'));
  view.append(el('p', 'view-intro', 'A browser-local timeline of notes opened, lessons completed, bookmarks changed, and review cards practiced.'));
  const list = el('div', 'journal-list'); const grouped = new Map();
  if (manifest.history?.length) {
    const historyBlock = el('section', 'repository-history'); historyBlock.append(el('div', 'journal-day', 'KNOWLEDGE EVOLUTION · GIT HISTORY'));
    for (const item of manifest.history.slice(0, 12)) historyBlock.append(el('div', 'journal-entry', `${new Date(item.date).toLocaleDateString()} · ${item.summary}`));
    view.append(historyBlock);
  }
  for (const item of userData.activity) { const key = dayKey(new Date(item.at)); if (!grouped.has(key)) grouped.set(key, []); grouped.get(key).push(item); }
  for (const [day, entries] of grouped) {
    list.append(el('div', 'journal-day', new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })));
    for (const entry of entries) {
      const link = el('a', 'journal-entry'); if (documentsByPath.has(entry.path)) link.href = routeFor(entry.path);
      const details = el('span');
      const label = { read: 'Opened', bookmarked: 'Bookmarked', 'bookmark-removed': 'Unpinned', completed: 'Completed', 'completion-removed': 'Reopened', reviewed: 'Reviewed', captured: 'Captured', annotated: 'Added research notes' }[entry.kind] || entry.kind;
      details.append(el('strong', '', `${label}: ${entry.title}`));
      const timestamp = new Date(entry.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      details.append(el('small', '', `${timestamp}${entry.detail ? ` · ${entry.detail}` : ''}`));
      link.append(details); list.append(link);
    }
  }
  if (!userData.activity.length) list.append(el('div', 'empty-copy', 'Your learning activity will appear here.'));
  view.append(list); article.replaceChildren(view);
}
function renderInsights() {
  tocPanel.hidden = true; article.className = 'article health-host'; const view = el('section', 'health-view');
  view.append(el('div', 'dash-kicker', 'AETHER LEARNING / CONTENT VALIDATION'), el('h1', '', 'Library health'));
  view.append(el('p', 'view-intro', 'Build-time reports come from the Markdown tree. Your notes are never modified.'));
  const details = manifest.diagnostics || {}; const list = el('div', 'health-list');
  const rows = [
    [`${documents.length} Markdown documents`, 'discovered recursively'],
    [`${directories.length} directories`, 'including tracked empty folders'],
    [`${(details.brokenLinks || []).length} broken links`, 'internal links unresolved in the latest build'],
    [`${(details.orphanDocuments || []).length} orphan notes`, 'no incoming explicit link or metadata relationship'],
    [`${(details.weaklyConnected || []).length} weakly connected notes`, 'fewer than two explicit relationships'],
    [`${(details.duplicateTitles || []).length} duplicate titles`, 'may need a clearer display title'],
    [`${(details.duplicateKnowledgeIds || []).length} duplicate stable IDs`, 'IDs should be unique when supplied'],
    [`${(details.missingMetadata || []).length} notes without tags`, 'metadata is optional; tags improve browsing'],
    [`${(details.staleDocuments || []).length} stale notes`, 'not modified in the last 18 months'],
  ];
  for (const [value, description] of rows) { const row = el('div', 'health-item'); row.append(el('strong', '', value), document.createTextNode(` · ${description}`)); list.append(row); }
  for (const issue of details.brokenLinks || []) list.append(el('div', 'health-item', `${issue.source} → ${issue.target}`));
  for (const path of details.staleDocuments || []) list.append(el('div', 'health-item', `Stale: ${path}`));
  for (const duplicate of details.duplicateKnowledgeIds || []) list.append(el('div', 'health-item', `Duplicate ID ${duplicate.id}: ${duplicate.paths.join(', ')}`));
  if (manifest.history?.length) {
    const history = el('section', 'health-section'); history.append(el('h2', '', 'Knowledge evolution'));
    for (const item of manifest.history.slice(0, 8)) history.append(el('div', 'health-item', `${new Date(item.date).toLocaleDateString()} · ${item.summary}`));
    view.append(history);
  }
  view.append(list, el('p', 'health-note', 'Bookmarks, activity, review schedules, and goals are browser-local and do not sync between devices.'));
  const actions = el('div', 'health-actions');
  const exportButton = el('button', 'reader-tool', 'Export browser data'); exportButton.type = 'button'; exportButton.addEventListener('click', exportData);
  const importButton = el('button', 'reader-tool', 'Import backup'); importButton.type = 'button'; importButton.addEventListener('click', importData);
  actions.append(exportButton, importButton); view.append(actions); article.replaceChildren(view);
}
function loadGraphLibrary() {
  if (window.cytoscape) return Promise.resolve(window.cytoscape);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script'); script.src = 'https://cdnjs.cloudflare.com/ajax/libs/cytoscape/3.30.4/cytoscape.min.js';
    script.onload = () => resolve(window.cytoscape); script.onerror = () => reject(new Error('Graph library failed to load.')); document.head.append(script);
  });
}
async function renderGraph() {
  tocPanel.hidden = false; tocPanel.classList.add('graph-inspector');
  tocPanel.querySelector('.toc-title').textContent = 'GRAPH INSPECTOR';
  article.className = 'article graph-host'; const view = el('section', 'graph-view');
  view.append(el('div', 'dash-kicker', 'AETHER LEARNING / RELATIONSHIP MAP'), el('h1', '', 'Knowledge graph'));
  view.append(el('p', 'view-intro', 'Edges show authored links, wiki-links, prerequisites, and related metadata. Inferred connections are not represented as facts.'));
  const toolbar = el('div', 'graph-toolbar'); const mode = el('select'); mode.setAttribute('aria-label', 'Graph scope');
  mode.add(new Option('Global graph', 'global')); mode.add(new Option('Current note neighborhood', 'local'));
  for (const directory of directories) mode.add(new Option(`${directory.title} · ${directory.documents} notes`, `folder:${directory.path}`));
  mode.value = [...mode.options].some(option => option.value === graphMode) ? graphMode : 'global';
  const filter = el('input'); filter.type = 'search'; filter.placeholder = 'Filter nodes'; filter.setAttribute('aria-label', 'Filter graph nodes'); toolbar.append(mode, filter);
  const canvas = el('div', 'graph-canvas'); canvas.setAttribute('aria-label', 'Interactive knowledge graph'); view.append(toolbar, canvas); article.replaceChildren(view);
  const tagCounts = new Map();
  for (const doc of documents) for (const tag of doc.tags || []) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
  const linksCount = documents.reduce((count, doc) => count + (doc.links?.length || 0) + (doc.related?.length || 0) + (doc.prerequisites?.length || 0), 0);
  const overview = el('section', 'graph-inspector-block'); overview.append(el('div', 'graph-inspector-label', 'LIBRARY SNAPSHOT'));
  overview.append(el('div', 'graph-inspector-value', `${documents.length} notes · ${linksCount} authored relationships`));
  const legend = el('section', 'graph-inspector-block'); legend.append(el('div', 'graph-inspector-label', 'RELATIONSHIP TYPES'));
  const legendRows = el('div', 'graph-legend');
  for (const [label, className] of [['Wiki / Markdown link', ''], ['Prerequisite', 'prerequisites'], ['Related note', 'related']]) {
    const row = el('div', 'graph-legend-row'); row.append(el('span', `graph-legend-swatch ${className}`), el('span', '', label)); legendRows.append(row);
  }
  legend.append(legendRows); toc.replaceChildren(overview, legend);
  if (tagCounts.size) {
    const tagSection = el('section', 'graph-inspector-block'); tagSection.append(el('div', 'graph-inspector-label', 'MOST USED TAGS'));
    const tags = el('div', 'graph-tag-list');
    [...tagCounts].sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([tag, count]) => tags.append(el('span', '', `${tag} · ${count}`)));
    tagSection.append(tags); toc.append(tagSection);
  }
  mode.addEventListener('change', () => { graphMode = mode.value; renderGraph(); });
  try {
    const cytoscape = await loadGraphLibrary(); const current = documentsByPath.get(activePath);
    const folderScope = graphMode.startsWith('folder:') ? graphMode.slice('folder:'.length) : '';
    const included = graphMode === 'local' && current
      ? new Set([activePath, ...(current.links || []).map(link => link.path), ...(current.backlinks || []).map(link => link.path)])
      : folderScope
        ? new Set(documents.filter(doc => doc.path.startsWith(`${folderScope}/`)).map(doc => doc.path))
        : new Set(documents.map(doc => doc.path));
    const palette = ['#59cfe0', '#a89aff', '#67d6ac', '#e7aa65', '#ed7fae', '#9cbd76', '#7da9ef', '#db8e78'];
    const subjectColors = new Map(topLevelDirectories().map((directory, index) => [directory.path, palette[index % palette.length]]));
    const nodes = documents.filter(doc => included.has(doc.path)).map(doc => ({ data: { id: doc.path, path: doc.path, label: doc.title, tags: (doc.tags || []).join(' '), color: subjectColors.get(doc.path.split('/')[0]) || '#a5b4bf' } }));
    const edges = []; const edgeSet = new Set();
    for (const doc of documents) if (included.has(doc.path)) for (const relationship of [...(doc.links || []), ...(doc.related || []), ...(doc.prerequisites || [])]) {
      if (!included.has(relationship.path)) continue;
      const id = `${doc.path}|${relationship.path}|${relationship.type}`; if (edgeSet.has(id)) continue; edgeSet.add(id);
      edges.push({ data: { id, source: doc.path, target: relationship.path, type: relationship.type } });
    }
    graphInstance?.destroy();
    graphInstance = cytoscape({ container: canvas, elements: [...nodes, ...edges], minZoom: .25, maxZoom: 2.5,
      style: [
        { selector: 'node', style: { 'background-color': 'data(color)', 'border-width': 1, 'border-color': 'data(color)', label: '', color: '#dcecf2', 'font-size': 10, 'font-family': 'DM Sans', 'text-wrap': 'wrap', 'text-max-width': 110, 'text-valign': 'bottom', 'text-margin-y': 8, width: 13, height: 13 } },
        { selector: 'node:selected, node:active', style: { 'background-color': '#a99aff', 'border-color': '#c5baff', 'border-width': 3, label: 'data(label)' } },
        { selector: 'edge', style: { width: 1, 'line-color': '#3a4b57', 'target-arrow-color': '#3a4b57', 'target-arrow-shape': 'triangle', 'curve-style': 'bezier', 'arrow-scale': .7 } },
        { selector: 'edge[type="prerequisites"]', style: { 'line-color': '#65ddb5', 'target-arrow-color': '#65ddb5', 'line-style': 'dashed' } },
        { selector: 'edge[type="related"]', style: { 'line-color': '#a99aff', 'target-arrow-shape': 'none', 'line-style': 'dotted' } },
      ], layout: { name: 'cose', animate: false, nodeRepulsion: 18000, idealEdgeLength: 155, edgeElasticity: 85, gravity: .06, numIter: 1400, padding: 45 },
    });
    graphInstance.on('tap', 'node', event => { location.hash = routeFor(event.target.data('path')); });
    filter.addEventListener('input', () => { const value = filter.value.toLocaleLowerCase(); graphInstance.nodes().forEach(node => node.style('opacity', !value || node.data('label').toLocaleLowerCase().includes(value) || node.data('tags').toLocaleLowerCase().includes(value) ? 1 : .12)); });
  } catch (error) { canvas.append(el('p', 'error-state', error.message)); }
}
function exportData() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(userData, null, 2)], { type: 'application/json' }));
  const link = el('a'); link.href = url; link.download = 'aether-learning-backup.json'; link.click(); URL.revokeObjectURL(url);
}
function importData() {
  const input = el('input'); input.type = 'file'; input.accept = 'application/json';
  input.addEventListener('change', async () => {
    try { const imported = JSON.parse(await input.files[0].text()); for (const key of ['recent', 'bookmarks', 'completed', 'reviews', 'reviewHistory', 'quizHistory', 'activity', 'inbox', 'notes', 'visits', 'minutes', 'goalMinutes']) if (key in imported) userData[key] = imported[key]; saveUserData(); renderDashboard(); toast('Browser data imported.'); }
    catch { toast('That backup could not be read.'); }
  }); input.click();
}
function toast(message) {
  let note = document.querySelector('.toast'); if (!note) { note = el('div', 'toast'); document.body.append(note); }
  note.textContent = message; note.classList.add('visible'); setTimeout(() => note.classList.remove('visible'), 2400);
}
function closeNavigation() { document.body.classList.remove('nav-open'); document.querySelector('#menu-toggle').setAttribute('aria-expanded', 'false'); }

article.addEventListener('click', event => {
  const link = event.target.closest('a[href]'); if (!link || link.target === '_blank') return;
  const href = link.getAttribute('href') || '';
  if (href.startsWith('#/')) { event.preventDefault(); location.hash = href.slice(1); return; }
  if (!href || href.startsWith('#')) return;
  try {
    const currentUrl = new URL(activePath.split('/').map(encodeURIComponent).join('/'), learningBase);
    const target = new URL(href, currentUrl);
    if (target.origin !== learningBase.origin || !target.pathname.startsWith(learningBase.pathname)) return;
    const targetPath = decodeURIComponent(target.pathname.slice(learningBase.pathname.length));
    if (documentsByPath.has(targetPath)) { event.preventDefault(); location.hash = routeFor(targetPath, decodeURIComponent(target.hash.slice(1))); }
  } catch { return; }
});
tree.addEventListener('click', event => { if (event.target.closest('.tree-link') && innerWidth <= 760) closeNavigation(); });
document.querySelectorAll('.app-nav-link, .activity-rail button[data-view]').forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));
window.addEventListener('hashchange', () => { const route = parseRoute(); if (route.path === 'index.md') { activePath = route.path; setView('dashboard'); } else openDocument(route.path, route.fragment); });
searchInput.addEventListener('input', () => showSearch(searchInput.value));
searchInput.addEventListener('focus', () => { if (!searchInput.value) showSearch(''); });
searchInput.addEventListener('keydown', event => {
  if (event.key === 'Escape') { searchInput.value = ''; searchResults.hidden = true; searchInput.blur(); }
  if (event.key === 'ArrowDown') { event.preventDefault(); searchResults.querySelector('.search-result')?.focus(); }
});
searchResults.addEventListener('keydown', event => {
  const options = [...searchResults.querySelectorAll('.search-result')]; const index = options.indexOf(document.activeElement);
  if (event.key === 'ArrowDown') { event.preventDefault(); options[Math.min(index + 1, options.length - 1)]?.focus(); }
  if (event.key === 'ArrowUp') { event.preventDefault(); index <= 0 ? searchInput.focus() : options[index - 1]?.focus(); }
  if (event.key === 'Escape') { searchResults.hidden = true; searchInput.focus(); }
});
document.addEventListener('click', event => { if (!event.target.closest('.search-wrap')) searchResults.hidden = true; });
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); searchInput.focus(); searchInput.select(); }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'n') { event.preventDefault(); setView('inbox'); }
});
document.querySelector('#menu-toggle').addEventListener('click', event => { const open = document.body.classList.toggle('nav-open'); event.currentTarget.setAttribute('aria-expanded', String(open)); });
document.querySelector('#scrim').addEventListener('click', closeNavigation);
document.querySelector('#theme-toggle').addEventListener('click', event => {
  const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = theme;
  localStorage.setItem('aether-learning-theme', theme); event.currentTarget.setAttribute('aria-pressed', String(theme === 'light'));
});
document.querySelector('#density-toggle').addEventListener('click', event => {
  const compact = document.body.classList.toggle('compact'); event.currentTarget.setAttribute('aria-pressed', String(compact));
  localStorage.setItem('aether-learning-density', compact ? 'compact' : 'comfortable');
});
window.addEventListener('scroll', () => {
  const range = document.documentElement.scrollHeight - innerHeight;
  document.querySelector('#reading-progress').style.width = `${range > 0 ? scrollY / range * 100 : 0}%`;
}, { passive: true });
setInterval(() => {
  if (document.visibilityState !== 'visible' || activeView !== 'reader') return;
  const day = dayKey(); userData.minutes[day] = (userData.minutes[day] || 0) + 1; saveUserData();
}, 60000);

async function initialize() {
  initializeUserData();
  const today = dayKey(); if (!userData.visits.includes(today)) userData.visits.push(today); saveUserData();
  document.documentElement.dataset.theme = localStorage.getItem('aether-learning-theme') || 'dark';
  if (localStorage.getItem('aether-learning-density') === 'compact') document.body.classList.add('compact');
  try {
    const response = await fetch(new URL('manifest.json', learningBase)); if (!response.ok) throw new Error('Generated content index unavailable.');
    manifest = await response.json(); documents = manifest.documents || []; directories = manifest.directories || [];
    for (const item of documents) documentsByPath.set(item.path, item);
    createNavigationTree(); document.querySelector('#note-count').textContent = `${documents.length} NOTES`;
    document.querySelector('#due-count').textContent = dueCards().length || '';
    const route = parseRoute(); if (route.path === 'index.md') renderDashboard(); else await openDocument(route.path, route.fragment);
  } catch (error) { article.replaceChildren(el('p', 'error-state', `${error.message} GitHub Actions creates this index automatically from Learning Markdown files.`)); }
}
initialize();

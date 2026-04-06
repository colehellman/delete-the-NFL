/* global globalThis, chrome */
const DeleteTheNFL = globalThis.DeleteTheNFL || (globalThis.DeleteTheNFL = {});

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

/** @type {import('../shared/storage.js').Profile[]} */
let _profiles = [];
/** @type {string|null} Selected profile id */
let _selectedId = null;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function _notifyBackground() {
  chrome.runtime.sendMessage({ type: 'PROFILES_UPDATED' }).catch(() => {
    // background may not be running — safe to ignore
  });
}

function _showSaveIndicator() {
  const el = document.getElementById('save-indicator');
  if (!el) return;
  el.classList.add('visible');
  clearTimeout(el._hideTimer);
  el._hideTimer = setTimeout(() => el.classList.remove('visible'), 1500);
}

async function _save(profile) {
  await DeleteTheNFL.storage.saveProfile(profile);
  _notifyBackground();
  _showSaveIndicator();
}

function _generateId(name) {
  return name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') || `profile-${Date.now()}`;
}

/** Remove all child nodes from an element (safe alternative to innerHTML = ''). */
function _clearChildren(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

function _textNode(str) {
  return document.createTextNode(str);
}

// ---------------------------------------------------------------------------
// Render: profile sidebar
// ---------------------------------------------------------------------------

function _renderSidebar() {
  const sidebar = document.getElementById('profile-list');
  _clearChildren(sidebar);

  const heading = document.createElement('div');
  heading.className = 'sidebar-heading';
  heading.textContent = 'Profiles';
  sidebar.appendChild(heading);

  const ul = document.createElement('ul');
  ul.className = 'sidebar-profile-list';

  if (_profiles.length === 0) {
    const li = document.createElement('li');
    li.style.cssText = 'padding: 20px 16px; color: #a0aec0; font-size: 13px; text-align: center;';
    li.textContent = 'No profiles yet';
    ul.appendChild(li);
  } else {
    for (const profile of _profiles) {
      const li = document.createElement('li');
      li.className = 'sidebar-profile-item' + (profile.id === _selectedId ? ' active' : '');
      li.dataset.id = profile.id;

      const dot = document.createElement('span');
      dot.className = 'status-dot' + (profile.enabled ? ' enabled' : '');

      const name = document.createElement('span');
      name.className = 'profile-item-name';
      name.textContent = profile.name;

      li.appendChild(dot);
      li.appendChild(name);

      li.addEventListener('click', () => {
        _selectedId = profile.id;
        _renderSidebar();
        _renderEditor();
      });

      ul.appendChild(li);
    }
  }

  sidebar.appendChild(ul);

  const addWrap = document.createElement('div');
  addWrap.className = 'sidebar-add-btn';
  const addBtn = document.createElement('button');
  addBtn.className = 'btn-add-profile';
  addBtn.textContent = '+ Add Profile';
  addBtn.addEventListener('click', _handleAddProfile);
  addWrap.appendChild(addBtn);
  sidebar.appendChild(addWrap);
}

// ---------------------------------------------------------------------------
// Render: main editor
// ---------------------------------------------------------------------------

function _renderEditor() {
  const editor = document.getElementById('profile-editor');
  _clearChildren(editor);

  const profile = _profiles.find((p) => p.id === _selectedId);

  if (!profile) {
    const emptyState = document.createElement('div');
    emptyState.className = 'empty-state';

    const emptyTitle = document.createElement('div');
    emptyTitle.className = 'empty-state-title';
    emptyTitle.textContent = 'No profile selected';

    const emptyBody = document.createElement('div');
    emptyBody.className = 'empty-state-body';
    emptyBody.textContent = 'Select a profile on the left, or click "Add Profile" to create one.';

    emptyState.appendChild(emptyTitle);
    emptyState.appendChild(emptyBody);
    editor.appendChild(emptyState);
    return;
  }

  // ----- Header -----
  const header = document.createElement('div');
  header.className = 'editor-header';

  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.className = 'editor-name-input';
  nameInput.value = profile.name;
  nameInput.setAttribute('aria-label', 'Profile name');
  nameInput.addEventListener('change', async () => {
    profile.name = nameInput.value.trim() || profile.name;
    nameInput.value = profile.name;
    await _save(profile);
    _renderSidebar();
  });

  const controls = document.createElement('div');
  controls.className = 'editor-header-controls';

  const enableLabel = document.createElement('span');
  enableLabel.className = 'editor-header-label';
  enableLabel.textContent = 'Enabled';

  const toggleWrap = document.createElement('label');
  toggleWrap.className = 'toggle';
  toggleWrap.setAttribute('aria-label', 'Toggle profile enabled');

  const toggleInput = document.createElement('input');
  toggleInput.type = 'checkbox';
  toggleInput.checked = !!profile.enabled;
  toggleInput.addEventListener('change', async () => {
    profile.enabled = toggleInput.checked;
    await _save(profile);
    _renderSidebar();
  });

  const toggleTrack = document.createElement('span');
  toggleTrack.className = 'toggle-track';

  toggleWrap.appendChild(toggleInput);
  toggleWrap.appendChild(toggleTrack);

  const saveInd = document.createElement('span');
  saveInd.id = 'save-indicator';
  saveInd.className = 'save-indicator';
  saveInd.textContent = 'Saved';

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'btn-delete-profile';
  deleteBtn.textContent = 'Delete';
  deleteBtn.addEventListener('click', () => _handleDeleteProfile(profile));

  controls.appendChild(enableLabel);
  controls.appendChild(toggleWrap);
  controls.appendChild(saveInd);
  controls.appendChild(deleteBtn);

  header.appendChild(nameInput);
  header.appendChild(controls);
  editor.appendChild(header);

  // ----- Keywords section -----
  editor.appendChild(_buildKeywordsSection(profile));

  // ----- Site Rules section -----
  editor.appendChild(_buildSiteRulesSection(profile));

  // ----- Whitelist section -----
  editor.appendChild(_buildWhitelistSection(profile));
}

// ---------------------------------------------------------------------------
// Keywords section
// ---------------------------------------------------------------------------

function _buildKeywordsSection(profile) {
  const section = document.createElement('div');
  section.className = 'editor-section';

  const title = document.createElement('div');
  title.className = 'section-title';
  title.textContent = 'Keywords';
  section.appendChild(title);

  const body = document.createElement('div');
  body.className = 'section-body';

  const chipList = document.createElement('div');
  chipList.className = 'chip-list';

  const renderChips = () => {
    _clearChildren(chipList);
    if (profile.keywords.length === 0) {
      const empty = document.createElement('span');
      empty.style.cssText = 'font-size:13px; color:#a0aec0;';
      empty.textContent = 'No keywords yet';
      chipList.appendChild(empty);
      return;
    }
    for (let i = 0; i < profile.keywords.length; i++) {
      const kw = profile.keywords[i];
      const chip = document.createElement('span');
      chip.className = 'chip chip-keyword' + (kw.requireContext ? ' context-required' : '');
      chip.title = kw.requireContext ? 'Context required' : 'Always matches';

      const termText = document.createElement('span');
      termText.textContent = kw.term;
      chip.appendChild(termText);

      if (kw.requireContext) {
        const badge = document.createElement('span');
        badge.className = 'chip-context-badge';
        badge.textContent = 'ctx';
        chip.appendChild(badge);
      }

      const removeBtn = document.createElement('button');
      removeBtn.className = 'chip-remove';
      removeBtn.setAttribute('aria-label', `Remove keyword ${kw.term}`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', async () => {
        profile.keywords.splice(i, 1);
        await _save(profile);
        renderChips();
      });

      chip.appendChild(removeBtn);
      chipList.appendChild(chip);
    }
  };

  renderChips();
  body.appendChild(chipList);

  // Add form
  const addForm = document.createElement('div');
  addForm.className = 'add-form add-form-row';

  const termInput = document.createElement('input');
  termInput.type = 'text';
  termInput.className = 'input-text input-keyword';
  termInput.placeholder = 'Keyword or phrase\u2026';

  const ctxLabel = document.createElement('label');
  ctxLabel.className = 'checkbox-label';

  const ctxCheck = document.createElement('input');
  ctxCheck.type = 'checkbox';

  ctxLabel.appendChild(ctxCheck);
  ctxLabel.appendChild(_textNode(' Context required'));

  const addBtn = document.createElement('button');
  addBtn.className = 'btn btn-primary btn-icon';
  addBtn.textContent = 'Add';

  const doAdd = async () => {
    const term = termInput.value.trim();
    if (!term) return;
    profile.keywords.push({ term, requireContext: ctxCheck.checked });
    await _save(profile);
    termInput.value = '';
    ctxCheck.checked = false;
    termInput.focus();
    renderChips();
  };

  addBtn.addEventListener('click', doAdd);
  termInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doAdd();
  });

  addForm.appendChild(termInput);
  addForm.appendChild(ctxLabel);
  addForm.appendChild(addBtn);

  body.appendChild(addForm);
  section.appendChild(body);
  return section;
}

// ---------------------------------------------------------------------------
// Site Rules section
// ---------------------------------------------------------------------------

function _buildSiteRulesSection(profile) {
  const section = document.createElement('div');
  section.className = 'editor-section';

  const title = document.createElement('div');
  title.className = 'section-title';
  title.textContent = 'Site Rules';
  section.appendChild(title);

  const body = document.createElement('div');
  body.className = 'section-body';

  const ruleList = document.createElement('ul');
  ruleList.className = 'site-rule-list';

  const renderRules = () => {
    _clearChildren(ruleList);
    if (profile.siteRules.length === 0) {
      const li = document.createElement('li');
      li.style.cssText = 'font-size:13px; color:#a0aec0; margin-bottom:10px;';
      li.textContent = 'No site rules yet';
      ruleList.appendChild(li);
      return;
    }

    for (let i = 0; i < profile.siteRules.length; i++) {
      const rule = profile.siteRules[i];
      const li = document.createElement('li');
      li.className = 'site-rule-item';

      // Header row
      const ruleHeader = document.createElement('div');
      ruleHeader.className = 'site-rule-header';

      const domainSpan = document.createElement('span');
      domainSpan.className = 'site-rule-domain';
      domainSpan.textContent = rule.domain;

      const count = document.createElement('span');
      count.className = 'site-rule-count';
      count.textContent = `${rule.selectors.length} selector${rule.selectors.length !== 1 ? 's' : ''}`;

      const removeRuleBtn = document.createElement('button');
      removeRuleBtn.className = 'btn-remove-rule';
      removeRuleBtn.textContent = 'Remove';
      removeRuleBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        profile.siteRules.splice(i, 1);
        await _save(profile);
        renderRules();
      });

      const toggleIcon = document.createElement('span');
      toggleIcon.className = 'site-rule-toggle-icon';
      toggleIcon.textContent = '\u25be';

      ruleHeader.appendChild(domainSpan);
      ruleHeader.appendChild(count);
      ruleHeader.appendChild(removeRuleBtn);
      ruleHeader.appendChild(toggleIcon);

      ruleHeader.addEventListener('click', () => {
        li.classList.toggle('expanded');
      });

      // Selectors body
      const selectorBody = document.createElement('div');
      selectorBody.className = 'site-rule-selectors';

      const selList = document.createElement('ul');
      selList.className = 'site-rule-selectors-list';

      const renderSelectors = () => {
        _clearChildren(selList);
        for (let j = 0; j < rule.selectors.length; j++) {
          const selRow = document.createElement('li');
          selRow.className = 'site-rule-selector-row';

          const selText = document.createElement('span');
          selText.className = 'site-rule-selector-text';
          selText.textContent = rule.selectors[j];

          const removeSelBtn = document.createElement('button');
          removeSelBtn.className = 'btn-remove-selector';
          removeSelBtn.setAttribute('aria-label', `Remove selector`);
          removeSelBtn.textContent = '×';
          removeSelBtn.addEventListener('click', async () => {
            rule.selectors.splice(j, 1);
            await _save(profile);
            count.textContent = `${rule.selectors.length} selector${rule.selectors.length !== 1 ? 's' : ''}`;
            renderSelectors();
          });

          selRow.appendChild(selText);
          selRow.appendChild(removeSelBtn);
          selList.appendChild(selRow);
        }
      };

      renderSelectors();

      // Add selector form
      const addSelForm = document.createElement('div');
      addSelForm.className = 'add-selector-form';

      const selInput = document.createElement('input');
      selInput.type = 'text';
      selInput.className = 'input-selector input-text';
      selInput.placeholder = 'CSS selector\u2026';

      const addSelBtn = document.createElement('button');
      addSelBtn.className = 'btn btn-primary btn-icon';
      addSelBtn.textContent = 'Add';

      const doAddSel = async () => {
        const sel = selInput.value.trim();
        if (!sel) return;
        rule.selectors.push(sel);
        await _save(profile);
        selInput.value = '';
        selInput.focus();
        count.textContent = `${rule.selectors.length} selector${rule.selectors.length !== 1 ? 's' : ''}`;
        renderSelectors();
      };

      addSelBtn.addEventListener('click', doAddSel);
      selInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') doAddSel();
      });

      addSelForm.appendChild(selInput);
      addSelForm.appendChild(addSelBtn);

      selectorBody.appendChild(selList);
      selectorBody.appendChild(addSelForm);

      li.appendChild(ruleHeader);
      li.appendChild(selectorBody);
      ruleList.appendChild(li);
    }
  };

  renderRules();
  body.appendChild(ruleList);

  // Add rule form
  const addRuleLabel = document.createElement('div');
  addRuleLabel.style.cssText =
    'font-size:12px; font-weight:600; color:#718096; margin-bottom:8px; text-transform:uppercase; letter-spacing:0.4px;';
  addRuleLabel.textContent = 'Add Rule';
  body.appendChild(addRuleLabel);

  const addForm = document.createElement('div');
  addForm.className = 'add-form';
  addForm.style.flexDirection = 'column';

  const domainInput = document.createElement('input');
  domainInput.type = 'text';
  domainInput.className = 'input-text input-domain';
  domainInput.placeholder = 'example.com';

  const selTextarea = document.createElement('textarea');
  selTextarea.className = 'input-selectors';
  selTextarea.placeholder = 'CSS selectors, one per line\u2026\ne.g. .nfl-widget\na[href*="/nfl/"]';

  const addRuleBtn = document.createElement('button');
  addRuleBtn.className = 'btn btn-primary btn-icon';
  addRuleBtn.style.alignSelf = 'flex-start';
  addRuleBtn.textContent = 'Add Rule';

  addRuleBtn.addEventListener('click', async () => {
    const domain = domainInput.value.trim();
    if (!domain) {
      domainInput.focus();
      return;
    }
    const selectors = selTextarea.value
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    profile.siteRules.push({ domain, selectors });
    await _save(profile);
    domainInput.value = '';
    selTextarea.value = '';
    domainInput.focus();
    renderRules();
  });

  addForm.appendChild(domainInput);
  addForm.appendChild(selTextarea);
  addForm.appendChild(addRuleBtn);

  body.appendChild(addForm);
  section.appendChild(body);
  return section;
}

// ---------------------------------------------------------------------------
// Whitelist section
// ---------------------------------------------------------------------------

function _buildWhitelistSection(profile) {
  const section = document.createElement('div');
  section.className = 'editor-section';

  const title = document.createElement('div');
  title.className = 'section-title';
  title.textContent = 'Domain Whitelist';
  section.appendChild(title);

  const body = document.createElement('div');
  body.className = 'section-body';

  const chipList = document.createElement('div');
  chipList.className = 'chip-list';

  const renderChips = () => {
    _clearChildren(chipList);
    const whitelist = profile.whitelist || [];
    if (whitelist.length === 0) {
      const empty = document.createElement('span');
      empty.style.cssText = 'font-size:13px; color:#a0aec0;';
      empty.textContent = 'No whitelisted domains';
      chipList.appendChild(empty);
      return;
    }
    for (let i = 0; i < whitelist.length; i++) {
      const domain = whitelist[i];
      const chip = document.createElement('span');
      chip.className = 'chip chip-domain';

      const text = document.createElement('span');
      text.textContent = domain;

      const removeBtn = document.createElement('button');
      removeBtn.className = 'chip-remove';
      removeBtn.setAttribute('aria-label', `Remove ${domain} from whitelist`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', async () => {
        profile.whitelist.splice(i, 1);
        await _save(profile);
        renderChips();
      });

      chip.appendChild(text);
      chip.appendChild(removeBtn);
      chipList.appendChild(chip);
    }
  };

  renderChips();
  body.appendChild(chipList);

  const addForm = document.createElement('div');
  addForm.className = 'add-form add-form-row';

  const domainInput = document.createElement('input');
  domainInput.type = 'text';
  domainInput.className = 'input-text input-domain';
  domainInput.placeholder = 'example.com';

  const addBtn = document.createElement('button');
  addBtn.className = 'btn btn-primary btn-icon';
  addBtn.textContent = 'Add';

  const doAdd = async () => {
    const domain = domainInput.value.trim();
    if (!domain) return;
    if (!profile.whitelist) profile.whitelist = [];
    if (!profile.whitelist.includes(domain)) {
      profile.whitelist.push(domain);
      await _save(profile);
    }
    domainInput.value = '';
    domainInput.focus();
    renderChips();
  };

  addBtn.addEventListener('click', doAdd);
  domainInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doAdd();
  });

  addForm.appendChild(domainInput);
  addForm.appendChild(addBtn);

  body.appendChild(addForm);
  section.appendChild(body);
  return section;
}

// ---------------------------------------------------------------------------
// Profile actions
// ---------------------------------------------------------------------------

async function _handleAddProfile() {
  const name = window.prompt('New profile name:');
  if (!name || !name.trim()) return;

  const trimmed = name.trim();
  let id = _generateId(trimmed);

  // Ensure unique id
  const existingIds = new Set(_profiles.map((p) => p.id));
  let counter = 2;
  const baseId = id;
  while (existingIds.has(id)) {
    id = `${baseId}-${counter++}`;
  }

  const profile = {
    id,
    name: trimmed,
    enabled: true,
    keywords: [],
    contextKeywords: [],
    siteRules: [],
    whitelist: [],
  };

  await DeleteTheNFL.storage.saveProfile(profile);
  _profiles = await DeleteTheNFL.storage.getAllProfiles();
  _selectedId = profile.id;
  _renderSidebar();
  _renderEditor();
}

async function _handleDeleteProfile(profile) {
  const confirmed = window.confirm(`Delete profile "${profile.name}"? This cannot be undone.`);
  if (!confirmed) return;

  await DeleteTheNFL.storage.deleteProfile(profile.id);
  _profiles = await DeleteTheNFL.storage.getAllProfiles();

  if (_selectedId === profile.id) {
    _selectedId = _profiles.length > 0 ? _profiles[0].id : null;
  }

  _notifyBackground();
  _renderSidebar();
  _renderEditor();
}

// ---------------------------------------------------------------------------
// Import / Export / Reset
// ---------------------------------------------------------------------------

function _handleExport() {
  const data = JSON.stringify(_profiles, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'delete-the-nfl-profiles.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function _handleImportClick() {
  document.getElementById('import-file').click();
}

async function _handleImportFile(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  const text = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (_err) {
    window.alert('Import failed: invalid JSON.');
    return;
  }

  // Accept array of profiles or a plain object map
  let profiles;
  if (Array.isArray(parsed)) {
    profiles = parsed;
  } else if (parsed && typeof parsed === 'object') {
    profiles = Object.values(parsed);
  } else {
    window.alert('Import failed: unexpected data format.');
    return;
  }

  // Basic validation — reject anything without required fields
  for (const p of profiles) {
    if (!p.id || !p.name) {
      window.alert('Import failed: one or more profiles are missing required fields (id, name).');
      return;
    }
  }

  const confirmed = window.confirm(
    `Import ${profiles.length} profile(s)? This will replace all existing profiles.`
  );
  if (!confirmed) return;

  for (const profile of profiles) {
    await DeleteTheNFL.storage.saveProfile(profile);
  }

  _profiles = await DeleteTheNFL.storage.getAllProfiles();
  _selectedId = _profiles.length > 0 ? _profiles[0].id : null;
  _notifyBackground();
  _renderSidebar();
  _renderEditor();

  // Reset file input so same file can be re-imported
  e.target.value = '';
}

async function _handleReset() {
  const confirmed = window.confirm(
    'Reset all profiles to defaults? This will remove any custom profiles and restore the default NFL profile.'
  );
  if (!confirmed) return;

  await DeleteTheNFL.storage.resetToDefaults();
  _profiles = await DeleteTheNFL.storage.getAllProfiles();
  _selectedId = _profiles.length > 0 ? _profiles[0].id : null;
  _notifyBackground();
  _renderSidebar();
  _renderEditor();
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

async function _init() {
  // Wire footer buttons
  document.getElementById('btn-export').addEventListener('click', _handleExport);
  document.getElementById('btn-import').addEventListener('click', _handleImportClick);
  document.getElementById('import-file').addEventListener('change', _handleImportFile);
  document.getElementById('btn-reset').addEventListener('click', _handleReset);

  // Load profiles
  _profiles = await DeleteTheNFL.storage.getAllProfiles();
  _selectedId = _profiles.length > 0 ? _profiles[0].id : null;

  _renderSidebar();
  _renderEditor();
}

document.addEventListener('DOMContentLoaded', _init);

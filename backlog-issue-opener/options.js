/** @type {{ id: string, name: string, url: string }[]} */
let domains = [];
let editingId = null;

document.addEventListener('DOMContentLoaded', async () => {
  await loadDomains();

  document.getElementById('add-btn').addEventListener('click', addDomain);
  document.getElementById('edit-cancel').addEventListener('click', closeModal);
  document.getElementById('edit-save').addEventListener('click', saveEdit);

  // Keyboard navigation for add form
  document.getElementById('domain-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('domain-url').focus();
  });
  document.getElementById('domain-url').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addDomain();
  });

  // Close modal on backdrop click
  document.getElementById('edit-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });

  // Close modal with Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.getElementById('edit-modal').classList.contains('hidden')) {
      closeModal();
    }
  });
});

async function loadDomains() {
  const { domains: saved = [] } = await chrome.storage.sync.get('domains');
  domains = saved;
  renderDomains();
}

function renderDomains() {
  const list = document.getElementById('domains-list');
  const noMsg = document.getElementById('no-domains-msg');

  list.innerHTML = '';

  if (domains.length === 0) {
    noMsg.classList.remove('hidden');
    return;
  }

  noMsg.classList.add('hidden');

  domains.forEach((domain) => {
    const item = document.createElement('div');
    item.className = 'domain-item';
    item.dataset.id = domain.id;

    item.innerHTML = `
      <div class="domain-info">
        <div class="domain-item-name">${escapeHtml(domain.name)}</div>
        <div class="domain-item-url">${escapeHtml(domain.url)}</div>
      </div>
      <div class="domain-actions">
        <button class="btn btn-edit" data-action="edit" data-id="${domain.id}">編集</button>
        <button class="btn btn-danger" data-action="delete" data-id="${domain.id}">削除</button>
      </div>
    `;

    item.querySelector('[data-action="edit"]').addEventListener('click', () => openEditModal(domain.id));
    item.querySelector('[data-action="delete"]').addEventListener('click', () => deleteDomain(domain.id));

    list.appendChild(item);
  });
}

async function addDomain() {
  const nameInput = document.getElementById('domain-name');
  const urlInput = document.getElementById('domain-url');
  const errorEl = document.getElementById('add-error');
  const successEl = document.getElementById('add-success');

  hideAlert(successEl);

  const name = nameInput.value.trim();
  const rawUrl = urlInput.value.trim().replace(/\/+$/, '');

  const { error, url } = normalizeAndValidate(name, rawUrl);
  if (error) {
    showAlert(errorEl, error);
    return;
  }

  hideAlert(errorEl);

  const newDomain = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    url,
  };

  domains.push(newDomain);
  await saveDomains();

  nameInput.value = '';
  urlInput.value = '';
  nameInput.focus();

  renderDomains();
  showAlert(successEl, `「${name}」を追加しました。`);
}

function openEditModal(id) {
  const domain = domains.find((d) => d.id === id);
  if (!domain) return;

  editingId = id;
  document.getElementById('edit-name').value = domain.name;
  document.getElementById('edit-url').value = domain.url;
  hideAlert(document.getElementById('edit-error'));

  const modal = document.getElementById('edit-modal');
  modal.classList.remove('hidden');
  document.getElementById('edit-name').focus();
}

function closeModal() {
  editingId = null;
  document.getElementById('edit-modal').classList.add('hidden');
}

async function saveEdit() {
  const nameInput = document.getElementById('edit-name');
  const urlInput = document.getElementById('edit-url');
  const errorEl = document.getElementById('edit-error');

  const name = nameInput.value.trim();
  const rawUrl = urlInput.value.trim().replace(/\/+$/, '');

  const { error, url } = normalizeAndValidate(name, rawUrl);
  if (error) {
    showAlert(errorEl, error);
    return;
  }

  const index = domains.findIndex((d) => d.id === editingId);
  if (index !== -1) {
    domains[index] = { ...domains[index], name, url };
    await saveDomains();
    renderDomains();
  }

  closeModal();
}

async function deleteDomain(id) {
  const domain = domains.find((d) => d.id === id);
  if (!domain) return;

  if (!confirm(`「${domain.name}」を削除しますか？\nこの操作は取り消せません。`)) return;

  domains = domains.filter((d) => d.id !== id);
  await saveDomains();
  renderDomains();
}

async function saveDomains() {
  await chrome.storage.sync.set({ domains });
}

/**
 * Validate and normalize a domain entry.
 * Returns { url, error } where error is null on success.
 */
function normalizeAndValidate(name, rawUrl) {
  if (!name) return { error: '名前を入力してください。' };
  if (!rawUrl) return { error: 'Backlog URLを入力してください。' };

  // Auto-prepend https:// if missing
  let url = rawUrl;
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }

  try {
    const parsed = new URL(url);
    // Strip path/query/hash — we only want the origin
    url = parsed.origin;
  } catch {
    return { error: '有効なURLを入力してください（例: https://yourspace.backlog.com）。' };
  }

  return { url, error: null };
}

function showAlert(el, msg) {
  el.textContent = msg;
  el.classList.remove('hidden');
}

function hideAlert(el) {
  el.textContent = '';
  el.classList.add('hidden');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

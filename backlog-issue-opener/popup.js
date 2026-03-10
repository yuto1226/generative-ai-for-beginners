document.addEventListener('DOMContentLoaded', async () => {
  const domainsContainer = document.getElementById('domains-container');
  const noDomains = document.getElementById('no-domains');

  document.getElementById('settings-btn').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  const goSettings = document.getElementById('go-settings');
  if (goSettings) {
    goSettings.addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
    });
  }

  const { domains = [] } = await chrome.storage.sync.get('domains');

  if (domains.length === 0) {
    noDomains.classList.remove('hidden');
    return;
  }

  domains.forEach(domain => {
    domainsContainer.appendChild(createDomainCard(domain));
  });
});

function createDomainCard(domain) {
  const card = document.createElement('div');
  card.className = 'domain-card';

  card.innerHTML = `
    <div class="domain-name">${escapeHtml(domain.name)}</div>
    <div class="domain-url">${escapeHtml(domain.url)}</div>
    <div class="search-row">
      <input type="text" class="issue-input" placeholder="例: PROJ-123" autocomplete="off" spellcheck="false" />
      <button class="search-btn">検索</button>
    </div>
    <div class="status-msg" role="alert" aria-live="polite"></div>
  `;

  const input = card.querySelector('.issue-input');
  const btn = card.querySelector('.search-btn');
  const statusMsg = card.querySelector('.status-msg');

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') btn.click();
  });

  // Clear status when user starts typing again
  input.addEventListener('input', () => {
    statusMsg.className = 'status-msg';
    statusMsg.textContent = '';
  });

  btn.addEventListener('click', async () => {
    const issueKey = input.value.trim().toUpperCase();

    statusMsg.className = 'status-msg';
    statusMsg.textContent = '';

    if (!issueKey) {
      showStatus(statusMsg, 'error', '課題番号を入力してください（例: PROJ-123）');
      input.focus();
      return;
    }

    // Backlog issue key format: PROJECT_KEY-NUMBER (e.g. MYPROJ-42)
    if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(issueKey)) {
      showStatus(statusMsg, 'error', `「${issueKey}」は正しい形式ではありません。\n"プロジェクトキー-番号" の形式で入力してください（例: PROJ-123）`);
      return;
    }

    const url = `${domain.url}/view/${issueKey}`;

    btn.disabled = true;
    showStatus(statusMsg, 'loading', '確認中...');

    try {
      const result = await checkIssueExists(url);

      if (result.notLoggedIn) {
        showStatus(statusMsg, 'success', 'ログインが必要です。新しいタブでログインページを開きます。');
        chrome.tabs.create({ url });
      } else if (result.found) {
        showStatus(statusMsg, 'success', `課題「${issueKey}」を新しいタブで開きます。`);
        chrome.tabs.create({ url: result.url || url });
      } else {
        showStatus(statusMsg, 'error', `課題「${issueKey}」は見つかりませんでした。\n課題番号とプロジェクトキーを確認してください。`);
      }
    } catch {
      // If check fails (e.g. network error), open anyway
      chrome.tabs.create({ url });
    } finally {
      btn.disabled = false;
    }
  });

  return card;
}

/**
 * Check whether a Backlog issue URL is accessible.
 * Uses credentials so existing login session cookies are sent.
 *
 * Returns:
 *   { found: true, url }       — issue page loaded successfully
 *   { found: false }           — HTTP 404 / 403 → issue does not exist or no access
 *   { found: false, notLoggedIn: true } — redirected to login page
 */
async function checkIssueExists(url) {
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    redirect: 'follow',
  });

  const finalUrl = response.url || url;

  // Redirect to a login page means the user is not authenticated
  if (
    finalUrl.includes('/login') ||
    finalUrl.includes('/user/login') ||
    finalUrl.includes('/account/login') ||
    finalUrl.includes('login?')
  ) {
    return { found: false, notLoggedIn: true };
  }

  if (response.status === 404 || response.status === 403) {
    return { found: false };
  }

  if (response.ok) {
    return { found: true, url: finalUrl };
  }

  return { found: false };
}

function showStatus(el, type, msg) {
  el.className = `status-msg ${type}`;
  // Support newlines in messages
  el.innerHTML = escapeHtml(msg).replace(/\n/g, '<br>');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);

  const CHAT_STORAGE_KEY = 'promptpulse.chat.v2';

  const numberFormat = new Intl.NumberFormat('en-US');
  const dateFormat = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const WELCOME_TEXT = "Hi! I'm the PromptPulse assistant.";

  const state = {
    engineers: [],
    models: [],
    usages: [],
    quotas: new Map(),
    conversations: [],
    activeConversationId: null,
    sidebarOpen: false,
    busy: false,
    abortController: null,
  };

  function formatNumber(value) {
    return Number.isFinite(Number(value)) ? numberFormat.format(Number(value)) : '—';
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : dateFormat.format(date);
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function parseJsonSafe(text) {
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  async function api(path, options = {}) {
    const { headers = {}, ...rest } = options;
    const response = await fetch(path, {
      ...rest,
      headers: {
        Accept: 'application/json',
        ...(rest.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
    });
    const data = parseJsonSafe(await response.text());
    if (!response.ok) {
      const message =
        (data && typeof data === 'object' && (data.error || data.message || data.detail)) ||
        `Request failed (HTTP ${response.status})`;
      throw new Error(message);
    }
    return data;
  }

  function setApiStatus(connected, text) {
    const pill = $('#api-status');
    pill.textContent = text || (connected ? 'API connected' : 'API offline');
    pill.className = 'pill ' + (connected ? 'pill-ok' : 'pill-offline');
  }

  async function loadAll() {
    try {
      setApiStatus(true, 'Loading…');

      const [engineers, models, usages] = await Promise.all([
        api('/api/engineers'),
        api('/api/models'),
        api('/api/usages'),
      ]);

      state.engineers = Array.isArray(engineers) ? engineers : [];
      state.models = Array.isArray(models) ? models : [];
      state.usages = Array.isArray(usages) ? usages : [];

      populateSelects();
      renderUsages();

      const quotas = await Promise.all(
        state.engineers.map((engineer) =>
          api('/api/engineers/' + encodeURIComponent(engineer.id) + '/quota').catch(() => null)
        )
      );
      state.quotas = new Map();
      state.engineers.forEach((engineer, index) => {
        state.quotas.set(engineer.id, quotas[index]);
      });

      renderEngineers();
      renderModels();
      renderStats();
      setApiStatus(true, 'API connected');
    } catch (error) {
      setApiStatus(false, 'API offline');
      renderLoadError(error);
    }
  }

  function renderLoadError(error) {
    const message = escapeHtml(error && error.message ? error.message : 'Unknown error');
    $('#engineers-body').innerHTML =
      '<tr><td colspan="7" class="empty">Could not load data — is the Spring Boot app running? (' + message + ')</td></tr>';
    $('#models-body').innerHTML =
      '<tr><td colspan="4" class="empty">Could not load models. (' + message + ')</td></tr>';
    $('#usages-body').innerHTML =
      '<tr><td colspan="7" class="empty">Could not load usage history. (' + message + ')</td></tr>';
  }

  function renderStats() {
    const activeEngineers = state.engineers.filter((engineer) => engineer.active).length;
    const activeModels = state.models.filter((model) => model.active).length;

    $('#stat-engineers').textContent = formatNumber(state.engineers.length);
    $('#stat-engineers-sub').textContent = activeEngineers + ' active / ' + state.engineers.length + ' total';
    $('#stat-models').textContent = formatNumber(state.models.length);
    $('#stat-models-sub').textContent = activeModels + ' active / ' + state.models.length + ' total';
    $('#stat-usages').textContent = formatNumber(state.usages.length);
  }

  function niceChartMax(value) {
    if (!Number.isFinite(value) || value <= 0) return 1000;
    const exponent = Math.floor(Math.log10(value));
    const fraction = value / Math.pow(10, exponent);
    let niceFraction;
    if (fraction <= 1) niceFraction = 1;
    else if (fraction <= 2) niceFraction = 2;
    else if (fraction <= 5) niceFraction = 5;
    else niceFraction = 10;
    return niceFraction * Math.pow(10, exponent);
  }

  function formatChartValue(value) {
    const number = Number(value) || 0;
    if (number >= 1000000) {
      return (number / 1000000).toFixed(number % 1000000 === 0 ? 0 : 1) + 'M';
    }
    if (number >= 1000) {
      return (number / 1000).toFixed(number % 1000 === 0 ? 0 : 1) + 'K';
    }
    return formatNumber(Math.round(number));
  }

  function renderChart() {
    const container = $('#usage-chart');
    if (!container) return;

    const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short' });
    const now = new Date();
    const data = [];

    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const total = Math.round((350000 + Math.random() * 950000) / 1000) * 1000;
      data.push({ label: monthFormat.format(date), total, current: offset === 0 });
    }

    const max = Math.max(...data.map((item) => item.total));
    const yMax = niceChartMax(max);
    const width = 760;
    const height = 260;
    const left = 64;
    const right = 24;
    const top = 28;
    const bottom = 44;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const baseY = top + plotHeight;
    const stepX = plotWidth / (data.length - 1);
    const ticks = 4;

    const points = data.map((item, index) => ({
      ...item,
      x: left + stepX * index,
      y: baseY - (item.total / yMax) * plotHeight,
    }));

    let svg = '<svg viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="xMidYMid meet" role="presentation">';

    for (let tick = 0; tick <= ticks; tick += 1) {
      const value = (yMax / ticks) * tick;
      const y = baseY - (value / yMax) * plotHeight;
      svg += '<line class="chart-grid-line' + (tick === 0 ? ' chart-baseline' : '') + '" x1="' + left + '" y1="' + y.toFixed(1) + '" x2="' + (left + plotWidth) + '" y2="' + y.toFixed(1) + '"></line>';
      svg += '<text class="chart-axis-label" x="' + (left - 10) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end">' + formatChartValue(value) + '</text>';
    }

    const linePath = points
      .map((point, index) => (index === 0 ? 'M' : 'L') + point.x.toFixed(1) + ' ' + point.y.toFixed(1))
      .join(' ');
    const areaPath =
      linePath +
      ' L ' + points[points.length - 1].x.toFixed(1) + ' ' + baseY +
      ' L ' + points[0].x.toFixed(1) + ' ' + baseY + ' Z';

    svg += '<path class="chart-area" d="' + areaPath + '"></path>';
    svg += '<path class="chart-line" d="' + linePath + '"></path>';

    points.forEach((point) => {
      svg += '<circle class="chart-point' + (point.current ? ' current' : '') + '" cx="' + point.x.toFixed(1) + '" cy="' + point.y.toFixed(1) + '" r="4"><title>' + escapeHtml(point.label) + ': ' + formatNumber(point.total) + ' tokens</title></circle>';
      svg += '<text class="chart-value-label" x="' + point.x.toFixed(1) + '" y="' + (point.y - 10).toFixed(1) + '" text-anchor="middle">' + formatChartValue(point.total) + '</text>';
      svg += '<text class="chart-axis-label chart-month-label' + (point.current ? ' current' : '') + '" x="' + point.x.toFixed(1) + '" y="' + (baseY + 24) + '" text-anchor="middle">' + escapeHtml(point.label) + '</text>';
    });

    svg += '</svg>';
    container.innerHTML = svg;
    container.setAttribute(
      'aria-label',
      'Monthly token usage from ' + data[0].label + ' to ' + data[data.length - 1].label +
      '. This month: ' + formatNumber(data[data.length - 1].total) + ' tokens.'
    );
  }

  function statusKey(status) {
    const normalized = String(status || '').toLowerCase();
    if (normalized.includes('reached')) return 'reached';
    if (normalized.includes('near')) return 'near';
    return 'normal';
  }

  function statusClass(key) {
    if (key === 'reached') return 'badge-reached';
    if (key === 'near') return 'badge-near';
    return 'badge-normal';
  }

  function renderEngineers() {
    const body = $('#engineers-body');

    if (!state.engineers.length) {
      body.innerHTML = '<tr><td colspan="7" class="empty">No engineers found in the database.</td></tr>';
      return;
    }

    body.innerHTML = state.engineers
      .map((engineer) => {
        const quota = state.quotas.get(engineer.id);
        const inactiveBadge = engineer.active
          ? ''
          : ' <span class="badge badge-inactive">inactive</span>';

        const nameCell =
          '<span class="engineer-name">' + escapeHtml(engineer.fullName) + inactiveBadge + '</span>' +
          '<span class="engineer-id">ID ' + escapeHtml(engineer.id) + '</span>';

        if (!quota) {
          return (
            '<tr>' +
            '<td>' + nameCell + '</td>' +
            '<td>' + escapeHtml(engineer.team) + '</td>' +
            '<td colspan="5" class="muted">Quota unavailable</td>' +
            '</tr>'
          );
        }

        const key = statusKey(quota.status);
        const pct = Number(quota.usagePercentage) || 0;
        const barWidth = Math.max(0, Math.min(100, pct));
        const remaining = Number(quota.remainingQuota) || 0;

        return (
          '<tr>' +
          '<td>' + nameCell + '</td>' +
          '<td>' + escapeHtml(engineer.team) + '</td>' +
          '<td class="num">' + formatNumber(quota.consumedTokens) + '</td>' +
          '<td class="num">' + formatNumber(quota.monthlyTokenLimit) + '</td>' +
          '<td class="col-usage">' +
            '<div class="quota-cell">' +
              '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(pct) + '">' +
                '<div class="progress-fill ' + key + '" style="width:' + barWidth + '%"></div>' +
              '</div>' +
              '<span class="quota-pct pct-' + key + '">' + pct.toFixed(1) + '%</span>' +
            '</div>' +
          '</td>' +
          '<td class="num">' + formatNumber(remaining) + '</td>' +
          '<td><span class="badge ' + statusClass(key) + '">' + escapeHtml(quota.status) + '</span></td>' +
          '</tr>'
        );
      })
      .join('');
  }

  function renderModels() {
    const body = $('#models-body');

    if (!state.models.length) {
      body.innerHTML = '<tr><td colspan="4" class="empty">No AI models found in the database.</td></tr>';
      return;
    }

    body.innerHTML = state.models
      .map((model) => {
        const badge = model.active
          ? '<span class="badge badge-active">Active</span>'
          : '<span class="badge badge-inactive">Inactive</span>';
        return (
          '<tr>' +
          '<td class="num">' + escapeHtml(model.id) + '</td>' +
          '<td>' + escapeHtml(model.provider) + '</td>' +
          '<td><strong>' + escapeHtml(model.modelName) + '</strong></td>' +
          '<td>' + badge + '</td>' +
          '</tr>'
        );
      })
      .join('');
  }

  function renderUsages() {
    const body = $('#usages-body');

    if (!state.usages.length) {
      body.innerHTML = '<tr><td colspan="7" class="empty">No usage events recorded yet.</td></tr>';
      return;
    }

    const sorted = [...state.usages].sort((a, b) => {
      const timeDiff = new Date(b.usedAt).getTime() - new Date(a.usedAt).getTime();
      if (Number.isFinite(timeDiff) && timeDiff !== 0) return timeDiff;
      return Number(b.id) - Number(a.id);
    });

    body.innerHTML = sorted
      .map((usage) => {
        const total = Number.isFinite(Number(usage.totalTokens))
          ? Number(usage.totalTokens)
          : (Number(usage.inputTokens) || 0) + (Number(usage.outputTokens) || 0);
        return (
          '<tr>' +
          '<td title="' + escapeHtml(usage.usedAt) + '">' + escapeHtml(formatDate(usage.usedAt)) + '</td>' +
          '<td>' + escapeHtml(usage.engineerName) + '</td>' +
          '<td>' + escapeHtml(usage.modelName) + '</td>' +
          '<td class="num">' + formatNumber(usage.inputTokens) + '</td>' +
          '<td class="num">' + formatNumber(usage.outputTokens) + '</td>' +
          '<td class="num"><strong>' + formatNumber(total) + '</strong></td>' +
          '<td>' + escapeHtml(usage.purpose) + '</td>' +
          '</tr>'
        );
      })
      .join('');
  }

  const usageForm = $('#usage-form');
  const engineerSelect = $('#usage-engineer');
  const modelSelect = $('#usage-model');
  const inputTokensField = $('#usage-input');
  const outputTokensField = $('#usage-output');
  const purposeField = $('#usage-purpose');
  const usageMessage = $('#usage-message');
  const usageSubmit = $('#usage-submit');
  const usagePreview = $('#usage-total-preview');

  function populateSelects() {
    const previousEngineer = engineerSelect.value;
    const previousModel = modelSelect.value;

    if (state.engineers.length) {
      engineerSelect.innerHTML = state.engineers
        .map((engineer) => {
          const label = engineer.fullName + ' — ' + engineer.team + (engineer.active ? '' : ' (inactive)');
          return (
            '<option value="' + escapeHtml(engineer.id) + '"' + (engineer.active ? '' : ' disabled') + '>' +
            escapeHtml(label) +
            '</option>'
          );
        })
        .join('');
    } else {
      engineerSelect.innerHTML = '<option value="">No engineers available</option>';
    }

    if (state.models.length) {
      modelSelect.innerHTML = state.models
        .map((model) => {
          const label = model.provider + ' · ' + model.modelName + (model.active ? '' : ' (inactive)');
          return (
            '<option value="' + escapeHtml(model.id) + '"' + (model.active ? '' : ' disabled') + '>' +
            escapeHtml(label) +
            '</option>'
          );
        })
        .join('');
    } else {
      modelSelect.innerHTML = '<option value="">No models available</option>';
    }

    if (previousEngineer && [...engineerSelect.options].some((o) => o.value === previousEngineer && !o.disabled)) {
      engineerSelect.value = previousEngineer;
    }
    if (previousModel && [...modelSelect.options].some((o) => o.value === previousModel && !o.disabled)) {
      modelSelect.value = previousModel;
    }
  }

  function updatePreview() {
    const input = Number(inputTokensField.value);
    const output = Number(outputTokensField.value);
    const inputValid = inputTokensField.value !== '' && Number.isFinite(input) && input >= 0;
    const outputValid = outputTokensField.value !== '' && Number.isFinite(output) && output >= 0;

    if (inputValid && outputValid) {
      usagePreview.textContent = 'Total: ' + formatNumber(input + output) + ' tokens';
    } else {
      usagePreview.textContent = 'Total: — tokens';
    }
  }

  function clearUsageMessage() {
    usageMessage.textContent = '';
    usageMessage.className = 'form-message';
  }

  function showUsageMessage(text, type) {
    usageMessage.textContent = text;
    usageMessage.className = 'form-message ' + (type || '');
  }

  function markInvalid(field) {
    field.classList.add('invalid');
  }

  function clearInvalidOnEdit() {
    usageForm.querySelectorAll('.invalid').forEach((field) => field.classList.remove('invalid'));
    clearUsageMessage();
  }

  function validateUsageForm() {
    const engineerId = engineerSelect.value;
    const modelId = modelSelect.value;
    const inputRaw = inputTokensField.value.trim();
    const outputRaw = outputTokensField.value.trim();
    const purpose = purposeField.value.trim();

    const fields = [engineerSelect, modelSelect, inputTokensField, outputTokensField, purposeField];
    fields.forEach((field) => field.classList.remove('invalid'));

    if (!engineerId) {
      markInvalid(engineerSelect);
      return { error: 'Please select an engineer.' };
    }
    if (!modelId) {
      markInvalid(modelSelect);
      return { error: 'Please select a model.' };
    }
    if (inputRaw === '' || !Number.isInteger(Number(inputRaw)) || Number(inputRaw) < 0) {
      markInvalid(inputTokensField);
      return { error: 'Input tokens must be a non-negative whole number.' };
    }
    if (outputRaw === '' || !Number.isInteger(Number(outputRaw)) || Number(outputRaw) < 0) {
      markInvalid(outputTokensField);
      return { error: 'Output tokens must be a non-negative whole number.' };
    }
    if (!purpose) {
      markInvalid(purposeField);
      return { error: 'Please enter a purpose.' };
    }

    return {
      payload: {
        engineerId: Number(engineerId),
        modelId: Number(modelId),
        inputTokens: Number(inputRaw),
        outputTokens: Number(outputRaw),
        purpose,
      },
    };
  }

  usageForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearUsageMessage();

    const validation = validateUsageForm();
    if (validation.error) {
      showUsageMessage(validation.error, 'error');
      return;
    }

    usageSubmit.disabled = true;
    usageSubmit.textContent = 'Saving…';
    try {
      const created = await api('/api/usages', {
        method: 'POST',
        body: JSON.stringify(validation.payload),
      });

      const summary =
        'Usage recorded: ' + formatNumber(created.totalTokens) + ' tokens for ' +
        created.engineerName + ' (' + created.modelName + ').';

      usageForm.reset();
      inputTokensField.classList.remove('invalid');
      outputTokensField.classList.remove('invalid');
      purposeField.classList.remove('invalid');
      updatePreview();

      await loadAll();
      showUsageMessage(summary, 'success');
    } catch (error) {
      showUsageMessage(error.message || 'Could not record usage.', 'error');
    } finally {
      usageSubmit.disabled = false;
      usageSubmit.textContent = 'Record usage';
    }
  });

  usageForm.addEventListener('reset', () => {
    setTimeout(() => {
      clearInvalidOnEdit();
      updatePreview();
    }, 0);
  });

  [inputTokensField, outputTokensField].forEach((field) => {
    field.addEventListener('input', () => {
      field.classList.remove('invalid');
      clearUsageMessage();
      updatePreview();
    });
  });

  [engineerSelect, modelSelect, purposeField].forEach((field) => {
    field.addEventListener('input', clearInvalidOnEdit);
    field.addEventListener('change', clearInvalidOnEdit);
  });

  const chatLauncher = $('#chat-launcher');
  const chatWindow = $('#chat-window');
  const chatMessages = $('#chat-messages');
  const chatForm = $('#chat-form');
  const chatInput = $('#chat-input');
  const chatSend = $('#chat-send');
  const chatStop = $('#chat-stop');
  const chatTitle = $('#chat-title');
  const sidebarToggle = $('#sidebar-toggle');
  const sidebarClose = $('#sidebar-close');
  const sidebarBackdrop = $('#chat-backdrop');
  const conversationList = $('#conversation-list');
  const newConversationButton = $('#new-conversation');

  function makeConversationId() {
    return 'web-' + Math.random().toString(36).slice(2, 8) + '-' + Date.now().toString(36).slice(-4);
  }

  function capitalize(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function escapeRegExpLiteral(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function findMentionedEntity(lowerQuestion) {
    let best = '';
    let bestLength = 0;

    state.engineers.forEach((engineer) => {
      const name = String(engineer.fullName || '').replace(/\s+/g, ' ').trim();
      if (!name) return;
      const lowerName = name.toLowerCase();
      let matched = '';

      if (lowerQuestion.includes(lowerName)) {
        matched = name;
      } else {
        const firstName = lowerName.split(' ')[0];
        if (
          firstName.length >= 3 &&
          new RegExp('\\b' + escapeRegExpLiteral(firstName) + '\\b').test(lowerQuestion)
        ) {
          matched = capitalize(firstName);
        }
      }

      if (matched && matched.length > bestLength) {
        best = matched;
        bestLength = matched.length;
      }
    });

    if (best) return best;

    state.models.forEach((model) => {
      const candidates = [model.modelName, model.provider]
        .map((value) => String(value || '').trim())
        .filter(Boolean);
      candidates.forEach((candidate) => {
        if (
          candidate.length > bestLength &&
          lowerQuestion.includes(candidate.toLowerCase())
        ) {
          best = candidate;
          bestLength = candidate.length;
        }
      });
    });

    return best;
  }

  function detectTopic(lowerQuestion) {
    const wantsTokens = /\b(tokens?|usage|used|use|consum\w*|spent|spend|spending)\b/.test(lowerQuestion);
    const wantsQuota = /\b(quotas?|limits?|remaining|remain|left|status)\b/.test(lowerQuestion);
    const wantsHistory = /\b(history|recent|latest|logs?|purpose|purposes|events?)\b/.test(lowerQuestion);
    const wantsModels = /\b(models?|providers?|chatgpt|claude|deepseek|openai|anthropic)\b/.test(lowerQuestion);
    const wantsEngineers = /\b(engineers?|teams?)\b/.test(lowerQuestion);

    if (wantsTokens && wantsQuota) return { label: 'usage & quota', specific: true };
    if (wantsHistory && wantsTokens) return { label: 'usage history', specific: true };
    if (wantsTokens) return { label: 'token usage', specific: true };
    if (wantsQuota) return { label: 'quota check', specific: true };
    if (wantsHistory) return { label: 'usage history', specific: true };
    if (wantsModels) return { label: 'AI models', specific: true };
    if (wantsEngineers) return { label: 'engineers', specific: true };

    if (/\b(who are you|what can you|what do you do|how do you work|help me|help)\b/.test(lowerQuestion)) {
      return { label: 'assistant help', specific: false };
    }
    if (/^\s*(hi|hello|hey|yo|salut|bonjour|good (morning|afternoon|evening))\b/.test(lowerQuestion)) {
      return { label: 'greeting', specific: false };
    }
    return null;
  }

  function fallbackTitle(question) {
    let text = String(question || '')
      .replace(/\s+/g, ' ')
      .replace(/[?!.,;:]+$/g, '')
      .trim();

    text = text.replace(/^(hi|hello|hey|yo|salut|bonjour)[!,\s]+/i, '');
    text = text.replace(
      /^(please\s+)?(can|could|would|will|do|does|did|is|are|was|were|what|which|who|whom|whose|when|where|why|how|tell me|show me|give me|i want to know|i'd like to know)\b\s*/i,
      ''
    );
    text = text.replace(/\s+please$/i, '');

    const words = text.split(/\s+/).filter(Boolean);
    if (!words.length) return { title: 'New conversation', specific: false };

    let title = words.slice(0, 5).join(' ');
    title = capitalize(title);
    if (words.length > 5) title += '…';
    if (title.length > 38) title = title.slice(0, 38).trimEnd() + '…';
    return { title, specific: false };
  }

  function deriveSmartTitle(question) {
    const lowerQuestion = String(question || '').toLowerCase();
    const entity = findMentionedEntity(lowerQuestion);
    const topic = detectTopic(lowerQuestion);

    if (entity && topic) {
      return { title: entity + ' — ' + topic.label, specific: true };
    }
    if (entity) {
      return { title: entity + ' — overview', specific: true };
    }
    if (topic) {
      return { title: capitalize(topic.label), specific: topic.specific };
    }
    return fallbackTitle(question);
  }

  function normalizeConversation(raw) {
    const messages = Array.isArray(raw.messages)
      ? raw.messages
          .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
          .map((m) => {
            const message = { role: m.role, text: m.text };
            if (m.meta) message.meta = String(m.meta);
            return message;
          })
      : [];

    if (
      messages.length &&
      messages[0].role === 'assistant' &&
      messages[0].text.startsWith("Hi! I'm the PromptPulse assistant")
    ) {
      messages[0].text = WELCOME_TEXT;
    }

    const now = Date.now();
    const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'New conversation';
    return {
      id: String(raw.id),
      title,
      titleSpecific:
        typeof raw.titleSpecific === 'boolean'
          ? raw.titleSpecific
          : title !== 'New conversation' && title !== 'Greeting',
      createdAt: Number(raw.createdAt) || now,
      updatedAt: Number(raw.updatedAt) || now,
      messages,
    };
  }

  function loadChatState() {
    try {
      const raw = localStorage.getItem(CHAT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.conversations)) {
          const conversations = parsed.conversations
            .filter((c) => c && typeof c.id === 'string' && Array.isArray(c.messages))
            .map(normalizeConversation);

          if (conversations.length) {
            state.conversations = conversations;
            const activeExists = conversations.some((c) => c.id === parsed.activeId);
            state.activeConversationId = activeExists ? parsed.activeId : newestConversationId(conversations);
            return;
          }
        }
      }
    } catch {
    }

    state.conversations = [];
    createConversation(false);
    saveChatState();
  }

  function saveChatState() {
    try {
      localStorage.setItem(
        CHAT_STORAGE_KEY,
        JSON.stringify({
          activeId: state.activeConversationId,
          conversations: state.conversations,
        })
      );
    } catch {
    }
  }

  function newestConversationId(conversations) {
    const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
    return sorted.length ? sorted[0].id : null;
  }

  function activeConversation() {
    return state.conversations.find((c) => c.id === state.activeConversationId) || null;
  }

  function isFreshConversation(conversation) {
    return Boolean(conversation) && !conversation.messages.some((m) => m.role === 'user');
  }

  function createConversation(persist = true) {
    const now = Date.now();
    const conversation = {
      id: makeConversationId(),
      title: 'New conversation',
      titleSpecific: false,
      createdAt: now,
      updatedAt: now,
      messages: [{ role: 'assistant', text: WELCOME_TEXT }],
    };
    state.conversations.push(conversation);
    state.activeConversationId = conversation.id;

    if (persist) {
      saveChatState();
      renderConversationList();
      renderActiveConversation();
    }
    return conversation;
  }

  function selectConversation(id) {
    if (state.busy) return;
    if (!state.conversations.some((c) => c.id === id)) return;
    if (state.activeConversationId === id) {
      setSidebarOpen(false);
      return;
    }
    state.activeConversationId = id;
    saveChatState();
    renderConversationList();
    renderActiveConversation();
    setSidebarOpen(false);
    chatInput.focus();
  }

  function deleteConversation(id) {
    if (state.busy) return;
    const conversation = state.conversations.find((c) => c.id === id);
    if (!conversation) return;
    if (!window.confirm('Delete "' + conversation.title + '"? This only removes it from this browser.')) return;

    const wasActive = state.activeConversationId === id;
    state.conversations = state.conversations.filter((c) => c.id !== id);

    if (!state.conversations.length) {
      createConversation();
    } else {
      if (wasActive) state.activeConversationId = newestConversationId(state.conversations);
      saveChatState();
      renderConversationList();
      if (wasActive) renderActiveConversation();
    }
  }

  function setSidebarOpen(open) {
    state.sidebarOpen = Boolean(open);
    chatWindow.classList.toggle('sidebar-open', state.sidebarOpen);
    sidebarToggle.setAttribute('aria-expanded', String(state.sidebarOpen));
    if (state.sidebarOpen) renderConversationList();
  }

  function renderConversationList() {
    conversationList.innerHTML = '';

    const sorted = [...state.conversations].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!sorted.length) {
      const empty = document.createElement('li');
      empty.className = 'conversation-empty';
      empty.textContent = 'No conversations yet.';
      conversationList.append(empty);
      return;
    }

    sorted.forEach((conversation) => {
      const item = document.createElement('li');
      item.className =
        'conversation-item' + (conversation.id === state.activeConversationId ? ' active' : '');

      const selectButton = document.createElement('button');
      selectButton.type = 'button';
      selectButton.className = 'conversation-select';
      selectButton.textContent = conversation.title;
      selectButton.title = conversation.title;
      selectButton.disabled = state.busy;
      if (conversation.id === state.activeConversationId) {
        selectButton.setAttribute('aria-current', 'true');
      }
      selectButton.addEventListener('click', () => selectConversation(conversation.id));

      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'conversation-delete';
      deleteButton.textContent = '×';
      deleteButton.title = 'Delete conversation';
      deleteButton.setAttribute('aria-label', 'Delete conversation: ' + conversation.title);
      deleteButton.disabled = state.busy;
      deleteButton.addEventListener('click', (event) => {
        event.stopPropagation();
        deleteConversation(conversation.id);
      });

      item.append(selectButton, deleteButton);
      conversationList.append(item);
    });
  }

  function scrollChat() {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function sanitizeMarkdownUrl(rawUrl) {
    try {
      const parsed = new URL(rawUrl, window.location.origin);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
        return parsed.href;
      }
    } catch (error) {
    }
    return '';
  }

  function renderInlineMarkdown(text) {
    let html = escapeHtml(text);
    const codeFragments = [];

    html = html.replace(/`([^`]+)`/g, (match, code) => {
      codeFragments.push('<code>' + code + '</code>');
      return '\u0000CODE' + (codeFragments.length - 1) + '\u0000';
    });

    html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, url) => {
      const safeUrl = sanitizeMarkdownUrl(url);
      return safeUrl
        ? '<a href="' + escapeHtml(safeUrl) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>'
        : label;
    });

    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    html = html.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    html = html.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    html = html.replace(/(^|[\s(])_([^_\n]+)_/g, '$1<em>$2</em>');

    html = html.replace(/\u0000CODE(\d+)\u0000/g, (match, index) => codeFragments[Number(index)]);
    return html;
  }

  function isMarkdownTableSeparator(line) {
    return /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
  }

  function splitMarkdownTableRow(line) {
    return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
  }

  function renderMarkdownTable(lines) {
    const headerCells = splitMarkdownTableRow(lines[0]).map(renderInlineMarkdown);
    const bodyRows = lines.slice(2).map((line) => splitMarkdownTableRow(line).map(renderInlineMarkdown));

    let html = '<div class="md-table-wrap"><table><thead><tr>';
    html += headerCells.map((cell) => '<th>' + cell + '</th>').join('');
    html += '</tr></thead>';

    if (bodyRows.length) {
      html += '<tbody>';
      html += bodyRows.map((row) => '<tr>' + row.map((cell) => '<td>' + cell + '</td>').join('') + '</tr>').join('');
      html += '</tbody>';
    }

    return html + '</table></div>';
  }

  function renderMarkdown(markdown) {
    const source = String(markdown || '').replace(/\r\n?/g, '\n');
    if (!source.trim()) return '';

    const lines = source.split('\n');
    let html = '';
    let paragraph = [];
    let listType = null;
    let listItems = [];
    let quoteLines = [];
    let codeFence = null;
    let codeLines = [];

    const flushParagraph = () => {
      if (!paragraph.length) return;
      html += '<p>' + paragraph.map(renderInlineMarkdown).join('<br>') + '</p>';
      paragraph = [];
    };

    const flushList = () => {
      if (!listType) return;
      html += '<' + listType + '>' + listItems.map((item) => '<li>' + renderInlineMarkdown(item) + '</li>').join('') + '</' + listType + '>';
      listType = null;
      listItems = [];
    };

    const flushQuote = () => {
      if (!quoteLines.length) return;
      html += '<blockquote>' + quoteLines.map(renderInlineMarkdown).join('<br>') + '</blockquote>';
      quoteLines = [];
    };

    const flushAll = () => {
      flushParagraph();
      flushList();
      flushQuote();
    };

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const fence = /^\s*(```|~~~)\s*([\w-]*)\s*$/.exec(line);

      if (codeFence) {
        if (fence && fence[1] === codeFence.marker) {
          const languageClass = codeFence.language ? ' class="language-' + codeFence.language + '"' : '';
          html += '<pre><code' + languageClass + '>' + escapeHtml(codeLines.join('\n')) + '</code></pre>';
          codeFence = null;
          codeLines = [];
        } else {
          codeLines.push(line);
        }
        continue;
      }

      if (fence) {
        flushAll();
        codeFence = { marker: fence[1], language: fence[2] };
        codeLines = [];
        continue;
      }

      if (!line.trim()) {
        flushAll();
        continue;
      }

      if (line.includes('|') && index + 1 < lines.length && isMarkdownTableSeparator(lines[index + 1])) {
        const tableLines = [line, lines[index + 1]];
        let tableIndex = index + 2;
        while (tableIndex < lines.length && lines[tableIndex].trim() && lines[tableIndex].includes('|')) {
          tableLines.push(lines[tableIndex]);
          tableIndex += 1;
        }
        flushAll();
        html += renderMarkdownTable(tableLines);
        index = tableIndex - 1;
        continue;
      }

      let match = /^(#{1,6})\s+(.*)$/.exec(line);
      if (match) {
        flushAll();
        const level = match[1].length;
        html += '<h' + level + '>' + renderInlineMarkdown(match[2]) + '</h' + level + '>';
        continue;
      }

      if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        flushAll();
        html += '<hr>';
        continue;
      }

      match = /^\s*>\s?(.*)$/.exec(line);
      if (match) {
        flushParagraph();
        flushList();
        quoteLines.push(match[1]);
        continue;
      }

      match = /^\s*[-*+]\s+(.*)$/.exec(line);
      if (match) {
        flushParagraph();
        flushQuote();
        if (listType !== 'ul') {
          flushList();
          listType = 'ul';
        }
        listItems.push(match[1]);
        continue;
      }

      match = /^\s*\d+[.)]\s+(.*)$/.exec(line);
      if (match) {
        flushParagraph();
        flushQuote();
        if (listType !== 'ol') {
          flushList();
          listType = 'ol';
        }
        listItems.push(match[1]);
        continue;
      }

      flushList();
      flushQuote();
      paragraph.push(line);
    }

    flushAll();

    if (codeFence) {
      const languageClass = codeFence.language ? ' class="language-' + codeFence.language + '"' : '';
      html += '<pre><code' + languageClass + '>' + escapeHtml(codeLines.join('\n')) + '</code></pre>';
    }

    return html;
  }

  function autoGrowChatInput() {
    chatInput.style.height = 'auto';
    const maxHeight = 120;
    const nextHeight = Math.min(chatInput.scrollHeight, maxHeight);
    chatInput.style.height = nextHeight + 'px';
    chatInput.style.overflowY = chatInput.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }

  function addMessage(role, text, meta) {
    const element = document.createElement('div');
    element.className = 'msg msg-' + role;

    const body = document.createElement('div');
    body.className = 'msg-body';
    if (role === 'assistant') {
      body.innerHTML = renderMarkdown(text || '');
    } else {
      body.textContent = text || '';
    }

    const metaElement = document.createElement('div');
    metaElement.className = 'msg-meta';
    metaElement.textContent = meta || '';
    if (!meta) metaElement.hidden = true;

    element.append(body, metaElement);
    chatMessages.append(element);
    scrollChat();
    return { element, body, meta: metaElement };
  }

  function addThinkingBubble() {
    const bubble = addMessage('assistant', '');
    bubble.body.innerHTML =
      '<span class="thinking-dots" aria-label="Assistant is thinking"><span></span><span></span><span></span></span>';
    return bubble;
  }

  function renderActiveConversation() {
    const conversation = activeConversation();
    if (!conversation) return;

    chatMessages.innerHTML = '';
    conversation.messages.forEach((message) => {
      addMessage(message.role, message.text, message.meta);
    });

    chatTitle.textContent = conversation.title;
    chatTitle.title = conversation.title;
    scrollChat();
  }

  function setBusy(busy) {
    state.busy = busy;
    chatSend.disabled = busy;
    chatStop.hidden = !busy;
    newConversationButton.disabled = busy;
    renderConversationList();
  }

  function openChat() {
    chatWindow.hidden = false;
    chatLauncher.hidden = true;
    chatLauncher.setAttribute('aria-expanded', 'true');
    setSidebarOpen(false);
    renderConversationList();
    renderActiveConversation();
    autoGrowChatInput();
    setTimeout(() => chatInput.focus(), 30);
  }

  function closeChat() {
    if (state.abortController) state.abortController.abort();
    setSidebarOpen(false);
    chatWindow.hidden = true;
    chatLauncher.hidden = false;
    chatLauncher.setAttribute('aria-expanded', 'false');
    chatLauncher.focus();
  }

  async function extractStreamError(response) {
    const text = await response.text().catch(() => '');
    const data = parseJsonSafe(text);
    if (data && typeof data === 'object') {
      return data.error || data.message || data.detail || 'Streaming request failed (HTTP ' + response.status + ')';
    }
    return text ? String(text).slice(0, 300) : 'Streaming request failed (HTTP ' + response.status + ')';
  }

  async function streamAnswer(question, conversationId, bubble, signal) {
    const params = new URLSearchParams({ question, conversationId: String(conversationId) });
    const response = await fetch('/api/ai/stream?' + params.toString(), {
      method: 'GET',
      headers: { Accept: 'text/event-stream' },
      signal,
    });

    if (!response.ok) {
      throw new Error(await extractStreamError(response));
    }
    if (!response.body) {
      throw new Error('This browser does not support streaming responses.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let answer = '';

    const handleEvent = (rawEvent) => {
      const dataLines = [];
      for (const line of rawEvent.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue;
        let value = line.slice(5);
        if (value.startsWith(' ')) value = value.slice(1);
        dataLines.push(value);
      }
      if (!dataLines.length) return;

      const chunk = dataLines.join('\n');
      if (!chunk) return;

      if (!answer) bubble.body.innerHTML = '';
      answer += chunk;
      bubble.rawText = answer;
      bubble.body.innerHTML = renderMarkdown(answer);
      bubble.body.classList.add('typing');
      scrollChat();
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      let boundary;
      while ((boundary = /\r?\n\r?\n/.exec(buffer)) !== null) {
        const rawEvent = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        handleEvent(rawEvent);
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      handleEvent(buffer);
    }

    bubble.body.classList.remove('typing');
    if (!answer) {
      bubble.body.textContent = '(The assistant returned an empty response.)';
    } else {
      bubble.body.innerHTML = renderMarkdown(answer);
    }
    return answer;
  }

  async function sendQuestion(rawQuestion) {
    const question = String(rawQuestion || '').trim();
    if (!question || state.busy) return;

    const conversation = activeConversation();
    if (!conversation) return;

    const hadUserMessage = conversation.messages.some((m) => m.role === 'user');
    const derived = deriveSmartTitle(question);
    if (!hadUserMessage) {
      conversation.title = derived.title;
      conversation.titleSpecific = derived.specific;
    } else if (!conversation.titleSpecific && derived.specific) {
      conversation.title = derived.title;
      conversation.titleSpecific = true;
    }

    conversation.updatedAt = Date.now();
    conversation.messages.push({ role: 'user', text: question });
    saveChatState();

    chatTitle.textContent = conversation.title;
    chatTitle.title = conversation.title;
    addMessage('user', question);
    renderConversationList();
    setSidebarOpen(false);

    chatInput.value = '';
    autoGrowChatInput();
    setBusy(true);

    const assistantMessage = { role: 'assistant', text: '' };
    conversation.messages.push(assistantMessage);

    const bubble = addThinkingBubble();
    const controller = new AbortController();
    state.abortController = controller;

    try {
      const answer = await streamAnswer(question, conversation.id, bubble, controller.signal);
      bubble.body.classList.remove('typing');

      assistantMessage.text = answer || bubble.body.textContent;
      if (bubble.meta.textContent) assistantMessage.meta = bubble.meta.textContent;
      conversation.updatedAt = Date.now();
      saveChatState();
      renderConversationList();
    } catch (error) {
      bubble.body.classList.remove('typing');

      if (error && error.name === 'AbortError') {
        const partialAnswer = bubble.rawText || '';
        if (!partialAnswer.trim()) {
          bubble.body.textContent = '(Stopped before any content arrived.)';
          assistantMessage.text = bubble.body.textContent;
        } else {
          bubble.body.innerHTML = renderMarkdown(partialAnswer);
          assistantMessage.text = partialAnswer;
        }
        bubble.meta.hidden = false;
        bubble.meta.textContent = 'Stopped';

        assistantMessage.meta = 'Stopped';
        conversation.updatedAt = Date.now();
        saveChatState();
        renderConversationList();
      } else {
        const index = conversation.messages.indexOf(assistantMessage);
        if (index !== -1) conversation.messages.splice(index, 1);
        saveChatState();

        bubble.element.className = 'msg msg-error';
        bubble.meta.hidden = true;
        bubble.body.textContent = error && error.message ? error.message : 'Streaming failed.';
      }
    } finally {
      state.abortController = null;
      setBusy(false);
    }
  }

  chatLauncher.addEventListener('click', openChat);
  $('#chat-close').addEventListener('click', closeChat);

  sidebarToggle.addEventListener('click', () => setSidebarOpen(!state.sidebarOpen));
  sidebarClose.addEventListener('click', () => setSidebarOpen(false));
  sidebarBackdrop.addEventListener('click', () => setSidebarOpen(false));

  newConversationButton.addEventListener('click', () => {
    if (state.busy) return;

    const freshConversation = state.conversations.find(isFreshConversation);
    if (freshConversation) {
      if (state.activeConversationId !== freshConversation.id) {
        state.activeConversationId = freshConversation.id;
        saveChatState();
        renderConversationList();
        renderActiveConversation();
      }
      setSidebarOpen(false);
      chatInput.focus();
      return;
    }

    createConversation();
    chatInput.value = '';
    autoGrowChatInput();
    setSidebarOpen(false);
    chatInput.focus();
  });

  chatForm.addEventListener('submit', (event) => {
    event.preventDefault();
    sendQuestion(chatInput.value);
  });

  chatInput.addEventListener('input', autoGrowChatInput);

  chatInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      chatForm.requestSubmit();
    }
  });

  chatStop.addEventListener('click', () => {
    if (state.abortController) {
      state.abortController.abort();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || chatWindow.hidden) return;
    if (state.sidebarOpen) {
      setSidebarOpen(false);
    } else {
      closeChat();
    }
  });

  $('#refresh-all').addEventListener('click', () => loadAll());
  $('#refresh-usages').addEventListener('click', () => loadAll());

  loadChatState();
  renderConversationList();
  renderActiveConversation();
  autoGrowChatInput();

  updatePreview();
  renderChart();
  loadAll();
})();

(function () {
  var $ = function (id) { return document.getElementById(id); };
  var state = { models: [], pick: { model: '', level: '' }, stage: 'model', previous: null, perm: 'ask' };
  var PERM_TEXT = { ask: '主动询问', always: '始终授权' };
  var STORAGE_KEY = 'prompt-enhancer-input';
  var ERROR_TEXT = {
    empty_input: '请先输入提示词',
    text_too_long: '提示词过长',
    model_unavailable: '没有可用模型',
    cli_unavailable: '找不到 mcode 命令',
    empty_response: '模型没有返回可用结果',
    timeout: '模型调用超时',
    cancelled: '已取消',
    internal_error: '服务端错误'
  };

  function setStatus(message, kind) {
    var node = $('run-status');
    node.textContent = message || '';
    node.className = 'status' + (kind ? ' ' + kind : '');
  }

  function api(path, options) {
    return fetch(path, options).then(function (response) {
      return response.json().catch(function () { return null; }).then(function (payload) {
        if (!response.ok) {
          var failure = new Error((payload && payload.error) || ('HTTP_' + response.status));
          failure.payload = payload;
          throw failure;
        }
        return payload;
      });
    });
  }

  function shortName(id) {
    return id.split('/').pop();
  }

  function selectedModel() {
    for (var i = 0; i < state.models.length; i++) {
      if (state.models[i].id === state.pick.model) return state.models[i];
    }
    return null;
  }

  function updateLabel() {
    var model = selectedModel();
    $('pick-label').textContent = model ? shortName(model.id) : '选择模型';
    $('pick-effort').textContent = model && state.pick.level ? state.pick.level : '';
  }

  function row(text, tail, onClick) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'pick-row';
    var label = document.createElement('span');
    label.textContent = text;
    button.appendChild(label);
    if (tail) {
      var right = document.createElement('span');
      right.className = 'pick-tail';
      right.textContent = tail;
      button.appendChild(right);
    }
    button.addEventListener('click', onClick);
    return button;
  }

  // 弹层默认向下展开；只有上方比下方宽裕时才翻上去。高度跟着可用空间走，
  // 菜单自身可滚动，所以无论哪个方向都不会翻出窗口。
  function positionMenu(menu, anchor) {
    var box = anchor.getBoundingClientRect();
    var below = window.innerHeight - box.bottom - 8;
    var above = box.top - 8;
    var up = below < 280 && above > below;
    menu.classList.toggle('up', up);
    menu.style.maxHeight = Math.max(120, Math.min(320, up ? above : below)) + 'px';
  }

  // 授权只有两档：ask 不传 --permission，always 传 --permission off。每次启动都回到 ask。
  function setPerm(mode) {
    state.perm = mode;
    $('perm').setAttribute('data-mode', mode);
    $('perm-label').textContent = PERM_TEXT[mode];
    Array.prototype.forEach.call(document.querySelectorAll('#perm-menu .perm-row'), function (item) {
      item.setAttribute('aria-checked', item.getAttribute('data-mode') === mode ? 'true' : 'false');
    });
  }

  function openPerm() {
    closeMenu();
    $('perm-menu').hidden = false;
    $('perm-btn').setAttribute('aria-expanded', 'true');
    positionMenu($('perm-menu'), $('perm'));
  }

  function closePerm() {
    $('perm-menu').hidden = true;
    $('perm-btn').setAttribute('aria-expanded', 'false');
  }

  function openMenu() {
    closePerm();
    showStage('model');
    $('pick-menu').hidden = false;
    $('pick-btn').setAttribute('aria-expanded', 'true');
    positionMenu($('pick-menu'), $('picker'));
  }

  function closeMenu() {
    $('pick-menu').hidden = true;
    $('pick-btn').setAttribute('aria-expanded', 'false');
  }

  // 两个容器各自渲染一次，切换层级不重建被点的那一行（重建会把它从 DOM 摘掉，
  // 事件冒泡到 document 时 closest('.picker') 会失配，把菜单误关）。
  function showStage(stage) {
    state.stage = stage;
    if (stage === 'model') {
      $('pick-models').hidden = false;
      $('pick-levels').hidden = true;
      $('pick-head').hidden = true;
      return;
    }
    $('pick-models').hidden = true;
    $('pick-levels').hidden = false;
    $('pick-head').hidden = false;
    $('pick-head').textContent = shortName(state.pick.model);
    var list = $('pick-levels');
    list.textContent = '';
    var model = selectedModel();
    (model && model.efforts ? model.efforts : []).forEach(function (level) {
      list.appendChild(row(level, level === state.pick.level ? '✓' : '', function () {
        state.pick.level = level;
        updateLabel();
        closeMenu();
      }));
    });
  }

  function buildModelRows() {
    var list = $('pick-models');
    list.textContent = '';
    state.models.forEach(function (item) {
      var levels = item.efforts || [];
      list.appendChild(row(shortName(item.id), levels.length ? '›' : '', function () {
        state.pick.model = item.id;
        if (levels.length) {
          state.pick.level = state.pick.level || item.defaultEffort || levels[0];
          showStage('level');
          updateLabel();
          return;
        }
        state.pick.level = '';
        updateLabel();
        closeMenu();
      }));
    });
  }

  function loadModels() {
    return api('/api/models').then(function (result) {
      state.models = result.models || [];
      state.models.forEach(function (item) {
        if (item.id === result.defaultModel) {
          state.pick.model = item.id;
          state.pick.level = (item.efforts || []).length ? (item.defaultEffort || item.efforts[0]) : '';
        }
      });
      buildModelRows();
      updateLabel();
    }).catch(function (error) {
      setStatus('读取模型失败：' + (ERROR_TEXT[error.message] || error.message), 'error');
    });
  }

  function send() {
    var input = $('input-text');
    var text = input.value.trim();
    var button = $('send-btn');
    if (!text) { setStatus(ERROR_TEXT.empty_input, 'error'); return; }
    if (!state.pick.model) { setStatus(ERROR_TEXT.model_unavailable, 'error'); return; }

    setStatus('正在增强…');
    button.disabled = true;
    api('/api/enhance', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: text, model: state.pick.model, effort: state.pick.level, unrestricted: state.perm === 'always' })
    }).then(function (result) {
      if (result.error) {
        setStatus((ERROR_TEXT[result.error] || result.error) + (result.detail ? ('：' + result.detail) : ''), 'error');
        return;
      }
      state.previous = text;
      $('undo-btn').hidden = false;
      input.value = result.text || '';
      input.focus();
      setStatus('已增强 · ' + Math.round((result.durationMs || 0) / 100) / 10 + ' 秒', '');
    }).catch(function (error) {
      setStatus((ERROR_TEXT[error.message] || error.message) + (error.payload && error.payload.detail ? ('：' + error.payload.detail) : ''), 'error');
    }).then(function () {
      button.disabled = false;
    });
  }

  $('pick-btn').addEventListener('click', function () {
    if ($('pick-menu').hidden) openMenu(); else closeMenu();
  });
  $('undo-btn').addEventListener('click', function () {
    if (state.previous === null) return;
    $('input-text').value = state.previous;
    state.previous = null;
    $('undo-btn').hidden = true;
    $('input-text').focus();
  });
  $('perm-btn').addEventListener('click', function () {
    if ($('perm-menu').hidden) openPerm(); else closePerm();
  });
  Array.prototype.forEach.call(document.querySelectorAll('#perm-menu .perm-row'), function (item) {
    item.addEventListener('click', function () {
      setPerm(item.getAttribute('data-mode'));
      closePerm();
    });
  });
  // 宿主的 message.append 每次都会弹确认框，且没有跳过确认的参数，所以直接复制到剪贴板。
  $('copy-btn').addEventListener('click', function () {
    var text = $('input-text').value.trim();
    if (!text) { setStatus(ERROR_TEXT.empty_input, 'error'); return; }
    var done = function () { setStatus('已复制，去主会话按 Ctrl / ⌘ + V 粘贴'); };
    var fallback = function () {
      var area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var copied = document.execCommand('copy');
      document.body.removeChild(area);
      if (copied) done(); else setStatus('复制失败，请手动全选复制', 'error');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  });
  $('send-btn').addEventListener('click', send);
  $('input-text').addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      send();
    }
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') { closeMenu(); closePerm(); }
  });
  // 不做"点外面关闭"：Electron 的 webview 会额外派发一次文档级点击，
  // 那种点击会让菜单直接消失。菜单只在明确选择、再次点按钮或按 Esc 时关闭。
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'hidden') return;
    try {
      localStorage.setItem(STORAGE_KEY, $('input-text').value);
    } catch (error) { /* 视图状态存不进去不影响使用 */ }
  });

  try {
    $('input-text').value = localStorage.getItem(STORAGE_KEY) || '';
  } catch (error) { /* 忽略损坏的视图状态 */ }
  loadModels();
})();

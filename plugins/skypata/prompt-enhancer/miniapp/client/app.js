(function () {
  var $ = function (id) { return document.getElementById(id); };
  var state = { models: [], pick: { model: '', level: '' }, previous: null };
  var STORAGE_KEY = 'prompt-enhancer-state';
  var LEGACY_KEY = 'prompt-enhancer-input';
  var restored = null;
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

  // 显示时去掉 MiniMax- 前缀：MiniMax-M3.1-Flash → M3.1-Flash。请求仍用完整模型 ID。
  function shortName(id) {
    return id.split('/').pop().replace(/^MiniMax-/, '');
  }

  // 视图状态：文本、模型、推理等级。每处改动立刻写入，刷新后恢复的才是最新值。
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        text: $('input-text').value,
        model: state.pick.model,
        level: state.pick.level
      }));
    } catch (error) { /* 视图状态存不进去不影响使用 */ }
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) { return null; }
  }

  function selectedModel() {
    for (var i = 0; i < state.models.length; i++) {
      if (state.models[i].id === state.pick.model) return state.models[i];
    }
    return null;
  }

  function modelLevels(model) {
    var levels = model.efforts || [];
    if (!levels.length) return levels;
    if (model.defaultEffort === 'default' || levels.includes('default')) {
      return ['default'].concat(levels.filter(function (level) { return level !== 'default'; }));
    }
    return levels;
  }

  function resolveLevel(model, level) {
    var levels = modelLevels(model);
    if (levels.includes(level)) return level;
    return levels.includes(model.defaultEffort) ? model.defaultEffort : (levels[0] || '');
  }

  function updateLabel() {
    var model = selectedModel();
    var label = $('pick-label');
    label.textContent = model ? shortName(model.id) : '选择模型';
    label.title = model ? label.textContent : '';
    $('pick-effort').textContent = model ? state.pick.level : '';
  }

  // 写入主会话输入框：新接口是 window.miniapp.host.composer.append，
  // 旧宿主是 window.mcode.miniapp.message.append。两者都要用户确认，Mini App 不能代发消息。
  function composerAppend() {
    var host = window.miniapp && window.miniapp.host;
    if (host && host.composer && typeof host.composer.append === 'function') {
      return host.composer.append.bind(host.composer);
    }
    var legacy = window.mcode && window.mcode.miniapp && window.mcode.miniapp.message;
    if (legacy && typeof legacy.append === 'function') return legacy.append.bind(legacy);
    return null;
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

  function showModelList() {
    var list = $('pick-models');
    list.hidden = false;
    $('pick-levels').hidden = true;
    var selected = list.children[state.models.indexOf(selectedModel())] || list.firstElementChild;
    if (selected) selected.focus();
  }

  function openMenu() {
    $('pick-menu').hidden = false;
    $('pick-btn').setAttribute('aria-expanded', 'true');
    positionMenu($('pick-menu'), $('picker'));
    showModelList();
  }

  function closeMenu() {
    var menu = $('pick-menu');
    if (menu.contains(document.activeElement)) $('pick-btn').focus();
    menu.hidden = true;
    $('pick-btn').setAttribute('aria-expanded', 'false');
  }

  function showLevels(model, levels) {
    $('pick-models').hidden = true;
    $('pick-levels').hidden = false;
    $('pick-menu').scrollTop = 0;
    $('level-model').textContent = shortName(model.id);
    var ticks = $('level-ticks');
    ticks.replaceChildren();
    levels.forEach(function () { ticks.appendChild(document.createElement('span')); });
    var slider = $('level-slider');
    slider.max = Math.max(1, levels.length - 1);
    slider.value = levels.indexOf(state.pick.level);
    slider.disabled = levels.length === 1;
    slider.oninput = function () {
      var index = slider.valueAsNumber;
      var level = levels[index];
      $('level-value').textContent = level;
      slider.setAttribute('aria-valuetext', level);
      var progress = index / Number(slider.max);
      slider.parentElement.style.setProperty('--level-progress', progress);
      // 已填充区域里的刻度换成浅色，未填充的保持灰色。
      for (var i = 0; i < ticks.children.length; i++) {
        ticks.children[i].classList.toggle('on', i <= Math.round(progress * (levels.length - 1)));
      }
      state.pick.level = level;
      updateLabel();
      saveState();
    };
    slider.oninput();
    (slider.disabled ? $('level-back') : slider).focus({ preventScroll: true });
  }

  function buildModelRows() {
    var list = $('pick-models');
    list.textContent = '';
    state.models.forEach(function (item) {
      var levels = modelLevels(item);
      list.appendChild(row(shortName(item.id), levels.length ? '›' : '', function () {
        state.pick.model = item.id;
        state.pick.level = resolveLevel(item, state.pick.level);
        if (levels.length) {
          showLevels(item, levels);
          return;
        }
        updateLabel();
        saveState();
        closeMenu();
      }));
    });
  }

  function loadModels() {
    return api('/api/models').then(function (result) {
      state.models = result.models || [];
      var picked = null;
      state.models.forEach(function (item) {
        if (restored && item.id === restored.model) picked = item;
      });
      if (picked) {
        // 上次选的模型还在就沿用它，推理等级失效时退回该模型自己的默认值。
        state.pick.model = picked.id;
        state.pick.level = resolveLevel(picked, restored.level);
      } else {
        state.models.forEach(function (item) {
          if (item.id === result.defaultModel) {
            state.pick.model = item.id;
            state.pick.level = resolveLevel(item);
          }
        });
      }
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
      body: JSON.stringify({ text: text, model: state.pick.model, effort: state.pick.level })
    }).then(function (result) {
      if (result.error) {
        setStatus((ERROR_TEXT[result.error] || result.error) + (result.detail ? ('：' + result.detail) : ''), 'error');
        return;
      }
      state.previous = text;
      $('undo-btn').hidden = false;
      input.value = result.text || '';
      input.focus();
      saveState();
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
  $('level-back').addEventListener('click', showModelList);
  $('undo-btn').addEventListener('click', function () {
    if (state.previous === null) return;
    $('input-text').value = state.previous;
    state.previous = null;
    $('undo-btn').hidden = true;
    $('input-text').focus();
    saveState();
  });
  // 宿主的 message.append 每次都会弹确认框，且没有跳过确认的参数，所以直接复制到剪贴板。
  $('copy-btn').addEventListener('click', function () {
    var text = $('input-text').value.trim();
    if (!text) { setStatus(ERROR_TEXT.empty_input, 'error'); return; }
    // 复制成功就清空输入框：内容已经在剪贴板里，留着容易被重复发送。
    var done = function () {
      setStatus('已复制到剪贴板');
      var input = $('input-text');
      input.value = '';
      state.previous = null;
      $('undo-btn').hidden = true;
      saveState();
      input.focus();
    };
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
  // 清空输入框：连带撤掉可撤销的原文，并立即落盘，刷新后不会把旧内容带回来。
  $('clear-btn').addEventListener('click', function () {
    var input = $('input-text');
    if (!input.value) return;
    input.value = '';
    state.previous = null;
    $('undo-btn').hidden = true;
    saveState();
    input.focus();
    setStatus('已清空');
  });
  $('to-chat-btn').addEventListener('click', function () {
    var text = $('input-text').value.trim();
    if (!text) { setStatus(ERROR_TEXT.empty_input, 'error'); return; }
    if (text.length > 100000) { setStatus('提示词过长，主会话输入框最多 10 万字符', 'error'); return; }
    var append = composerAppend();
    if (!append) { setStatus('当前环境不支持写入主会话输入框', 'error'); return; }
    // 记住原来的状态文案：用户取消时回到原样，不留「等待确认」也不报错。
    var statusNode = $('run-status');
    var previousText = statusNode.textContent;
    var previousClass = statusNode.className;
    setStatus('等待确认…');
    append(text).then(function () {
      // 放进主会话后清空本地输入框，避免同一份内容被重复发送。
      var input = $('input-text');
      input.value = '';
      state.previous = null;
      $('undo-btn').hidden = true;
      saveState();
      input.focus();
      setStatus('已放入主会话输入框，确认后发送');
    }).catch(function (error) {
      // 用户自己取消时不算错误，不打扰。
      var code = String((error && error.code) || '').toUpperCase();
      var message = String((error && error.message) || '').toUpperCase();
      if (code === 'USER_CANCELLED' || message === 'USER_CANCELLED') {
        statusNode.textContent = previousText;
        statusNode.className = previousClass;
        return;
      }
      setStatus('没有放入主会话：' + ((error && (error.message || error.code)) || '已取消'), 'error');
    });
  });
  $('send-btn').addEventListener('click', send);
  $('input-text').addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      send();
    }
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') { closeMenu(); }
  });
  // 选完推理等级后点空白处关闭弹层。用 pointerdown 而不是 click：Electron 的 webview
  // 会多派发一次文档级 click，那种重复事件会误关刚打开的菜单。
  document.addEventListener('pointerdown', function (event) {
    var menu = $('pick-menu');
    if (menu.hidden) return;
    var target = event.target;
    if (target && target.closest && target.closest('#picker')) return;
    closeMenu();
  });
  // 不做"点外面关闭"：Electron 的 webview 会额外派发一次文档级点击，
  // 那种点击会让菜单直接消失。菜单只在明确选择、再次点按钮或按 Esc 时关闭。
  $('input-text').addEventListener('input', saveState);

  restored = loadState();
  if (restored && restored.text) $('input-text').value = restored.text;
  try { localStorage.removeItem(LEGACY_KEY); } catch (error) { /* 忽略旧键 */ }
  loadModels();
})();

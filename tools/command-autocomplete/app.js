// 界面层：把 engine 接到 textarea 上。
(function () {
  'use strict';

  const commands = Array.isArray(window.MCBE_COMMANDS) ? window.MCBE_COMMANDS : [];
  const ac = window.MCBE_AC;
  const input = document.getElementById('input');
  const panel = document.getElementById('suggest');
  const help = document.getElementById('help');
  const count = document.getElementById('count');

  let matches = [];
  let active = 0;
  let open = false;

  count.textContent = commands.length + ' 条指令';

  /** 用镜像 div 量出光标像素位置，让候选框贴着光标弹出。 */
  function caretPoint() {
    const style = getComputedStyle(input);
    const mirror = document.createElement('div');
    for (const prop of ['fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'whiteSpace', 'wordBreak', 'tabSize']) {
      mirror.style[prop] = style[prop];
    }
    mirror.style.boxSizing = 'border-box';
    mirror.style.width = input.clientWidth + 'px';
    mirror.style.position = 'absolute';
    mirror.style.visibility = 'hidden';
    mirror.style.top = '0';
    mirror.style.left = '0';
    mirror.style.height = 'auto';
    mirror.style.overflow = 'hidden';
    mirror.textContent = input.value.slice(0, input.selectionStart);
    const marker = document.createElement('span');
    marker.textContent = '\u200b';
    mirror.appendChild(marker);
    document.body.appendChild(mirror);
    const rect = input.getBoundingClientRect();
    const top = rect.top + marker.offsetTop - input.scrollTop + parseFloat(style.lineHeight || '20');
    const left = rect.left + marker.offsetLeft - input.scrollLeft;
    document.body.removeChild(mirror);
    return { top, left };
  }

  function render() {
    if (!open || matches.length === 0) {
      panel.hidden = true;
      return;
    }
    const rows = matches.map((cmd, i) => {
      const why = cmd.purpose[0] || '';
      return '<div class="row' + (i === active ? ' on' : '') + '" data-i="' + i + '">' +
        '<span class="id">' + cmd.id + '</span>' +
        '<span class="name">' + escapeHtml(cmd.name) + '</span>' +
        '<span class="why">' + escapeHtml(why) + '</span>' +
        '</div>';
    }).join('');
    panel.innerHTML = rows;
    panel.hidden = false;
    const point = caretPoint();
    const maxTop = window.innerHeight - panel.offsetHeight - 12;
    panel.style.left = Math.max(12, Math.min(point.left, window.innerWidth - panel.offsetWidth - 12)) + 'px';
    panel.style.top = Math.max(12, Math.min(point.top, maxTop)) + 'px';
    const on = panel.querySelector('.row.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function refreshSuggest() {
    const info = ac.analyze(input.value, input.selectionStart);
    if (!info.active) { open = false; panel.hidden = true; return; }
    if (!info.hasSlash && info.query.length < 2) { open = false; panel.hidden = true; return; }
    matches = ac.matchCommands(commands, info.query);
    active = 0;
    open = matches.length > 0;
    render();
  }

  function updateHelp() {
    const info = ac.analyze(input.value, input.selectionStart);
    const line = info.lineText;
    const cmd = ac.commandOfLine(line, commands);
    if (!cmd) {
      help.innerHTML = '<div class="placeholder">把光标放到一行指令上，这里会显示它的语法、作用与注意事项。</div>';
      return;
    }
    const syntax = cmd.syntax.map((s, i) =>
      '<button data-syntax="' + i + '">' + escapeHtml(s) + '</button>'
    ).join('');
    const notes = cmd.notes.map((n) => '<li>' + escapeHtml(n) + '</li>').join('');
    help.innerHTML =
      '<h2>' + escapeHtml(cmd.name) + '</h2>' +
      '<p class="purpose">' + escapeHtml(cmd.purpose.join('；')) + '</p>' +
      '<h3>语法（点击插入）</h3><div class="syntax">' + syntax + '</div>' +
      (notes ? '<h3>说明</h3><ul class="notes">' + notes + '</ul>' : '');
    help.querySelectorAll('button[data-syntax]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const syntaxText = cmd.syntax[Number(btn.dataset.syntax)];
        const result = ac.applyLineSyntax(input.value, input.selectionStart, syntaxText);
        input.value = result.text;
        input.focus();
        input.setSelectionRange(result.caret, result.caret);
        refreshSuggest();
        updateHelp();
      });
    });
  }

  function accept(index) {
    const cmd = matches[index];
    if (!cmd) return;
    const info = ac.analyze(input.value, input.selectionStart);
    const result = ac.insertName(input.value, input.selectionStart, cmd, info.query);
    input.value = result.text;
    input.focus();
    input.setSelectionRange(result.caret, result.caret);
    open = false;
    panel.hidden = true;
    updateHelp();
  }

  input.addEventListener('input', () => { refreshSuggest(); updateHelp(); });
  input.addEventListener('click', () => { refreshSuggest(); updateHelp(); });
  input.addEventListener('blur', () => { setTimeout(() => { open = false; panel.hidden = true; }, 120); });

  input.addEventListener('keydown', (event) => {
    if (!open) {
      if (event.key === 'Tab') { event.preventDefault(); refreshSuggest(); }
      return;
    }
    if (event.key === 'ArrowDown') { event.preventDefault(); active = (active + 1) % matches.length; render(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); active = (active - 1 + matches.length) % matches.length; render(); }
    else if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); accept(active); }
    else if (event.key === 'Escape') { event.preventDefault(); open = false; panel.hidden = true; }
  });

  panel.addEventListener('mousedown', (event) => {
    const row = event.target.closest('.row');
    if (!row) return;
    event.preventDefault();
    accept(Number(row.dataset.i));
  });

  const preset = new URLSearchParams(location.search).get('q');
  input.value = preset || '/';
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
  refreshSuggest();
  updateHelp();
})();

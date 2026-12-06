// 纯逻辑层：输入解析、命令匹配、插入计算。不碰 DOM，可在 node 里直接测。
(function (global) {
  'use strict';

  /** 找出光标所在行，并判断光标是否停在“命令名”区域。 */
  function analyze(text, caret) {
    const value = String(text ?? '');
    const pos = Math.max(0, Math.min(Number(caret) || 0, value.length));
    const lineStart = value.lastIndexOf('\n', pos - 1) + 1;
    let lineEnd = value.indexOf('\n', pos);
    if (lineEnd === -1) lineEnd = value.length;
    const lineText = value.slice(lineStart, lineEnd);
    const before = value.slice(lineStart, pos);
    const m = before.match(/^(\s*)(\/?)([A-Za-z0-9_.]*)$/);
    if (!m) return { lineStart, lineEnd, lineText, before, active: false, query: '', replaceStart: pos, replaceEnd: pos };
    return {
      lineStart,
      lineEnd,
      lineText,
      before,
      active: true,
      query: m[3],
      indent: m[1],
      hasSlash: m[2] === '/',
      replaceStart: lineStart + m[1].length,
      replaceEnd: pos,
    };
  }

  /** 命令名或别名以 query 开头优先，其次是包含 query。 */
  function matchCommands(commands, query) {
    const q = String(query ?? '').toLowerCase();
    if (!q) return commands.slice();
    const minContains = /[^\x00-\x7F]/.test(q) ? 2 : 3;
    const exact = [];
    const prefix = [];
    const contains = [];
    for (const cmd of commands) {
      const keys = [cmd.name, ...(cmd.aliases || [])].map((k) => String(k).toLowerCase());
      if (keys.some((k) => k === q)) exact.push(cmd);
      else if (keys.some((k) => k.startsWith(q))) prefix.push(cmd);
      else if (q.length >= minContains && keys.some((k) => k.includes(q))) contains.push(cmd);
    }
    return [...exact, ...prefix, ...contains];
  }

  /** 用命令名替换光标前的词，补上斜杠和一个空格。优先保留用户已经打出的别名。 */
  function insertName(text, caret, cmd, query) {
    const value = String(text ?? '');
    const info = analyze(value, caret);
    const q = String(query ?? info.query ?? '').toLowerCase();
    const names = (cmd.aliases && cmd.aliases.length ? cmd.aliases : [cmd.name]).map(String);
    const picked = names.find((n) => q && n.toLowerCase().startsWith(q)) || names[0];
    const head = value.slice(0, info.replaceStart);
    const tail = value.slice(info.replaceEnd);
    const insert = '/' + picked + ' ';
    return { text: head + insert + tail, caret: head.length + insert.length };
  }

  /** 把整行替换成某条语法模板，光标落在第一个占位符里。 */
  function applyLineSyntax(text, caret, syntax) {
    const value = String(text ?? '');
    const info = analyze(value, caret);
    const indent = (value.slice(info.lineStart).match(/^\s*/) || [''])[0];
    const line = indent + String(syntax ?? '').trim();
    const head = value.slice(0, info.lineStart);
    const tail = value.slice(info.lineEnd);
    const next = head + line + tail;
    const angle = line.indexOf('<');
    const bracket = line.indexOf('[');
    let offset = angle >= 0 ? angle + 1 : bracket >= 0 ? bracket + 1 : line.length;
    return { text: next, caret: info.lineStart + offset };
  }

  /** 识别一行里实际写的命令，用于右侧帮助面板。 */
  function commandOfLine(line, commands) {
    const m = String(line ?? '').match(/^\s*\/?([A-Za-z0-9_]+)/);
    if (!m) return null;
    const key = m[1].toLowerCase();
    return commands.find((c) => (c.aliases || []).some((a) => String(a).toLowerCase() === key)) || null;
  }

  global.MCBE_AC = { analyze, matchCommands, insertName, applyLineSyntax, commandOfLine };
})(typeof window !== 'undefined' ? window : globalThis);

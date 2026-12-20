import { readFileSync } from 'node:fs';

// 仅处理标准输入的可见页面快照，不访问浏览器或保存历史。
const lines = readFileSync(0, 'utf8').split(/\r?\n/).map(s => s.trim());
const has = pattern => lines.some(s => pattern.test(s));
const user = lines.findLastIndex(s => /^- heading "(?:你说|你說|You said)[:：]?" \[level=4/.test(s));
const reply = lines.findLastIndex(s => /^- heading "(?:ChatGPT 说|ChatGPT 說|ChatGPT said)[:：]?" \[level=4/.test(s));

function result() {
  if (has(/^- (?:dialog|alertdialog)\b|^- button "(?:允许|确认|Allow|Confirm|Retry|重试|登录|Log in)"/i)) return '需检查页面';
  if (has(/^- button "(?:停止|停止生成|Stop|Stop generating|Stop streaming)"/i)) return '生成中';
  if (user < 0 || reply <= user) return '需检查最新消息';
  const body = lines.slice(reply + 1);
  const end = body.findIndex(s => /^- (?:heading "(?:最新一条回复|Latest response)"|form\b|textbox\b)/i.test(s));
  if (end < 0) return '需检查回复边界';
  const segment = body.slice(0,end);
  if (!segment.some(s => /^- button "(?:复制|Copy|Copy response)"/i.test(s))) return '需检查完成状态';
  const footer = segment.findLastIndex(s => /^- button "(?:复制|Copy|Copy response)"/i.test(s));
  const text = [];
  for (const row of segment.slice(0,footer)) {
    const match = row.match(/^- (?:StaticText|cell|columnheader|rowheader|heading|link|code|math) "(.*)"(?: \[.*)?$/);
    if (!match) continue;
    let value = match[1];
    try { value = JSON.parse('"'+value+'"'); } catch { /* 保留原始文本 */ }
    if (value) text.push(value);
  }
  if (!text.length) return '需检查回复内容';
  return process.argv.includes('--read') ? text.join('\n') : '已有回复，请核对本轮内容';
}
console.log(result());

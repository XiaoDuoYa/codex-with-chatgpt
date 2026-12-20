---
name: codex-with-chatgpt
description: 使用 ChatGPT 网页为 Codex 规划、复核和调试。用户指定 Codex with ChatGPT、用 ChatGPT 规划或评审，或要求连接、修复、更新、断开工作区时使用。
---

# Codex with ChatGPT
- The codex-with-chatgpt checkout lives at: `<ACTUAL_CHECKOUT_PATH>`

ChatGPT 规划与独立评审，Codex 负责执行、测试和恢复。用户只要规划或要求确认时，收到方案后暂停，未经授权不得编码。中文交流。控制消息以 [C2C] 开头且小于 1 KB。禁止粘贴文件、差异、日志或上传仓库，交给指定的只读插件读取。只允许输入配对码，绝不读取或输入其他凭据、Cookie 或会话存储。登录、验证码和明确同意交给用户。除手动教学必填字段外，向用户只说明连接和配对。

## 启动
checkout 为上方路径，技能目录为本文件所在目录。c2c 代表 node "<checkout>/bin/c2c.js"。缺少 node_modules 或 dist 时在 checkout 用 corepack pnpm install 和 corepack pnpm build。工作区命令传 -w <当前工作区绝对路径>，不要指向技能仓库。查询用 --json，session set 不加该选项。update-check、sandbox-allow、prefs、tunnel login 不加 -w。
每个工作流开始依次执行 update-check 和 sandbox-allow，正常时静默。权限失败按允许范围提权重试一次。发现更新或明确要求更新读 references/update.md。断开只执行 unpair 并确认撤销，其他细节见 references/other.md。
连接或协作先查 tunnel status。needsChoice 时读 references/setup.md，原样询问并等待选择，不擅自开通。首次配置、手动教学也按该文件，复用机器偏好。每个工作区只用一个同名插件，绝不动其他工作区。

## 检查与路由
在每次协作开始时运行 doctor，桥接、未授权访问检查、原有公共地址及写权限均正常且无待修复项才进对话。异常读 references/repair.md；需修复插件时先查 prefs，未选择配置方式或已选手动时读 references/setup.md；仅打开修复设置页，修复后复查。健康时禁止重启或删除插件。只因浏览器报错不得重建连接。连接状态无法确认时只等待并复查，不启动第二个服务。仅连接请求到工作区验证即止，不自动启动开发。
再查 session，优先恢复检查点。仅按当前步骤读取下列文件，同一上下文已读不重读。可合并有序查询，在本地筛选必要字段。不要批量加载全部参考文档。
- 网页操作前读 references/browser.md。Orca 优先 orca-cli，其他环境用 iab。仅内置浏览器、一个可见标签页。不得用桌面点击或自行启动外部浏览器。Orca 轮询用 scripts/reply.mjs，参数见浏览器模块。超时不重发。
- 新建、切换或恢复丢失的对话读 references/conversation.md。project 模式只复用本线程验证过的聊天，新线程从项目合集开聊。long-chat 复用原聊天。绑定新项目才读 references/project.md。检查点等待评审或规划时先恢复原对话，不重复发送。新对话先核对聊天模式，按 checkout/docs/protocol.md 的 Boot Prompt 段初始化，使用确切插件名调用 workspace_info，工作区匹配才保存聊天链接。空目录如实说明。
- 规划、恢复或开发先读 references/plan.md。新任务号 c2c_ 加四位随机十六进制，已有任务沿用。等待用户时不得越过确认。获准执行或接收评审才读 references/execute.md。
- 图片视频下载或断开详情读 references/other.md。
- 参考流程中的章节名对应上述模块。命令参数和安全约束以本入口优先。参考缺失时从 checkout/skill/ 同路径读取，不得跳过验证。

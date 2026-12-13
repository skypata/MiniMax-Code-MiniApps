# 提示词增强器 (`prompt-enhancer`)

把一句话改写成可以直接交给编码助手的完整提示词。

[English](./README.md) | 简体中文

改写模板固定内置在应用里：保持你的语言、不替你作答，把请求展开成范围、交付物、格式和验收标准。
可用模型与推理等级来自 MiniMax Code 自己的运行时配置，每次改写都通过宿主的 Agent API 执行，
用的是你已经登录的账号。改写用的会话归本应用私有，不会出现在左侧聊天列表里。

界面刻意做得很小：一个输入框、一个模型选择器，左边三个图标按钮依次是发送到主会话输入框、
复制到剪贴板、清空输入框，增强按钮在右侧。
改写完成后输入框里就是改写后的提示词，模型选择器左边会出现一个撤销按钮，点一下就把你原来那句放回去；
点复制图标把结果放进剪贴板并清空输入框，点气泡图标则把内容送到主会话输入框。
模型支持调整推理等级时，用带刻度的滑条选档，点击空白处关闭弹层。

## 安装

把本目录（含隐藏的 `.minimax-plugin/`）复制到 MiniMax Code 的插件目录，命名为
`prompt-enhancer/`（默认是 `~/.minimax/plugins/prompt-enhancer/`，具体位置见根 README 的
Install 一节）。重启 MiniMax Code 后让 Agent "打开提示词增强器"。

宿主提供 Agent API 时不需要本机 `mcode` CLI。只有宿主不提供 Agent API 时才回退到
`mcode exec`，那时找不到命令会在页面上提示，不会静默失败。

## 权限

改写通过宿主的 Agent API 发起，属于本应用自己的 Agent 会话，不会出现在左侧聊天列表里。

改写本身不需要工具：内置的 system 提示词要求代理不使用工具、不读文件、不查看工作目录，
工具审批也一律自动拒绝，所以代理拿不到文件或命令的执行权。

「发送到主会话」走宿主的 composer.append：宿主会弹出确认框让你检查内容，确认后文本进入会话
输入框，仍由你手动发送。取消确认时页面保持原样，不报错；确认后自动清空输入框。

## 测试环境

- MiniMax Code 3.1.26，Windows 11，从本目录安装并通过 Agent 打开。
- 客户端验收覆盖：模型清单从运行时配置读出；模型选择器可从模型下钻到推理等级；一次改写完整
  往返（输入原句 → 得到改写提示词 → 撤销恢复原句）；复制按钮把结果写入剪贴板。
- 已实测：改写走 Agent API，产生的会话 `visibility: hidden`，不出现在聊天列表里。
- 未验证：宿主不提供 Agent API 时的 `mcode exec` 回退路径（只在 Windows `.cmd` 垫片下验证过命令拼装）。

## 数据与权限

- 文件：读取 MiniMax Code 的运行时配置文件 `config.yaml` 来生成模型清单，位置由
  `MAVIS_DATA_DIR`、`MINIMAX_DATA_DIR`、`__MAVIS_PARENT_DATA_DIR` 或 `MCODE_CONFIG_DIR`
  决定，否则是 `~/.minimax/config.yaml`。**该布局不是受支持的 API，可能随版本变化。**
  不读其他文件，也不往宿主给的数据目录之外写任何东西。
- 网络：页面自身不发网络请求；被拉起的 `mcode` CLI 走你自己已登录的 MiniMax Code 账号与服务商。
- 进程：宿主提供 Agent API 时不拉起任何子进程；否则回退为拉起一次 `mcode exec`，命令行是
  `mcode exec --model <model> --system-prompt-file <内置 system 提示词> --input - --cwd <临时目录>
  --max-steps 2 --output-format text -o <临时文件>`，选了推理等级时再加 `--effort <level>`。
  超时或应用被停止时会结束该子进程，临时文件读取后立即删除。
- Agent 回合：每次改写一个，会话归本应用私有、不进聊天列表。读取的会话：无。调用的工具：页面自身
  不调用；Agent 回合里的工具审批一律拒绝。
- 麦克风、相机、通知：无。读取宿主导航：无。
- 状态：输入的文本、所选模型与推理等级作为视图状态存在页面 localStorage 里，每处改动即时写入，重载后恢复的即是最新值；不保存其它内容。

## 文件

```text
.minimax-plugin/plugin.json               插件清单
package.json                              Mini App 声明
miniapp/miniapp.json                      运行时载荷根、Node 入口、页面路由
miniapp/client/index.html                 /dashboard 上返回的页面
miniapp/client/styles.css                 页面样式
miniapp/client/app.js                     页面逻辑：模型选择、改写、撤销、复制、清空、发送到主会话
miniapp/node/server.mjs                   Node 入口：start(context) -> { dispose }
miniapp/node/prompts/system-prompt.md     固定的改写 system 提示词
miniapp/node/prompts/user-prompt-template.md  固定的改写 user 提示词模板
tests/prompts.test.mjs                    提示词替换与命令行参数的单测
icon.png                                  插件图标
```

## 许可证

[MIT](./LICENSE)

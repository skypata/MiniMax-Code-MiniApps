# Prompt Enhancer (`prompt-enhancer`)

Rewrite a one-line request into a complete prompt you can hand straight to a coding assistant.

The rewrite template is fixed and bundled with the app: it keeps your language, never answers the
request, and expands it into scope, deliverable, format and acceptance criteria. The model list and
the reasoning levels come from MiniMax Code's own runtime configuration, and each rewrite runs
through the Host's Agent API, so it uses the account you are already signed in to. The session a
rewrite runs in belongs to this app and never shows up in the chat list on the left.

The page is deliberately small: one text box, one model picker, and icon-only buttons - send to the chat
input, copy to clipboard, then clear - on the left, with the rewrite button on the right. After a rewrite the text box holds the
rewritten prompt and an undo button appears to the left of the model picker; one click puts your
original sentence back. The copy icon puts the result on the clipboard and clears the input box; the bubble icon sends it to the chat input.
For models with selectable reasoning, use the stepped slider to choose a level; clicking outside closes the picker.

## Install

Copy this directory, including the hidden `.minimax-plugin/`, into the MiniMax Code plugins
directory as `prompt-enhancer/` (`~/.minimax/plugins/prompt-enhancer/` by default; the root
README's Install section explains where that directory is). Restart MiniMax Code and ask the Agent to
"Open Prompt Enhancer".

No local `mcode` CLI is needed when the Host provides the Agent API. Only when it does not does
the app fall back to `mcode exec`, and a missing command is reported on the page instead of failing
silently.

## Permissions

A rewrite is started through the Host's Agent API, in an Agent session owned by this app, so it
never appears in the chat list on the left.

A rewrite needs no tools: the bundled system prompt tells the agent not to use tools, read files or
inspect the working directory, and every tool approval request is denied automatically, so the
agent never gets to run files or commands.

"Send to the chat" uses the Host's composer.append: the Host asks you to confirm the content, and
the text lands in the conversation input box, where you still send it yourself. Cancelling that
confirmation leaves the page as it was, and confirming clears the input box.

## Tested environment

- MiniMax Code 3.1.26 on Windows 11, installed from this directory and opened through the Agent.
- Client acceptance exercised: the model list loaded from the runtime configuration; the model
  picker opened and drilled from models into reasoning levels; a rewrite round-tripped - original
  sentence in, rewritten prompt out, undo restored the original sentence; the copy button wrote the
  result to the clipboard.
- Verified: a rewrite runs through the Agent API and the session it creates has
  `visibility: hidden`, so it stays out of the chat list.
- Not verified: the `mcode exec` fallback for a Host without the Agent API (only the command
  assembly was checked, against the Windows `.cmd` shim).

## Data & access

- Files: reads the MiniMax Code runtime configuration file `config.yaml` to build the model list.
  It is located through `MAVIS_DATA_DIR`, `MINIMAX_DATA_DIR`, `__MAVIS_PARENT_DATA_DIR` or
  `MCODE_CONFIG_DIR`, otherwise `~/.minimax/config.yaml`. **That layout is not a supported API
  and may change between releases.** Nothing else is read. Nothing is written outside the
  Host-provided data directory.
- Network: the page makes no network requests of its own. The spawned `mcode` CLI talks to your
  own MiniMax Code account and provider.
- Processes: none when the Host provides the Agent API. Otherwise it spawns `mcode exec` once per
  rewrite with `mcode exec --model <model> --system-prompt-file <bundled system prompt> --input -
  --cwd <scratch dir> --max-steps 2 --output-format text -o <temp file>`, plus `--effort <level>`
  when a reasoning level is chosen. The child is killed on timeout and when the board is disposed,
  and the temporary file is deleted right after it is read.
- Agent turns: one per rewrite, in a session owned by this app and kept out of the chat list.
  Conversations read: none. Tools called: none by the page itself; every tool approval inside the
  Agent turn is denied.
- Microphone, camera and notifications: none. Host navigation read: none.
- State: the typed text plus the selected model and reasoning level are kept in the page's local
  storage as view state, written on every change, so a reload restores the latest values. Nothing
  else is stored.

## Files

```text
.minimax-plugin/plugin.json               Plugin manifest
package.json                              Mini App declaration
miniapp/miniapp.json                      Payload roots, Node entry, page route
miniapp/client/index.html                 The page served at /dashboard
miniapp/client/styles.css                 Page styles
miniapp/client/app.js                     Page behaviour: model picker, rewrite, undo, copy, clear, send to chat
miniapp/node/server.mjs                   Node entry: start(context) -> { dispose }
miniapp/node/prompts/system-prompt.md     The fixed rewrite system prompt
miniapp/node/prompts/user-prompt-template.md  The fixed rewrite user template
tests/prompts.test.mjs                    Unit tests for the prompt substitution and the CLI arguments
icon.png                                  Plugin icon
```

## License

[MIT](./LICENSE)

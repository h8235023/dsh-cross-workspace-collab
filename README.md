# dsh-cross-workspace-collab

Cross-workspace collaboration for [DeepSeek Harness](https://deepseek.com): a user-managed grant panel plus
three agent tools, so one conversation's agent can read another conversation and ask it questions.

- **User chooses**: the 「跨工作区访问 / Cross-workspace access」 button in the conversation title bar opens one
  panel with two independent sections — this conversation, and every other conversation. Each one is
  `Closed` (default), `Read`, or `Ask`.
- **Default deny**: nothing is reachable from outside until the user sets a level; a conversation with no record
  is closed.
- **Least privilege wins**: any access uses the lower of the two conversations' levels, in both directions.
- **Agent tools**: `collab_list_peers`, `collab_read_conversation` (bounded, message-aligned transcript page),
  `collab_ask_agent` (deliver a question, wait for the reply).
- **Fast list**: the panel reads the Host's session summaries and projection cache, so opening it folds no
  session log.
- **Styled inline**: the panel carries its own inline styles, so it renders the same with or without a
  stylesheet channel.

Grants are stored at `$DSH_HOME/cross-workspace-collab/grants.json` and edited only through the plugin's
loopback-only management route. See [docs/DETAIL.md](docs/DETAIL.md) for the full model and limits.

## Install

Install the directory as a local bundle (Plugins → Add plugin, or `dsh plugin add link:<path>`), then refresh the
Web page and open the title-bar button in any conversation.

Requires the Web profile (`dsh-web-app`): the Host half reads sessions through `sessionController` /
`sessionQuery`, and the browser half registers into `conversation.session.header.utilities`.

## Layout

| Path | Role |
|---|---|
| `index.js` | Host half: grant store, loopback management route, three tools, model guidance. |
| `client.js` | Browser half: title-bar button and the per-conversation panel. |
| `cordis.patch.yml` | Bundle patch that inserts the Host row. |
| `docs/DETAIL.md` | User-facing description of the permission model and limits. |
| `test/` | Verification scripts (schemas, authorization, client render). See [test/README.md](test/README.md). |

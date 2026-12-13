# Recipe Book

Personal Telegram notes bot. Send text or voice to preview a note in the most recently modified Markdown file.

- **Save**, **Change file**, or **Cancel**. Auto-saves after 20 seconds or before the next valid note.
- Reply to a pending preview to revise it.
- `:append` on the first line continues the last saved note without a new timestamp.
- `YYYY-MM-DD HH:mm` on the first line sets that note's date. The `:date` prefix is also supported, and optional seconds are accepted. Default timezone is Europe/Kyiv.
- `/random [1–10]` shows a file picker, then edits that message to show random notes with a **Reroll** button. Defaults to one note. Long results are truncated to fit one message.
- `/list` shows files, newest first.
- `/ask <question>` or `?<question>` searches notes with AI.
- `/help` shows usage.

Configure `.env` using `.env.example`, then run `npm install` and `npm start`. Dropbox is optional, otherwise storage uses `NOTES_DIR`. Voice requires Together AI. Search requires OpenRouter and sends note content to it.

Dropbox saves reject conflicting edits and retain pending text. Refresh before retrying. Run `npm test` for offline tests.

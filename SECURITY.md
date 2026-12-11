# Security

## Reporting

Report a vulnerability privately to the repository owner. Please do not open a public issue that includes journal excerpts, phone numbers, connection strings, or API keys.

## Secrets

- Put keys in `.env`. That file is gitignored.
- `.env.example` only lists variable names. Do not paste live keys into it, into issues, or into commit messages.
- `DATABASE_URL` contains a password. Logs print the host only.

## What this process can read

On macOS, Photon imessage-kit opens `~/Library/Messages/chat.db`. That requires Full Disk Access for the terminal running HindSight. The watcher is meant to journal direct messages you send to yourself or to a dedicated number.

Set `WATCHER_PHONE` to that number. When the variable is empty, HindSight treats every incoming direct message as a journal entry and replies to the sender. Phone numbers are compared on their digits, then stored as `+` plus those digits.

Group chats are not a supported inbox. The watcher drops them, along with reactions and messages you sent yourself. Other people's messages should not be written into your journal.

## Data

Entries, tags, sentiment, and embeddings are personal data. They live in your Neon project. Rotating a Groq or Gemini key does not delete rows. Delete the Neon project, or the `entries` table, when you want the journal gone.

Embeddings are derived from entry text. Treat the vector column with the same care as the text column.

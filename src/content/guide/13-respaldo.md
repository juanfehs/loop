# Encrypted backup on GitHub

Loop can save an encrypted copy of your data in a **private** repository in your GitHub account. Encryption happens on the iPhone with your passphrase (256-bit AES-GCM, key derived with PBKDF2-SHA-256 and 600,000 iterations): GitHub only sees unreadable text. Without the passphrase nobody can read it, not even you: keep it in your password manager.

### 1. Create the private repository

1. Go to github.com, tap **+** → **New repository**.
2. Name: `loop-data`. Select **Private**. Don't add a README.
3. Tap **Create repository**.

### 2. Create a token with minimal permission

1. On GitHub go to **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Name: "Loop backup". Expiration: whatever you prefer (for example 1 year; write down the date to renew it).
3. **Repository access**: **Only select repositories** → choose `loop-data`.
4. **Permissions** → **Repository permissions** → **Contents**: **Read and write**. Don't turn on anything else.
5. Tap **Generate token** and copy the token (it starts with `github_pat_`). It's only shown once.

### 3. Set it up in Loop

1. Open **Settings** → **Data and copies** → **Encrypted backup on GitHub**.
2. Enter your GitHub username, leave the repository as `loop-data` and paste the token.
3. Optional but recommended: protect the token with a passphrase so it isn't stored as plain text on the iPhone.
4. Tap **Back up now** and enter your encryption passphrase.

Each backup creates `backups/YYYY-MM-DD_HHmm.json.enc` and updates `backups/latest.json.enc`. Photos are only included if you turn on **Include photos**.

> **What never leaves the iPhone**
>
> - The token: it's stored only on this device and isn't part of exports or backups.
> - Your encryption passphrase: it isn't stored anywhere.
> - Loop uses no analytics and no servers of its own. It only connects to GitHub (backup) and Open Food Facts (scanner).

### Restore

On a new iPhone: install Loop, go to **Settings** → **Data and copies** → **Encrypted backup on GitHub**, set up the username and token, tap **Restore** and enter the passphrase. If the passphrase is wrong, the restore fails without touching your data.

### Alternative without GitHub

**Settings** → **Data and copies** → **Save backup to Files (JSON)** saves a file with all your data, unencrypted. Choose an iCloud Drive folder. To go back, use **Import file**: before merging, Loop shows you what gets added and what stays as it is.

### Automatic copies on the phone

Before updating its database, importing a file or changing many records at once, Loop saves a full copy. If it can't, it changes nothing and tells you. You'll find them in **Settings** → **Data and copies** → **Safety copies on this device**, where you can restore one or save it to Files.

They live on the same phone: if you delete the app or lose the phone, they go with it. They don't replace your backup.

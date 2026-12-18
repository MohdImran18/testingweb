# Historical notes

These files record earlier delivery passes. They describe tooling and deployment
steps that no longer match the repository and are kept for reference only.

| File | Original location | Superseded by |
|---|---|---|
| `CHANGELOG-IMRAN-FEEDBACK.md` | repository root | issue #33 (contributor docs) |
| `original-site-README.txt` | `public/original/README.txt` | issue #33 (contributor docs) |

`original-site-README.txt` was a packaging note for the static ZIP that was
uploaded to `public_html`. It lived inside `public/`, so it was also publicly
served at `/original/README.txt`. The site is now served by Next.js and the file
has no runtime role.

Do not add new notes here. Current setup, architecture and operations guidance
stays in the repository root and in `docs/`.

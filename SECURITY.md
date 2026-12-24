# Security

Chaser handles people's money problems, so we take reports seriously.

## Reporting a problem

Please do not open a public issue. Use [GitHub's private advisory form](https://github.com/Lodenix/transfer-chaser/security/advisories/new) and include what you found, how to reproduce it and what it could expose. We aim to reply within 48 hours during the hackathon.

## What we protect

- No PINs, passwords, one-time codes, BVNs or full card numbers are ever requested or stored. Uploads that show one are rejected and deleted.
- Account numbers are kept only as their last four digits.
- Every case page requires a login. The only public page is the demo, with made-up data.
- The inbox webhook is signature-checked, and bank emails are treated as untrusted input.
- Provider keys stay in the Sprites connector gateway and never live on the Sprite or in this repository.

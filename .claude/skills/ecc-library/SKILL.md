---
name: ecc-library
description: Index of ~390 extra ECC skills, commands, and agents kept out of the auto-loaded set to save tokens (other languages and frameworks such as Kotlin, Go, Rust, Django, Flutter; healthcare, homelab, networking, finance, video tooling, autonomous loops, and more). Use when a task needs a specialty no loaded skill covers, or the user names an ECC item that isn't loaded.
---

# ECC Library

Most ECC items live in `.claude/ecc-library/` so they don't load every session.

1. Read `.claude/ecc-library/INDEX.md` and pick the item that fits.
2. Load it:
   - Skill: read `.claude/ecc-library/skills/<name>/SKILL.md` and follow it. Paths it mentions are relative to that folder.
   - Command: read `.claude/ecc-library/commands/<name>.md` and follow it.
   - Agent: read `.claude/ecc-library/agents/<name>.md`, then start a general-purpose agent with that file's body as its instructions.
3. If an item becomes part of regular work, move it back to `.claude/skills/`, `.claude/commands/` or `.claude/agents/`.

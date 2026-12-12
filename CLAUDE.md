# ai-mcp-project

## Skill projek (`.claude/skills/`)

Skill di bawah dimuatkan automatik bila sesi Claude Code dimulakan dalam repo ini.

| Skill | Bila guna |
|---|---|
| `find-skills` | Cari dan pasang skill baharu ("is there a skill for X"). Guna `npx skills find`, yang perlukan hos `skills.sh` dibenarkan. Jika disekat, cari terus dalam repo `anthropics/skills` atau `vercel-labs/agent-skills`. |
| `mcp-builder` | Bina server MCP (Python FastMCP atau Node/TypeScript). Skrip penilaian perlukan `pip install anthropic mcp`. |
| `webapp-testing` | Uji aplikasi web setempat dengan Playwright (Python), termasuk tangkapan skrin dan log konsol. |

Sumber: `vercel-labs/skills` (find-skills) dan `anthropics/skills` (mcp-builder, webapp-testing). Lesen asal disimpan bersama skill.

## Nota persekitaran cloud

Playwright Python di sini mencari semakan Chromium yang berbeza daripada yang dipasang. Lancarkan pelayar begini, dan jangan jalankan `playwright install`:

```python
p.chromium.launch(headless=True, executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox'])
```

Contoh dalam `webapp-testing/examples/` guna `launch(headless=True)` sahaja, jadi tambah dua pilihan di atas bila menjalankannya di sini.

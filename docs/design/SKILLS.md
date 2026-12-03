# Skills de design instaladas (Fase 1D)

Instaladas no escopo do projeto em `.agents/skills/` com `npx skills add … -a antigravity`, em 02/12/2026. O conteúdo das skills **não é versionado** (`.agents/skills/` está no `.gitignore`); o arquivo `skills-lock.json`, na raiz, guarda a origem, o commit e o hash de cada uma para reinstalar a mesma versão.

| Skill | Origem | Commit | Usada para |
|---|---|---|---|
| `impeccable` | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | `4ca08a074ad3aac690a0ef8054245643636c960c` (v4.7.0) | Método principal: `init`, `audit`, `critique`, `normalize`, `typeset`, `adapt`, `harden`, `clarify`, `distill`, `animate`, `polish` |
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills) | `6e83444ffacecd38b93d1be8381967de84a427f6` | Peças novas com identidade: app shell, tela de entrada, grade de prazos, "Relatório da vez" |
| `web-design-guidelines` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | `5a37a6329fbad3666c3207392a6a7c0110e92efb` | Revisão técnica no fim de cada etapa (saída `arquivo:linha`) |
| `design-taste-frontend` | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | `952435f63acece7d2fcb4b4d3c1786c1c43603e0` | Só segunda opinião nas etapas 1 e 9 (variação baixa, movimento baixo, densidade média-alta) |

Para reinstalar:

```bash
npx skills add https://github.com/pbakaus/impeccable --skill impeccable -a antigravity
npx skills add https://github.com/anthropics/skills --skill frontend-design -a antigravity
npx skills add https://github.com/vercel-labs/agent-skills --skill web-design-guidelines -a antigravity
npx skills add https://github.com/Leonxlnx/taste-skill --skill design-taste-frontend -a antigravity
```

**Comandos que não rodam nesta fase:** `impeccable colorize` e `impeccable bolder`, porque as cores estão fechadas na seção 4.2 da especificação.

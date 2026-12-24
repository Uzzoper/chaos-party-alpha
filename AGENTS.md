# Chaos Party — landing page (repo público)

LP estática + Releases do APK + build web (`play/`). Repo **público**: o
README é só informativo (sem instruções operacionais); fluxo de deploy e
Release ficam no AGENTS.md do repositório privado do jogo.

## Commits

Conventional commits, em inglês e imperativo: tipo (`feat:`, `fix:`,
`docs:`, `chore:`, `style:`, `perf:`) + resumo curto (ex.:
`docs: point readme to vercel as canonical host`).

## Publicar

Push na branch `main` → Vercel faz deploy automático de
`https://chaospartyalpha.vercel.app/` (host canônico; GitHub Pages
desativado). Atualizar o build web: copiar `build/web/*` do jogo para
`play/`, remover `*.import`, commitar e push (passo a passo completo no
AGENTS.md do jogo).

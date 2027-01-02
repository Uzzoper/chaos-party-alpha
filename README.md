# Chaos Party Racing — página pública

Landing page estática do **Chaos Party** (alpha Android) no Vercel, com os
downloads servidos pelas Releases do GitHub.

- Site: https://chaospartyalpha.vercel.app/
- Jogar no navegador: https://chaospartyalpha.vercel.app/play/ (PC e celular, sem instalar nada)
- Download: https://github.com/Uzzoper/chaos-party-alpha/releases/latest/download/chaos-party.apk
- Releases: https://github.com/Uzzoper/chaos-party-alpha/releases

## O que tem aqui

- `src/pages/index.astro` e `src/components/`: página estática construída com Astro.
- `public/`: `style.css`, `effects.css`, `script.js`, ícone, screenshots e vídeo de gameplay.
- A página usa Vercel Web Analytics para métricas anônimas agregadas (sem cookies de rastreamento).
- `play/`: build web do jogo (Godot → Web), jogável no navegador no PC e no
  celular — no celular funciona inclinando o celular ou com botões na tela.
- **Nada do código do jogo**: o projeto Godot fica no repositório privado do jogo.

## Créditos

Kenney (kenney.nl), CC0 · Godot Engine (godotengine.org), MIT ·
Happy Adventure (Loop), TinyWorlds, CC0 · Juan Peruzzo.

## Termos e contato

Os Termos & Condições estão inline em `index.html → #termos` (texto informativo,
não é aconselhamento jurídico). Contato: juanperuzzo.dev@gmail.com.

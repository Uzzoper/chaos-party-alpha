# Chaos Party — página pública

Landing page estática do **Chaos Party** (alpha Android) no Vercel, com os
downloads servidos pelas Releases do GitHub.

- Site: https://chaospartyalpha.vercel.app/
- Jogar no navegador: https://chaospartyalpha.vercel.app/play/ (PC e celular, sem instalar nada)
- Download: https://github.com/Uzzoper/chaos-party-alpha/releases/latest/download/chaos-party.apk
- Releases: https://github.com/Uzzoper/chaos-party-alpha/releases

## O que tem aqui

- `index.html`, `style.css` e `script.js` (local, sem analytics e sem scripts de terceiros).
- `assets/`: ícone, screenshots e vídeo de gameplay.
- `play/`: build web do jogo (Godot → Web), jogável no navegador no PC e no
  celular — no celular funciona inclinando o celular ou com botões na tela.
- **Nada do código do jogo**: o projeto Godot fica no repositório privado do jogo.

## Local

Abra `index.html` no navegador ou sirva a pasta estaticamente:

```bash
python3 -m http.server 8123
```

## Publicar

Deploy automático no Vercel a cada push na branch `main` (o GitHub Pages foi
desativado; Vercel é o host canônico). O build web do jogo vai em `play/`.

## Nova versão (Release)

1. No repositório do jogo: suba `version/code` e `version/name` e exporte o APK de release.
2. Publique a Release com o asset **sempre com o mesmo nome** `chaos-party.apk`:

```bash
gh release create vX.Y-alpha build/chaos-party.apk \
  --repo Uzzoper/chaos-party-alpha --title "Alpha X.Y" --notes "..."
```

3. O link `releases/latest/download/chaos-party.apk` e a LP (que mostra versão e
   tamanho via API do GitHub) se atualizam sozinhos.

## Créditos

Kenney (kenney.nl), CC0 · Godot Engine (godotengine.org), MIT ·
Happy Adventure (Loop), TinyWorlds, CC0 · Juan Peruzzo.

## Termos e contato

Os Termos & Condições estão inline em `index.html → #termos` (texto informativo,
não é aconselhamento jurídico). Contato: juanperuzzo.dev@gmail.com.

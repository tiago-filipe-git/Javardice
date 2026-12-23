# 🏰 JAVARDICE

Party game 3D multiplayer no browser com **32 minijogos**, **modo Tabuleiro 3D** (estilo Mario Party / Pummel Party), **sabotagens**, **8 chapéus**, **áudio procedural**, e **4 formas de jogar**:

- ⌨️ **Teclado** — `WASD` / Setas mover • `J`/`Z`/`E` Frigideira • `K`/`X`/`Shift` Dash • `Espaço`/`L` Saltar (ou Rolar dado) • `1–6` Sabotagens • `Q`/`F`/`R` Emotes
- 🖱️ **Rato** — Arrastar botão esquerdo para mover • Clique direito para dar Panada • Duplo clique para Dash
- 🎮 **Joystick / Gamepad** — Liga comandos Xbox, PlayStation, Switch Pro ou USB/BT (suporta **co-op local** clicando em *+ Comando Local* no lobby!)
- 📱 **Telemóvel por QR** — Lê o QR Code no lobby para abrir `/pad.html` com joystick virtual, botões táteis, vibração, sabotagens e emotes

---

## 🚀 Deploy direto no GitHub + Render

1. Cria um repositório no GitHub e faz upload desta pasta inteira (ou `git push`).
2. No [Render](https://render.com), escolhe **New → Blueprint** e seleciona o teu repositório.
3. O Render lê o ficheiro `render.yaml`, faz `pnpm install --frozen-lockfile && pnpm build`, arranca `node apps/server/dist/index.js` e valida em `/health`.

> Se preferires criar como **Web Service** normal no Render:
> - **Build Command:** `pnpm install --frozen-lockfile && pnpm build`
> - **Start Command:** `node apps/server/dist/index.js`
> - **Health Check Path:** `/health`

## 💻 Correr localmente

```bash
pnpm install
pnpm build
pnpm start
```

Depois abre `http://localhost:3000`.

# ERP ZiNC Buffet

Sistema independente de gestão de eventos, agendamentos de festas, propostas, contratos, cardápios, fichas técnicas, insumos, estoque, escala de equipe e fechamento financeiro exclusivo da **ZiNC Buffet**.

---

## 1. Como rodar no Google AI Studio ou no computador (desenvolvimento)

No Google AI Studio, o preview inicia automaticamente. Se estiver rodando no seu computador com terminal aberto na pasta do projeto:

1. Instale o Node.js 22+ e o `pnpm` (`npm install -g pnpm`).
2. Instale as dependências:
   ```bash
   pnpm install
   ```
3. Gere o cliente do banco de dados SQLite:
   ```bash
   pnpm db:generate
   ```
4. Inicie o servidor e a interface juntos:
   ```bash
   pnpm dev
   ```
5. Abra o navegador em `http://localhost:3000` (o servidor Fastify responde na porta `4310` e a interface na porta `3000`).

Para rodar os testes e validações automáticas:

```bash
pnpm typecheck
pnpm test
pnpm check:isolation
```

---

## 2. Como sincronizar com o GitHub para gerar os instaladores (`.exe` e `.deb`)

Como o ambiente web do Google AI Studio não gera instaladores nativos de Windows (`.exe`) e Linux (`.deb`) sozinho, usamos o **GitHub Actions** na nuvem:

1. Crie um **repositório privado e exclusivo** no GitHub para o ZiNC Buffet (ex.: `zinc-buffet-erp`).
2. Envie (push) o código deste projeto para o repositório no GitHub.
3. No site do GitHub, clique na aba **Actions**:
   - O fluxo **CI (Verificação automática)** roda automaticamente a cada envio (`push`) e testa tudo (`typecheck`, `test` e verificação de isolamento). Se algo falhar, abra o resumo da execução e copie o bloco **"Resumo para copiar e colar na IA"** para colar aqui na conversa.
   - O fluxo **Gerar Instaladores (.exe e .deb)** cria os instaladores para Windows e Linux. Você pode dispará-lo manualmente em **Actions → Gerar Instaladores (.exe e .deb) → Run workflow** (ou automaticamente ao enviar uma tag `v*`).
4. Quando o workflow terminar com sinal verde, role até o final da página da execução em **Artifacts** e baixe:
   - `zinc-buffet-windows-installer` (contém o arquivo `.exe`)
   - `zinc-buffet-linux-deb` (contém o arquivo `.deb`)

---

## 3. Como instalar no Windows (10 ou 11)

1. Baixe e descompacte o artefato `zinc-buffet-windows-installer`.
2. Dê dois cliques no instalador `ERP-ZINC-Buffet-Setup-*.exe`.
3. Siga o assistente em português.
4. Ao abrir o programa pela primeira vez, escolha:
   - **Este computador é o SERVIDOR**: se este for o computador principal que guarda o banco de dados. Quando o sistema perguntar se deseja liberar a porta `4310` no Firewall do Windows para que outros computadores do Buffet se conectem pela rede, clique em **Sim / Permitir**.
   - **Este computador é um CLIENTE**: se você for acessar o sistema a partir de outro computador conectado à mesma rede ou VPN, informando o endereço `IP:4310` do computador Servidor.
5. Os dados reais ficam isolados em `AppData\Roaming\ZINC-Buffet` (ou `%APPDATA%\ZINC-Buffet`) e não são apagados se você desinstalar o programa.

---

## 4. Como instalar no Linux / Pop!_OS

1. Baixe e descompacte o artefato `zinc-buffet-linux-deb`.
2. Abra o Terminal na pasta onde o arquivo `.deb` foi salvo e execute:
   ```bash
   sudo apt update
   sudo apt install ./ERP-ZINC-Buffet-*.deb
   ```
3. Se este computador for o **SERVIDOR** e outros computadores da rede precisarem acessá-lo, libere a porta `4310` no firewall (`ufw`):
   ```bash
   sudo ufw allow 4310/tcp
   sudo ufw reload
   ```
4. Abra o **ERP ZINC Buffet** no menu de aplicativos. Os dados locais ficam isolados em `~/.local/share/ZINC-Buffet`.

---

## 5. Como conferir o motor do Prisma fora do `asar` (para auditoria técnica)

No arquivo `apps/desktop/electron-builder.yml`:
- `apps/server/prisma/schema.prisma` define `binaryTargets = ["native", "windows", "debian-openssl-3.0.x"]`.
- `asarUnpack` mantém `**/node_modules/.prisma/**/*`, `**/node_modules/@prisma/engines/**/*` e `**/apps/server/prisma/**/*` fora do pacote compactado `app.asar`, garantindo que o SQLite e o Prisma Engine executem nativamente tanto no Windows quanto no Debian/Pop!_OS.
- Depois de gerar o instalador ou empacotar com `electron-builder`, você pode conferir a pasta `resources/app.asar.unpacked/` dentro do diretório instalado para confirmar a presença dos motores do Prisma.

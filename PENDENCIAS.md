# PENDENCIAS.md — Itens que dependem de teste real externo

Este documento registra tudo o que foi implementado em código/estrutura, mas **ainda não foi executado em ambiente real** fora do container de desenvolvimento e, portanto, precisa de validação prática pelo usuário.

## ETAPA 1 — Pendente de teste real

1. **Execução dos workflows no GitHub Actions (`ci.yml` e `build-installers.yml`):**
   - Necessário sincronizar o código com o repositório exclusivo do ZiNC Buffet no GitHub e confirmar a execução verde de `pnpm -r typecheck`, `pnpm -r test`, geração do `GITHUB_STEP_SUMMARY` e geração dos artefatos `.exe` e `.deb`.
2. **Instalação e execução do `.exe` (NSIS) no Windows 10/11:**
   - Baixar o artefato `.exe` do GitHub Actions, instalar em computador Windows real, verificar ícone âmbar, atalhos, descompactação correta do motor do Prisma fora do `asar`, criação de `%APPDATA%\ZINC-Buffet`, janela de primeira execução ("SERVIDOR ou CLIENTE?") e diálogo de consentimento para liberação da porta `4310` no Firewall do Windows.
3. **Instalação e execução do `.deb` no Linux / Pop!_OS:**
   - Baixar o artefato `.deb` do GitHub Actions, instalar com `sudo apt install ./arquivo.deb`, testar abertura em modo SERVIDOR, verificar criação de `~/.local/share/ZINC-Buffet` e liberar a porta `4310` no `ufw` (`sudo ufw allow 4310/tcp`).
4. **Teste de rede real em modo CLIENTE:**
   - Em um segundo computador na mesma rede local (ou VPN), escolher modo CLIENTE, informar `IP_DO_SERVIDOR:4310`, validar o teste de conexão e conferir que a interface conecta ao servidor da empresa e permite trocar de modo depois.

## ETAPA 2 — Pendente de teste real em dispositivos

1. **Conferência visual e toque em tablet e monitores variados (1280px a 4K):**
   - Validar o comportamento tátil (alvos de toque >= 44 px) e a legibilidade em tablet físico, monitor Full HD e telas 4K no aplicativo instalado via Electron.

## ETAPA 3 — Pendente de teste real externo

1. **Envio real de e-mail SMTP na recuperação de senha:**
   - Caso a empresa habilite o fluxo opcional por e-mail em *Administração > Dados da Empresa*, será necessário informar as credenciais reais do provedor SMTP (host, porta e remetente) e validar o disparo em ambiente externo; no modo offline padrão, a recuperação via código do Dono funciona integralmente sem internet.
2. **Empacotamento nativo do `argon2` nos instaladores `.exe` e `.deb`:**
   - Confirmar após sincronização com o GitHub Actions que os binários nativos do `argon2` descompactam corretamente via `asarUnpack` no Windows e no Pop!_OS.

## ETAPA 4 — Pendente de teste real externo

1. **Captura real de falhas do processo principal Electron e queda de rede em modo CLIENTE:**
   - Validar nos instaladores `.exe` e `.deb` reais a gravação de `zinc-desktop.log.jsonl`, a exibição da tela própria de "Servidor inacessível" ao desligar o servidor em modo CLIENTE e o preenchimento do sistema operacional no relatório copiado para a IA.

## ETAPA 5 — Pendente de teste real externo

1. **Consulta automática de CEP via ViaCEP e importação de planilhas reais do cliente:**
   - A busca de CEP na ficha de clientes e fornecedores utiliza `https://viacep.com.br` quando há internet (e permite preenchimento manual quando offline); validar em máquina local com os arquivos `.csv`/`.xlsx` reais da empresa e testar visualização de PDFs no aplicativo Electron instalado.

## ETAPA 6 — Pendente de teste real externo

1. **Impressão física das etiquetas de identificação de cozinha e importação de cardápios reais:**
   - Validar a formatação de impressão das etiquetas de cozinha na impressora física/térmica ou A4 utilizada pelo ZiNC Buffet (no aplicativo desktop Electron e navegador) e testar a importação de planilhas `.xlsx`/`.csv` reais de insumos e receitas da empresa.

## ETAPA 7 — Pendente de teste real externo

1. **Implantação real de saldos iniciais e conciliação na data de corte:**
   - Testar a importação da planilha real de títulos em aberto (sinais/parcelas de festas fechadas e contas a pagar anteriores) com a data de corte oficial da empresa e conferir os extratos das contas bancárias/caixas físicas do ZiNC Buffet no primeiro fechamento semanal.

## ETAPA 8 — Pendente de teste real externo

1. **Impressão física das etiquetas QR de patrimônio/utensílios:**
   - Validar a impressão das etiquetas patrimoniais (`PAT-xxxx`) em impressora térmica ou folha de etiquetas real utilizada pelo ZiNC Buffet e confirmar a leitura dos códigos por leitor USB/câmera.
2. **Importação de arquivos XML de NF-e reais de fornecedores:**
   - Testar o importador de XML de NF-e com arquivos reais emitidos pelos principais fornecedores de alimentos, bebidas e descartáveis do ZiNC Buffet, validando associação automática por EAN/nome, conversão de unidades e geração do título no Contas a Pagar.

## ETAPA 9 — Pendente de teste real externo

1. **Validação da agenda com calendário real e múltiplos salões simultâneos do ZiNC Buffet:**
   - Cadastrar todos os salões próprios e espaços parceiros reais utilizados pelo ZiNC Buffet (com capacidades e intervalos reais de limpeza entre eventos) e validar com a equipe comercial a usabilidade da reserva de datas no tablet e computador em rede local.

## ETAPA 10 — Pendente de teste real externo

1. **Validação jurídica dos modelos padrão e impressão/leitura externa dos PDFs gerados:**
   - Revisar com o departamento jurídico/contábil do ZiNC Buffet as cláusulas dos três modelos padrão (`MOD-PADRAO`, `MOD-CASAMENTO`, `MOD-CORP`) e validar a abertura e impressão dos PDFs exportados (`CONT-xxxx.pdf`) no Adobe Reader, navegadores e aplicativo Electron.
2. **Assinatura eletrônica externa (ICP-Brasil / Gov.br ou provedor de assinatura por e-mail/WhatsApp):**
   - Caso a empresa deseje certificação externa ICP-Brasil com envio por link público fora da rede local, avaliar integração futura em nuvem; a assinatura eletrônica interna com rubrica manuscrita em tela e lacre SHA-256 funciona integralmente offline.

## ETAPA 11 — Pendente de teste real externo

1. **Validação visual dos PDFs de orçamento e compartilhamento real via WhatsApp/E-mail:**
   - Abrir os PDFs de propostas (`PROP-xxxx.pdf`) no Adobe Reader, Chrome e aplicativo Electron com pacotes reais de cardápio do ZiNC Buffet e validar com a equipe comercial o envio ao cliente e a conversão para contrato após aprovação.
2. **Revisão da alçada padrão de desconto (5%) com a diretoria do ZiNC Buffet:**
   - Confirmar se o teto de 5% de desconto sem `proposals:approve` reflete a política comercial da empresa ou se deve ser parametrizado por perfil.

## ETAPA 12 — Pendente de teste real externo

1. **Validação da Ficha Operacional impressa na cozinha em eventos reais:**
   - Imprimir a ficha operacional PDF (`PROD-xxxx-ficha-operacional.pdf`) para uma festa real do ZiNC Buffet e validar com o Chef e líderes de praça a clareza da divisão por praças, alertas de alergias, separação em peso bruto e sequência de checklist `D-7` a `Pós-Evento`.
2. **Teste de usabilidade do checklist em tablet na cozinha:**
   - Acessar **Operação e Equipe → Produção e Cozinha** via navegador ou aplicativo Electron em tablet na cozinha durante um pré-preparo real e confirmar velocidade de marcação das tarefas e status dos pratos.

## ETAPA 13 — Pendente de teste real externo

1. **Leitura do QR Code Pix em aplicativo bancário real:**
   - Configurar a chave Pix real do ZiNC Buffet em *Administração → Dados da Empresa*, gerar uma cobrança de R$ 1,00 em **Financeiro → Pix e Maquininhas** e escanear o QR Code / colar o código Copia e Cola no aplicativo bancário de celular para confirmar compatibilidade total dos dados do recebedor.
2. **Conferência das taxas reais da maquininha SumUp / adquirente no primeiro fechamento:**
   - Cadastrar as maquininhas físicas da empresa com os percentuais vigentes do contrato (débito, crédito 1x, 2x–6x, 7x–12x e antecipação) e conferir na exportação CSV se o valor líquido previsto coincide com o extrato da operadora.


## ETAPA 14 — Pendente de teste real externo

1. **Validação dos critérios de 30% de Estrutura e Partilha com a Diretoria e Parceria:**
   - Realizar o primeiro fechamento real de uma festa concluída do ZiNC Buffet em **Financeiro → Fechamento e Parceria**, conferindo se os custos automáticos de requisições de estoque, taxas da SumUp e lançamentos do centro de custo batem integralmente com os comprovantes reais.
2. **Conferência visual e assinatura dos relatórios PDF ZiNC e Parceria:**
   - Gerar os dois PDFs (`FEC-xxxx-relatorio-zinc.pdf` e `FEC-xxxx-relatorio-parceria.pdf`), abrir no aplicativo Electron e no navegador e validar com a parceria o formato de prestação de contas e reembolsos de Pix de compras.

## ETAPA 15 — Pendente de teste real externo

1. **Disparo real de mensagens via WhatsApp Web / aplicativo desktop:**
   - O botão **Abrir WhatsApp** (`https://wa.me/55...`) e o botão **Copiar msg WhatsApp** funcionam offline para preparar a mensagem; validar no computador e celular da equipe comercial do ZiNC Buffet a abertura direta no WhatsApp Web/App com os contatos reais.
2. **Validação da cadência de retornos e degustações com os consultores:**
   - Testar durante uma semana real de atendimentos o acompanhamento das colunas do funil Kanban, lembretes de follow-up e conversão direta para Proposta (`PROP-xxxx`) e pré-reserva na Agenda (`EVT-xxxx`).


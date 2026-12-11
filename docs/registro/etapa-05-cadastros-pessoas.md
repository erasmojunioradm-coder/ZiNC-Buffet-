# ETAPA 05 — Cadastros de pessoas (ZiNC Buffet)

## O que foi entregue

1. **Clientes (PF e PJ) — `/clientes?aba=clientes`:**
   - Cadastro completo com alternância PF/PJ, validação de CPF e CNPJ em tempo real e no servidor, RG/Inscrição Estadual, nascimento (PF), e-mail principal e adicionais, múltiplos telefones (com flag de WhatsApp e principal) e múltiplos endereços (residencial, cobrança, salão/local do evento e comercial) com consulta automática ao ViaCEP e suporte offline completo.
   - Campos de origem (Indicação, Instagram, Google, etc.), tags, limite de crédito em centavos (`MoneyInput`), situação (`Ativo`, `Bloqueado por inadimplência`, `Restrito`) e observações.
   - Alerta em tempo real e no salvamento caso exista outro cliente com o mesmo CPF/CNPJ ou telefone **na mesma empresa** (`companyId = 'singleton'`).
   - Recursos LGPD integrados: exportação completa em JSON e anonimização com preservação dos totais contratuais históricos.

2. **Histórico do cliente e múltiplos eventos (`ClientEventRecord`):**
   - Aba dedicada **Eventos e Histórico** dentro da ficha do cliente permitindo vincular múltiplos orçamentos, contratos e festas (agendadas, realizadas ou canceladas) ao mesmo titular, com consolidação automática de valor contratado, pago e saldo pendente.

3. **Fornecedores — `/cardapios?aba=compras`:**
   - Cadastro fiscal e de contato para hortifrúti, açougue e frios, bebidas, descartáveis, doces terceirizados, parceiros e demais categorias, com condições de pagamento, avaliação de 1 a 5 estrelas, lista dinâmica de insumos fornecidos e anexos.

4. **Equipe, freelancers de eventos e consultores comerciais — `/operacao?aba=equipe`:**
   - **Equipe e Freelancers** integrados à tabela `Employee` (com vínculo opcional a usuário sem jamais gerar login automático), incluindo função no Buffet (garçom, copeiro, cozinheiro, auxiliar de cozinha, churrasqueiro, bartender, recepcionista, recreador, motorista, limpeza, líder de salão), vínculo (`CLT`, `MEI`, `Diarista / Freelancer`), valor da diária/cachê em centavos, chave Pix, disponibilidade por dias da semana e datas específicas/bloqueadas e busca por data disponível.
   - **Consultores Comerciais e Comissões** (`CommercialConsultant` e `ConsultantCommission`) com percentual padrão em basis points, cálculo automático de comissões por proposta/contrato de evento e fechamento/pagamento em lote com registro em auditoria.

5. **Serviço único de anexos genéricos (`Attachment`):**
   - Vinculável a qualquer entidade (`Client`, `Supplier`, `Employee`, `CommercialConsultant`, `ConsultantCommission`, `Event`, `Proposal`, `Contract`, `Payment`, `Expense`).
   - Validação de MIME (`JPG`, `PNG`, `WebP`, `PDF`), verificação de assinatura binária (magic bytes), limite de 5 MB, compressão automática de imagens no navegador via Canvas, confinamento de caminho na pasta `attachmentsDir`, visualização inline de fotos/PDFs e exclusão lógica auditada.

6. **Assistente de importação (CSV e Excel `.xlsx`) e busca rápida:**
   - Download de planilhas modelo em `.xlsx` (com aba de instruções) e `.csv`.
   - Upload com detecção automática de colunas, mapeamento interativo, pré-visualização com validação linha a linha, relatório de erros para download em CSV e exportação CSV em todas as tabelas.

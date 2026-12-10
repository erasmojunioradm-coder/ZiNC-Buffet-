# Registro Técnico — ETAPA 3: Cadastro da empresa, login, recuperação de senha, perfis e auditoria

## Resumo da entrega

Autenticação completa com Argon2id e cookie `httpOnly`, bloqueio temporário por tentativas inválidas, assistente obrigatório de primeira configuração (Dono + ZiNC Buffet), recuperação segura de senha pelo Dono (código de uso único ou senha provisória), cadastro completo e editável da empresa única, separação entre funcionários e usuários, matriz de 8 perfis editáveis + permissões individuais por usuário, tela **Meu perfil** e trilha de auditoria.

## Modelos Prisma e Migração (`schemaVersion = "2"`)

- `Company`: registro único (`id = "singleton"`) com razão social, nome fantasia, CNPJ, IE, IM, regime tributário, CNAE, endereço completo, contatos, logotipo, responsável legal, horário, chave Pix, dados bancários e textos padrão de recibos e contratos.
- `Permission`, `Role`, `RolePermission`, `UserPermission`: catálogo completo por módulo e ação (`view`, `create`, `edit`, `delete`, `approve`, `export`), os 8 perfis iniciais sugeridos e ajustes individuais por usuário.
- `Employee` e `User`: cadastro separado de funcionários (não gera conta de login automaticamente).
- `Session`, `PasswordResetToken`, `AuditLog`, `Setting`, `DocumentSequence`.

## Rotas do Servidor (`apps/server/src/routes/`)

- `GET /api/v1/setup/status`, `POST /api/v1/setup/initial`
- `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `POST /api/v1/auth/change-password`, `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`
- `GET /api/v1/profile`, `PATCH /api/v1/profile`
- `GET /api/v1/company`, `PUT /api/v1/company` (exige confirmação do Dono ao alterar CNPJ, razão social ou regime tributário)
- `GET/POST/PUT/DELETE /api/v1/admin/roles`, `/admin/employees`, `/admin/users`, `POST /api/v1/admin/users/:id/reset-password`, `GET /api/v1/admin/audit`, `GET/PUT /api/v1/admin/settings`

## Telas no Front-end (`apps/web/src/`)

- `FirstSetupWizardPage.tsx` (3 passos)
- `LoginPage.tsx` + fluxo **Esqueci minha senha** + `ForcePasswordChangeScreen.tsx`
- `MyProfilePage.tsx` (`/perfil`) com recorte/prévia de foto (`ImageCropperField.tsx`)
- `CompanySettingsTab.tsx` (`/administracao?aba=empresa`) com busca CEP (fallback manual offline) e recorte de logo
- `UsersAndRolesTab.tsx` (`/administracao?aba=usuarios`) com abas para Contas e Permissões Individuais, Funcionários, Perfis e Matriz, e Auditoria.

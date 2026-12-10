import { z } from 'zod';
import { isValidCNPJ, isValidCPF, onlyDigits } from './document.js';

export const TAX_REGIMES = [
  'Simples Nacional',
  'MEI',
  'Lucro Presumido',
  'Lucro Real',
] as const;

export const PIX_KEY_TYPES = ['cnpj', 'cpf', 'email', 'phone', 'random'] as const;

const cpfSchema = z
  .string()
  .trim()
  .refine((val) => isValidCPF(val), { message: 'CPF inválido.' })
  .transform((val) => onlyDigits(val));

const optionalCpfSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((val) => val === '' || isValidCPF(val), { message: 'CPF inválido.' })
  .transform((val) => (val === '' ? '' : onlyDigits(val)));

const cnpjSchema = z
  .string()
  .trim()
  .refine((val) => isValidCNPJ(val), { message: 'CNPJ inválido.' })
  .transform((val) => onlyDigits(val));

const passwordSchema = z
  .string()
  .min(8, 'A senha deve ter no mínimo 8 caracteres.')
  .max(128, 'A senha é muito longa.');

export const companyPayloadSchema = z.object({
  tradeName: z.string().trim().min(2, 'Informe o nome fantasia.').max(120),
  legalName: z.string().trim().min(2, 'Informe a razão social.').max(160),
  cnpj: cnpjSchema,
  stateRegistration: z.string().trim().max(40).optional().default(''),
  municipalRegistration: z.string().trim().max(40).optional().default(''),
  taxRegime: z.enum(TAX_REGIMES).default('Simples Nacional'),
  cnae: z.string().trim().max(20).optional().default(''),
  zipCode: z
    .string()
    .trim()
    .max(12)
    .optional()
    .default('')
    .transform((v) => onlyDigits(v)),
  street: z.string().trim().max(160).optional().default(''),
  number: z.string().trim().max(30).optional().default(''),
  complement: z.string().trim().max(100).optional().default(''),
  neighborhood: z.string().trim().max(100).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  state: z.string().trim().max(2).optional().default(''),
  phone: z.string().trim().max(30).optional().default(''),
  whatsapp: z.string().trim().max(30).optional().default(''),
  email: z
    .string()
    .trim()
    .email('E-mail da empresa inválido.')
    .or(z.literal(''))
    .optional()
    .default(''),
  website: z.string().trim().max(200).optional().default(''),
  instagram: z.string().trim().max(100).optional().default(''),
  logoDataUrl: z
    .string()
    .max(1_500_000, 'A imagem do logotipo excede o limite permitido.')
    .optional()
    .default(''),
  legalResponsibleName: z
    .string()
    .trim()
    .min(2, 'Informe o nome do responsável legal.')
    .max(120),
  legalResponsibleCpf: cpfSchema,
  legalResponsibleRole: z.string().trim().max(80).optional().default('Proprietário'),
  openingHours: z.string().trim().max(160).optional().default(''),
  pixKeyType: z.enum(PIX_KEY_TYPES).optional().default('cnpj'),
  pixKey: z.string().trim().max(140).optional().default(''),
  pixReceiverName: z.string().trim().max(120).optional().default(''),
  pixCity: z.string().trim().max(80).optional().default(''),
  bankName: z.string().trim().max(80).optional().default(''),
  bankBranch: z.string().trim().max(20).optional().default(''),
  bankAccount: z.string().trim().max(30).optional().default(''),
  bankAccountType: z.string().trim().max(30).optional().default(''),
  defaultReceiptText: z.string().trim().max(2000).optional().default(''),
  defaultContractText: z.string().trim().max(5000).optional().default(''),
  confirmSensitiveChanges: z.boolean().optional().default(false),
});

export const ownerSetupSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome completo do Dono.').max(120),
  cpf: cpfSchema,
  email: z.string().trim().email('E-mail do Dono inválido.').toLowerCase(),
  phone: z.string().trim().max(30).optional().default(''),
  password: passwordSchema,
});

export const initialSetupSchema = z.object({
  owner: ownerSetupSchema,
  company: companyPayloadSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.').toLowerCase(),
  password: z.string().min(1, 'Informe sua senha.'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().optional().default(''),
  newPassword: passwordSchema,
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.').toLowerCase(),
});

export const resetPasswordWithTokenSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.').toLowerCase(),
  token: z.string().trim().min(4, 'Informe o código ou token de recuperação.'),
  newPassword: passwordSchema,
});

export const updateMyProfileSchema = z.object({
  name: z.string().trim().min(2, 'Nome inválido.').max(120),
  cpf: optionalCpfSchema,
  email: z.string().trim().email('E-mail inválido.').toLowerCase(),
  phone: z.string().trim().max(30).optional().default(''),
  photoDataUrl: z
    .string()
    .max(1_500_000, 'A foto excede o limite permitido.')
    .optional()
    .default(''),
});

export const employeePayloadSchema = z.object({
  fullName: z.string().trim().min(2, 'Informe o nome do funcionário.').max(140),
  cpf: optionalCpfSchema,
  email: z
    .string()
    .trim()
    .email('E-mail do funcionário inválido.')
    .toLowerCase()
    .or(z.literal(''))
    .optional()
    .default(''),
  phone: z.string().trim().max(30).optional().default(''),
  jobTitle: z.string().trim().min(2, 'Informe a função no Buffet.').max(80),
  notes: z.string().trim().max(500).optional().default(''),
  active: z.boolean().optional().default(true),
});

export const userPermissionOverrideSchema = z.object({
  code: z.string().trim().min(1),
  granted: z.boolean(),
});

export const createUserAccountSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do usuário.').max(120),
  cpf: optionalCpfSchema,
  email: z.string().trim().email('E-mail de acesso inválido.').toLowerCase(),
  phone: z.string().trim().max(30).optional().default(''),
  password: passwordSchema,
  roleId: z.string().trim().min(1, 'Selecione um perfil de acesso.'),
  employeeId: z.string().trim().nullable().optional().default(null),
  active: z.boolean().optional().default(true),
  mustChangePassword: z.boolean().optional().default(true),
  permissionOverrides: z.array(userPermissionOverrideSchema).optional().default([]),
});

export const updateUserAccountSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do usuário.').max(120),
  cpf: optionalCpfSchema,
  email: z.string().trim().email('E-mail de acesso inválido.').toLowerCase(),
  phone: z.string().trim().max(30).optional().default(''),
  roleId: z.string().trim().min(1, 'Selecione um perfil de acesso.'),
  employeeId: z.string().trim().nullable().optional().default(null),
  active: z.boolean().optional().default(true),
  permissionOverrides: z.array(userPermissionOverrideSchema).optional().default([]),
});

export const adminResetPasswordSchema = z.object({
  mode: z.enum(['token', 'provisional_password']).default('token'),
});

export const rolePayloadSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do perfil.').max(80),
  description: z.string().trim().max(240).optional().default(''),
  isAdmin: z.boolean().optional().default(false),
  permissions: z.array(z.string().trim().min(1)).default([]),
});

export const systemSettingsSchema = z.object({
  emailRecoveryEnabled: z.boolean().default(false),
  smtpHost: z.string().trim().max(120).optional().default(''),
  smtpPort: z.number().int().min(1).max(65535).optional().default(587),
  smtpFrom: z.string().trim().max(160).optional().default(''),
  appPublicUrl: z.string().trim().max(240).optional().default(''),
});

export type CompanyPayload = z.infer<typeof companyPayloadSchema>;
export type InitialSetupPayload = z.infer<typeof initialSetupSchema>;
export type LoginPayload = z.infer<typeof loginSchema>;
export type ChangePasswordPayload = z.infer<typeof changePasswordSchema>;
export type ForgotPasswordPayload = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordWithTokenPayload = z.infer<typeof resetPasswordWithTokenSchema>;
export type UpdateMyProfilePayload = z.infer<typeof updateMyProfileSchema>;
export type EmployeePayload = z.infer<typeof employeePayloadSchema>;
export type CreateUserAccountPayload = z.infer<typeof createUserAccountSchema>;
export type UpdateUserAccountPayload = z.infer<typeof updateUserAccountSchema>;
export type AdminResetPasswordPayload = z.infer<typeof adminResetPasswordSchema>;
export type RolePayload = z.infer<typeof rolePayloadSchema>;
export type SystemSettingsPayload = z.infer<typeof systemSettingsSchema>;

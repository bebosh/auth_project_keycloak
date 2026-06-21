import { z } from 'zod';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const registerSchema = z
  .object({
    email: z.string().email('Email non valida'),
    username: z
      .string()
      .min(3, 'Minimo 3 caratteri')
      .max(50, 'Massimo 50 caratteri')
      .regex(/^[a-zA-Z0-9_-]+$/, 'Solo lettere, numeri, _ e -'),
    first_name: z.string().min(1, 'Nome obbligatorio'),
    last_name: z.string().min(1, 'Cognome obbligatorio'),
    password: z
      .string()
      .min(8, 'Minimo 8 caratteri')
      .regex(/[A-Z]/, 'Almeno una lettera maiuscola')
      .regex(/[0-9]/, 'Almeno un numero')
      .regex(/[^A-Za-z0-9]/, 'Almeno un carattere speciale'),
    confirm_password: z.string(),
  })
  .refine((d) => d.password === d.confirm_password, {
    message: 'Le password non coincidono',
    path: ['confirm_password'],
  });

export type RegisterFormData = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().email('Email non valida'),
});

export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

// ─── Itinerario ───────────────────────────────────────────────────────────────

export const itinerarySchema = z.object({
  title: z.string().min(1, 'Titolo obbligatorio').max(255, 'Massimo 255 caratteri'),
  description: z.string().max(2000, 'Massimo 2000 caratteri').optional(),
  start_date: z.string().nullable().optional(),
  end_date: z.string().nullable().optional(),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
});

export type ItineraryFormData = z.infer<typeof itinerarySchema>;

// ─── Tappa ────────────────────────────────────────────────────────────────────

export const stopSchema = z.object({
  location_name: z.string().min(1, 'Nome luogo obbligatorio'),
  address: z.string().optional(),
  latitude: z.preprocess(
    (v) => (v === '' || v == null ? null : Number(v)),
    z.number().min(-90).max(90).nullable().optional(),
  ),
  longitude: z.preprocess(
    (v) => (v === '' || v == null ? null : Number(v)),
    z.number().min(-180).max(180).nullable().optional(),
  ),
  stop_date: z.string().nullable().optional(),
  stop_order: z.preprocess((v) => Number(v), z.number().int().min(1)),
  notes: z.string().max(1000).optional(),
});

export type StopFormData = z.infer<typeof stopSchema>;

// ─── Admin: utente ────────────────────────────────────────────────────────────

export const createUserAdminSchema = z
  .object({
    email: z.string().email('Email non valida'),
    username: z
      .string()
      .min(3, 'Minimo 3 caratteri')
      .max(50, 'Massimo 50 caratteri')
      .regex(/^[a-zA-Z0-9_-]+$/, 'Solo lettere, numeri, _ e -'),
    first_name: z.string().min(1, 'Nome obbligatorio'),
    last_name: z.string().min(1, 'Cognome obbligatorio'),
    password: z
      .string()
      .min(8, 'Minimo 8 caratteri')
      .regex(/[A-Z]/, 'Almeno una lettera maiuscola')
      .regex(/[0-9]/, 'Almeno un numero')
      .regex(/[^A-Za-z0-9]/, 'Almeno un carattere speciale'),
  });

export type CreateUserAdminFormData = z.infer<typeof createUserAdminSchema>;

export const updateUserAdminSchema = z.object({
  first_name: z.string().min(1, 'Nome obbligatorio').optional(),
  last_name: z.string().min(1, 'Cognome obbligatorio').optional(),
  email: z.string().email('Email non valida').optional(),
  enabled: z.boolean().optional(),
});

export type UpdateUserAdminFormData = z.infer<typeof updateUserAdminSchema>;

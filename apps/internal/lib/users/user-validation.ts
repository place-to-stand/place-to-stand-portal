// SALES: CRM staff (leads, companies and people). See lib/auth/roles.ts.
export const USER_ROLES = ['ADMIN', 'CLIENT', 'SALES'] as const

export type CreateUserInput = {
  email: string
  fullName: string
  role: (typeof USER_ROLES)[number]
}

export type SetUserDisabledInput = {
  id: string
  disabled: boolean
}

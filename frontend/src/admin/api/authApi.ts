import type { AdminUser } from "../auth/AuthProvider"
import { apiRequest } from "./client"

export type OtpPolicy = {
  registerOtpEnabled: boolean
  loginOtpEnabled: boolean
}

export type RegistrationOtpRequestResponse = {
  expiresInSeconds: number
}

export type RegistrationOtpVerifyResponse = {
  verificationToken: string
}

export type LoginOtpRequestResponse = {
  expiresInSeconds: number
  message: string
}

export async function fetchOtpPolicy(options?: {
  signal?: AbortSignal
}): Promise<OtpPolicy> {
  return apiRequest<OtpPolicy>("/auth/otp-policy", options)
}

export async function requestLoginOtp(input: {
  mobile: string
}): Promise<LoginOtpRequestResponse> {
  return apiRequest<LoginOtpRequestResponse>("/auth/login/otp/request-code", {
    method: "POST",
    body: input,
  })
}

/** Web sessions use the `admin_token` cookie; the response `data` is the user. */
export async function verifyLoginOtp(input: {
  mobile: string
  code: string
}): Promise<AdminUser> {
  return apiRequest<AdminUser>("/auth/login/otp/verify-code", {
    method: "POST",
    body: input,
  })
}

export async function requestRegistrationOtp(input: {
  email: string
  mobile: string
}): Promise<RegistrationOtpRequestResponse> {
  return apiRequest<RegistrationOtpRequestResponse>(
    "/auth/register/mobile/request-code",
    {
      method: "POST",
      body: input,
    }
  )
}

export async function verifyRegistrationOtp(input: {
  mobile: string
  code: string
}): Promise<RegistrationOtpVerifyResponse> {
  return apiRequest<RegistrationOtpVerifyResponse>(
    "/auth/register/mobile/verify-code",
    {
      method: "POST",
      body: input,
    }
  )
}

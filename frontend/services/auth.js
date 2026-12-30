import { request } from "./http";
export const currentUser = () => request("/auth/me");
export const login = (data) => request("/auth/login", "POST", data);
export const register = (data) => request("/auth/register", "POST", data);
export const verify = (challengeId, otp) =>
  request("/auth/verify-otp", "POST", { challengeId, otp });
export const resend = (challengeId) =>
  request("/auth/resend-otp", "POST", { challengeId });
export const logout = () => request("/auth/logout", "POST");

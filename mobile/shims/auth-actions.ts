import { logout } from "../platform/api";

export async function logoutAction() {
  await logout();
  window.location.assign("/login");
}

export async function loginAction() { return { success: false, code: "MOBILE_ONLY", message: "Utiliza el adaptador de autenticación móvil." }; }

"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ADMIN_COOKIES, ADMIN_PASSWORD } from "./admin-auth";

const COOKIE_MAX_AGE = 60 * 60 * 24; // 1 day

export async function loginAction(formData: FormData): Promise<void> {
  const password = formData.get("password");

  if (typeof password !== "string" || password !== ADMIN_PASSWORD) {
    redirect("/admin/login?error=1");
  }

  const store = await cookies();

  for (const { name, path } of ADMIN_COOKIES) {
    store.set(name, ADMIN_PASSWORD, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: COOKIE_MAX_AGE,
      path,
    });
  }

  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();

  for (const { name, path } of ADMIN_COOKIES) {
    store.delete({ name, path });
  }

  redirect("/admin/login");
}

import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@asistencias/db";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "./auth.config";

import { checkRateLimit } from "./lib/rateLimit";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      const nowMs = Date.now();
      if (user) {
        token.id = user.id;
        token.role = (user as any).role;
        token.organizationId = (user as any).organizationId;
        token.organizationName = (user as any).organizationName;
        token.locationId = (user as any).locationId;
        token.checkedAt = nowMs;
        return token;
      }

      // Revalidar cada 5 minutos en BD para reflejar bajas (isActive=false) o cambios de rol/sede sin esperar 8h
      const lastChecked = typeof token.checkedAt === "number" ? token.checkedAt : 0;
      if (token.id && nowMs - lastChecked > 5 * 60 * 1000) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { id: token.id as string },
            select: {
              isActive: true,
              role: true,
              locationId: true,
              organization: { select: { name: true } },
            },
          });
          if (!dbUser || !dbUser.isActive) {
            return null;
          }
          token.role = dbUser.role;
          token.locationId = dbUser.locationId ?? undefined;
          token.organizationName = dbUser.organization.name;
          token.checkedAt = nowMs;
        } catch {
          // Si hay error transitorio de BD, mantener el token vigente hasta el siguiente intento
        }
      }
      return token;
    },
  },
  providers: [
    Credentials({
      name: "Credenciales",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials, req) {
        const parsed = LoginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;
        const normalizedEmail = email.toLowerCase().trim();
        const forwardedFor = req?.headers?.get?.("x-forwarded-for");
        const clientIp = forwardedFor ? forwardedFor.split(",")[0].trim() : "unknown";

        const user = await prisma.user.findFirst({
          where: {
            email: {
              equals: normalizedEmail,
              mode: "insensitive",
            },
            isActive: true,
          },
          include: { organization: true, location: true },
        });

        if (!user || !user.passwordHash) {
          const rateResult = await checkRateLimit({
            key: `login_fail:${normalizedEmail}:${clientIp}`,
            limit: 5,
            windowSeconds: 300,
          });
          if (!rateResult.success) {
            throw new Error("RATE_LIMIT_EXCEEDED");
          }
          return null;
        }

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) {
          const rateResult = await checkRateLimit({
            key: `login_fail:${normalizedEmail}:${clientIp}`,
            limit: 5,
            windowSeconds: 300,
          });
          if (!rateResult.success) {
            console.warn(`[Auth RateLimit] Bloqueado intento excesivo para: ${normalizedEmail} (${clientIp})`);
            throw new Error("RATE_LIMIT_EXCEEDED");
          }
          return null;
        }

        // Actualizar lastLoginAt
        await prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });

        return {
          id: user.id,
          email: user.email,
          name: `${user.firstName} ${user.lastName}`,
          image: user.photoUrl ?? undefined,
          role: user.role,
          organizationId: user.organizationId,
          organizationName: user.organization.name,
          locationId: user.locationId ?? undefined,
        };
      },
    }),
  ],
});

// Extensión de tipos para TypeScript
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      role: string;
      organizationId: string;
      organizationName: string;
      locationId?: string;
    };
  }
}

import crypto from "node:crypto";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { prisma } from "./prisma";

export function hashOtp(email: string, code: string): string {
  const secret = process.env.NEXTAUTH_SECRET || "dev-otp-secret";
  return crypto
    .createHmac("sha256", secret)
    .update(`${email.toLowerCase()}:${code}`)
    .digest("hex");
}

const providers: NextAuthOptions["providers"] = [
  CredentialsProvider({
    id: "email-otp",
    name: "Email OTP",
    credentials: {
      email: { label: "Email", type: "email" },
      code: { label: "OTP Code", type: "text" },
    },
    async authorize(credentials) {
      const email = credentials?.email?.trim().toLowerCase();
      const code = credentials?.code?.trim();
      if (!email || !code) return null;

      const otpRecord = await prisma.emailOtp.findFirst({
        where: { email },
        orderBy: { createdAt: "desc" },
      });

      if (!otpRecord) return null;
      if (otpRecord.expiresAt < new Date()) {
        await prisma.emailOtp.deleteMany({ where: { email } });
        return null;
      }
      if (otpRecord.attempts >= 5) {
        return null;
      }

      const incomingHash = hashOtp(email, code);
      if (incomingHash !== otpRecord.codeHash) {
        await prisma.emailOtp.update({
          where: { id: otpRecord.id },
          data: { attempts: { increment: 1 } },
        });
        return null;
      }

      await prisma.emailOtp.deleteMany({ where: { email } });

      const user = await prisma.user.upsert({
        where: { email },
        update: { emailVerified: new Date() },
        create: {
          email,
          name: email.split("@")[0],
          emailVerified: new Date(),
        },
      });

      return {
        id: user.id,
        email: user.email,
        name: user.name,
        image: user.image,
      };
    },
  }),
];

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  providers.push(
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    })
  );
}

export const authOptions: NextAuthOptions = {
  providers,
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/account",
  },
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "google" && user.email) {
        await prisma.user.upsert({
          where: { email: user.email.toLowerCase() },
          update: {
            name: user.name || undefined,
            image: user.image || undefined,
            emailVerified: new Date(),
          },
          create: {
            email: user.email.toLowerCase(),
            name: user.name || user.email.split("@")[0],
            image: user.image || null,
            emailVerified: new Date(),
          },
        });
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user?.email) {
        const dbUser = await prisma.user.findUnique({
          where: { email: user.email.toLowerCase() },
          select: { id: true, name: true, email: true },
        });
        if (dbUser) {
          token.userId = dbUser.id;
          token.name = dbUser.name;
          token.email = dbUser.email;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string }).id = token.userId as string;
      }
      return session;
    },
  },
};

import type { NextFunction, Request, Response } from "express";
import { prisma } from "./db";
import { createSupabaseClient } from "./client";

const supabase = createSupabaseClient();

export async function middleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const authorization = req.header("authorization") ?? "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    res.status(401).json({ error: "A valid bearer token is required." });
    return;
  }

  try {
    const { data, error } = await supabase.auth.getUser(accessToken);
    const user = data.user;
    if (error || !user) {
      res.status(401).json({ error: "Your session is invalid or expired." });
      return;
    }

    const providerName = user.app_metadata.provider?.toLowerCase();
    const provider =
      providerName === "google"
        ? "Google"
        : providerName === "github"
          ? "Github"
          : null;
    if (!provider) {
      res.status(403).json({ error: "This sign-in provider is not supported." });
      return;
    }

    const email = user.email;
    if (!email) {
      res.status(403).json({
        error: "Your Supabase account must provide an email address.",
      });
      return;
    }

    const metadata = user.user_metadata;
    const metadataName =
      typeof metadata["full_name"] === "string"
        ? metadata["full_name"]
        : typeof metadata["name"] === "string"
          ? metadata["name"]
          : "";
    const name = metadataName.trim() || email.split("@")[0] || "Witty user";

    await prisma.user.upsert({
      where: { id: user.id },
      create: {
        id: user.id,
        supabaseId: user.id,
        email,
        provider,
        name,
      },
      update: {
        supabaseId: user.id,
        email,
        provider,
        name,
      },
    });

    req.userId = user.id;
    next();
  } catch (error) {
    next(error);
  }
}

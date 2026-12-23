ALTER TABLE "User" ADD COLUMN "supabaseId" TEXT;

UPDATE "User"
SET "supabaseId" = "id";

ALTER TABLE "User" ALTER COLUMN "supabaseId" SET NOT NULL;

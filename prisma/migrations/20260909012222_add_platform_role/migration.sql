-- CreateEnum
CREATE TYPE "platform_role" AS ENUM ('USER', 'SUPER_ADMIN');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "platform_role" "platform_role" NOT NULL DEFAULT 'USER';

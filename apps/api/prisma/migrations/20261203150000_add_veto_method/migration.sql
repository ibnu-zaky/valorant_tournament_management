-- CreateEnum
CREATE TYPE "VetoMethod" AS ENUM ('RPS', 'BAN_PICK', 'RANDOMIZER');

-- AlterTable
ALTER TABLE "matches" ADD COLUMN "veto_method" "VetoMethod";

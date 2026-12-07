-- CreateEnum
CREATE TYPE "Attendance" AS ENUM ('BOT', 'WAITING', 'HUMAN');

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "attendance" "Attendance" NOT NULL DEFAULT 'BOT',
ADD COLUMN     "attendanceAt" TIMESTAMP(3),
ADD COLUMN     "botResumesAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "sentByHuman" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "customers_attendance_idx" ON "customers"("attendance");

-- CreateEnum
CREATE TYPE "ViewingStatus" AS ENUM ('REQUESTED', 'PROPOSED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateTable
CREATE TABLE "ViewingAppointment" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "renterId" UUID NOT NULL,
    "status" "ViewingStatus" NOT NULL DEFAULT 'REQUESTED',
    "preferredFrom" TIMESTAMP(3) NOT NULL,
    "preferredTo" TIMESTAMP(3) NOT NULL,
    "renterNote" VARCHAR(1000),
    "proposedAt" TIMESTAMP(3),
    "coordinatorId" UUID,
    "landlordNote" VARCHAR(1000),
    "outcome" VARCHAR(2000),
    "renterRating" INTEGER,
    "renterFeedback" VARCHAR(2000),
    "cancelledById" UUID,
    "cancelReason" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ViewingAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ViewingAppointment_propertyId_idx" ON "ViewingAppointment"("propertyId");

-- CreateIndex
CREATE INDEX "ViewingAppointment_renterId_idx" ON "ViewingAppointment"("renterId");

-- CreateIndex
CREATE INDEX "ViewingAppointment_status_idx" ON "ViewingAppointment"("status");

-- AddForeignKey
ALTER TABLE "ViewingAppointment" ADD CONSTRAINT "ViewingAppointment_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ViewingAppointment" ADD CONSTRAINT "ViewingAppointment_renterId_fkey" FOREIGN KEY ("renterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

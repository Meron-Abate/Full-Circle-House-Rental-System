-- CreateEnum
CREATE TYPE "InquiryStatus" AS ENUM ('NEW', 'CONTACTED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "RenterDocumentKind" AS ENUM ('IDENTITY_CARD', 'PASSPORT', 'EMPLOYMENT_LETTER', 'BANK_STATEMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "RenterDocumentStatus" AS ENUM ('UPLOADED', 'VERIFIED', 'REJECTED');

-- CreateTable
CREATE TABLE "RenterPreference" (
    "userId" UUID NOT NULL,
    "preferredCities" VARCHAR(80)[],
    "preferredNeighborhoods" VARCHAR(120)[],
    "budgetMinMinor" INTEGER,
    "budgetMaxMinor" INTEGER,
    "propertyTypes" "PropertyType"[],
    "minBedrooms" INTEGER,
    "minBathrooms" INTEGER,
    "furnishingPreference" "Furnishing",
    "requiredAmenityKeys" VARCHAR(60)[],
    "needsWater" BOOLEAN NOT NULL DEFAULT false,
    "needsElectricity" BOOLEAN NOT NULL DEFAULT false,
    "needsInternet" BOOLEAN NOT NULL DEFAULT false,
    "needsParking" BOOLEAN NOT NULL DEFAULT false,
    "expectedMoveInDate" DATE,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RenterPreference_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "SavedProperty" (
    "userId" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedProperty_pkey" PRIMARY KEY ("userId","propertyId")
);

-- CreateTable
CREATE TABLE "RentalInquiry" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "renterId" UUID NOT NULL,
    "message" VARCHAR(1000) NOT NULL,
    "status" "InquiryStatus" NOT NULL DEFAULT 'NEW',
    "staffNote" VARCHAR(1000),
    "handledById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RentalInquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentalApplication" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "renterId" UUID NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "message" VARCHAR(1000),
    "passportSnapshot" JSONB NOT NULL,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RentalApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationReview" (
    "id" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "fromStatus" "ApplicationStatus",
    "toStatus" "ApplicationStatus" NOT NULL,
    "actorId" UUID,
    "note" VARCHAR(1000),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RenterDocument" (
    "id" UUID NOT NULL,
    "renterId" UUID NOT NULL,
    "kind" "RenterDocumentKind" NOT NULL,
    "status" "RenterDocumentStatus" NOT NULL DEFAULT 'UPLOADED',
    "storageKey" VARCHAR(200) NOT NULL,
    "mimeType" VARCHAR(40) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "decisionNote" VARCHAR(500),
    "decidedAt" TIMESTAMP(3),
    "decidedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RenterDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RentalInquiry_propertyId_idx" ON "RentalInquiry"("propertyId");

-- CreateIndex
CREATE INDEX "RentalInquiry_renterId_idx" ON "RentalInquiry"("renterId");

-- CreateIndex
CREATE INDEX "RentalInquiry_status_idx" ON "RentalInquiry"("status");

-- CreateIndex
CREATE INDEX "RentalApplication_propertyId_idx" ON "RentalApplication"("propertyId");

-- CreateIndex
CREATE INDEX "RentalApplication_renterId_idx" ON "RentalApplication"("renterId");

-- CreateIndex
CREATE INDEX "RentalApplication_status_idx" ON "RentalApplication"("status");

-- CreateIndex
CREATE INDEX "ApplicationReview_applicationId_idx" ON "ApplicationReview"("applicationId");

-- CreateIndex
CREATE INDEX "RenterDocument_renterId_idx" ON "RenterDocument"("renterId");

-- CreateIndex
CREATE INDEX "RenterDocument_status_idx" ON "RenterDocument"("status");

-- AddForeignKey
ALTER TABLE "RenterPreference" ADD CONSTRAINT "RenterPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedProperty" ADD CONSTRAINT "SavedProperty_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedProperty" ADD CONSTRAINT "SavedProperty_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalInquiry" ADD CONSTRAINT "RentalInquiry_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalInquiry" ADD CONSTRAINT "RentalInquiry_renterId_fkey" FOREIGN KEY ("renterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalApplication" ADD CONSTRAINT "RentalApplication_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalApplication" ADD CONSTRAINT "RentalApplication_renterId_fkey" FOREIGN KEY ("renterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationReview" ADD CONSTRAINT "ApplicationReview_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "RentalApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenterDocument" ADD CONSTRAINT "RenterDocument_renterId_fkey" FOREIGN KEY ("renterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

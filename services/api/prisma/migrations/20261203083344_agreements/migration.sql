-- CreateEnum
CREATE TYPE "NegotiationKind" AS ENUM ('MESSAGE', 'OFFER');

-- CreateEnum
CREATE TYPE "AuthorRole" AS ENUM ('RENTER', 'LANDLORD', 'TEAM');

-- CreateEnum
CREATE TYPE "OfferStatus" AS ENUM ('OPEN', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "AgreementStatus" AS ENUM ('DRAFTING', 'UNDER_REVIEW', 'SIGNING', 'SIGNED', 'ACTIVE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SignatureRole" AS ENUM ('LANDLORD', 'RENTER', 'COMPANY');

-- CreateEnum
CREATE TYPE "PaymentKind" AS ENUM ('ADVANCE', 'MONTHLY_RENT', 'OTHER');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('BANK_TRANSFER', 'CASH', 'MOBILE_MONEY', 'OTHER');

-- CreateTable
CREATE TABLE "NegotiationEntry" (
    "id" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "authorId" UUID,
    "authorRole" "AuthorRole" NOT NULL,
    "kind" "NegotiationKind" NOT NULL,
    "body" VARCHAR(2000),
    "offerRentMinor" INTEGER,
    "offerAdvanceMinor" INTEGER,
    "offerMonths" INTEGER,
    "offerStatus" "OfferStatus",
    "respondedById" UUID,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NegotiationEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentalAgreement" (
    "id" UUID NOT NULL,
    "reference" VARCHAR(20) NOT NULL,
    "applicationId" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "renterId" UUID NOT NULL,
    "landlordId" UUID NOT NULL,
    "status" "AgreementStatus" NOT NULL DEFAULT 'DRAFTING',
    "currentVersion" INTEGER NOT NULL DEFAULT 0,
    "cancelReason" VARCHAR(500),
    "activatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RentalAgreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgreementTerms" (
    "agreementId" UUID NOT NULL,
    "monthlyRentMinor" INTEGER NOT NULL,
    "advanceMinor" INTEGER NOT NULL,
    "leaseMonths" INTEGER,
    "startDate" DATE,
    "paymentTerms" VARCHAR(2000),
    "responsibilities" VARCHAR(4000),
    "terminationTerms" VARCHAR(4000),
    "specialConditions" VARCHAR(4000),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgreementTerms_pkey" PRIMARY KEY ("agreementId")
);

-- CreateTable
CREATE TABLE "AgreementVersion" (
    "id" UUID NOT NULL,
    "agreementId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "body" TEXT NOT NULL,
    "termsSnapshot" JSONB NOT NULL,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgreementVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgreementApproval" (
    "agreementId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "role" "AuthorRole" NOT NULL,
    "approvedById" UUID NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgreementApproval_pkey" PRIMARY KEY ("agreementId","version","role")
);

-- CreateTable
CREATE TABLE "AgreementSignature" (
    "id" UUID NOT NULL,
    "agreementId" UUID NOT NULL,
    "role" "SignatureRole" NOT NULL,
    "version" INTEGER NOT NULL,
    "signedById" UUID NOT NULL,
    "typedName" VARCHAR(120) NOT NULL,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgreementSignature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgreementAttachment" (
    "id" UUID NOT NULL,
    "agreementId" UUID NOT NULL,
    "kind" VARCHAR(40) NOT NULL,
    "storageKey" VARCHAR(200) NOT NULL,
    "mimeType" VARCHAR(40) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgreementAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentalPaymentRecord" (
    "id" UUID NOT NULL,
    "agreementId" UUID NOT NULL,
    "kind" "PaymentKind" NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "paidOn" DATE NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" VARCHAR(80),
    "note" VARCHAR(500),
    "recordedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RentalPaymentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyHandover" (
    "id" UUID NOT NULL,
    "agreementId" UUID NOT NULL,
    "handoverDate" DATE NOT NULL,
    "keysHandedOver" INTEGER NOT NULL,
    "electricityReading" VARCHAR(40),
    "waterReading" VARCHAR(40),
    "notes" VARCHAR(2000),
    "recordedById" UUID NOT NULL,
    "landlordConfirmedAt" TIMESTAMP(3),
    "renterConfirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PropertyHandover_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NegotiationEntry_applicationId_idx" ON "NegotiationEntry"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "RentalAgreement_reference_key" ON "RentalAgreement"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "RentalAgreement_applicationId_key" ON "RentalAgreement"("applicationId");

-- CreateIndex
CREATE INDEX "RentalAgreement_status_idx" ON "RentalAgreement"("status");

-- CreateIndex
CREATE INDEX "RentalAgreement_landlordId_idx" ON "RentalAgreement"("landlordId");

-- CreateIndex
CREATE INDEX "RentalAgreement_renterId_idx" ON "RentalAgreement"("renterId");

-- CreateIndex
CREATE UNIQUE INDEX "AgreementVersion_agreementId_version_key" ON "AgreementVersion"("agreementId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "AgreementSignature_agreementId_role_key" ON "AgreementSignature"("agreementId", "role");

-- CreateIndex
CREATE INDEX "AgreementAttachment_agreementId_idx" ON "AgreementAttachment"("agreementId");

-- CreateIndex
CREATE INDEX "RentalPaymentRecord_agreementId_idx" ON "RentalPaymentRecord"("agreementId");

-- CreateIndex
CREATE UNIQUE INDEX "RentalPaymentRecord_agreementId_method_reference_key" ON "RentalPaymentRecord"("agreementId", "method", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyHandover_agreementId_key" ON "PropertyHandover"("agreementId");

-- AddForeignKey
ALTER TABLE "NegotiationEntry" ADD CONSTRAINT "NegotiationEntry_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "RentalApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalAgreement" ADD CONSTRAINT "RentalAgreement_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "RentalApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementTerms" ADD CONSTRAINT "AgreementTerms_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "RentalAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementVersion" ADD CONSTRAINT "AgreementVersion_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "RentalAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementApproval" ADD CONSTRAINT "AgreementApproval_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "RentalAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementSignature" ADD CONSTRAINT "AgreementSignature_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "RentalAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementAttachment" ADD CONSTRAINT "AgreementAttachment_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "RentalAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalPaymentRecord" ADD CONSTRAINT "RentalPaymentRecord_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "RentalAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyHandover" ADD CONSTRAINT "PropertyHandover_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "RentalAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

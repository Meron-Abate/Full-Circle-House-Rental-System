-- Neighbourhood details entered by the team: a short note and nearby places (schools, health, markets, transport).
ALTER TABLE "Property" ADD COLUMN "neighbourhoodNotes" VARCHAR(2000),
ADD COLUMN "nearbyPlaces" JSONB;

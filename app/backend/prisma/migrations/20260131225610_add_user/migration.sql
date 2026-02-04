/*
  Warnings:

  - Added the required column `projectId` to the `Endpoint` table without a default value. This is not possible if the table is not empty.

*/
-- Update Endpoint table to add projectId column if not exists
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'Endpoint' AND column_name = 'projectId'
    ) THEN
        ALTER TABLE "Endpoint" ADD COLUMN "projectId" INTEGER NOT NULL;
        ALTER TABLE "Endpoint" ADD CONSTRAINT "Endpoint_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

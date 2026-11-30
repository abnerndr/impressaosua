-- AlterTable: estimativas iniciais de filamento/tempo por modelo 3D (T07)
ALTER TABLE "art_models" ADD COLUMN "estimated_filament_g" DECIMAL(10,2);
ALTER TABLE "art_models" ADD COLUMN "estimated_print_hours" DECIMAL(10,2);

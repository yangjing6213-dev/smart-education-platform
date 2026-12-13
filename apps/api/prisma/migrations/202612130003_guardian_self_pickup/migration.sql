-- Keep legacy sample authorizations distinct and historical.
ALTER TYPE "pickup_recipient" ADD VALUE IF NOT EXISTS 'guardian-self';
